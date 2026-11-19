from django.conf import settings
from django.contrib.auth import authenticate
from django.middleware.csrf import get_token
from django.utils import timezone
from django.utils.translation import gettext as _
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import action
from rest_framework.exceptions import AuthenticationFailed, Throttled, ValidationError
from rest_framework.filters import SearchFilter
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core.permissions import HasProfile
from apps.core.viewsets import SoftDeleteModelViewSet
from apps.users.authentication import ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_COOKIE_PATH
from apps.users.backends import locked_until
from apps.users.enums import Profile
from apps.users.models import User

from .serializers import LoginSerializer, MeSerializer, PasswordSerializer, UserSerializer


def set_token_cookie(response, name, token, path="/"):
    lifetime = settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME" if name == ACCESS_COOKIE else "REFRESH_TOKEN_LIFETIME"]
    response.set_cookie(
        name,
        str(token),
        max_age=int(lifetime.total_seconds()),
        path=path,
        httponly=True,
        secure=not settings.DEBUG,
        samesite="Lax",
    )


def start_session(response, user):
    refresh = RefreshToken.for_user(user)
    set_token_cookie(response, ACCESS_COOKIE, refresh.access_token)
    set_token_cookie(response, REFRESH_COOKIE, refresh, path=REFRESH_COOKIE_PATH)


class AuthViewSet(viewsets.ViewSet):
    @extend_schema(request=LoginSerializer, responses=MeSerializer)
    @action(detail=False, methods=["post"], authentication_classes=[], permission_classes=[AllowAny])
    def login(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower()

        # O bloqueio (RNF10) e o registro da tentativa (RN16) ficam no backend de autenticação;
        # aqui só se escolhe a mensagem, conforme o e-mail já estava bloqueado antes desta tentativa.
        until = locked_until(email)
        user = authenticate(request, email=email, password=serializer.validated_data["password"])
        if user is None and until:
            hour = timezone.localtime(until).strftime("%H:%M")
            raise Throttled(detail=_("Muitas tentativas com senha errada. Tente de novo às %(hora)s.") % {"hora": hour})
        if user is None:
            raise ValidationError(_("E-mail ou senha incorretos."))

        response = Response(MeSerializer(user).data)
        start_session(response, user)
        get_token(request)  # envia o cookie csrftoken, que o front devolve no header X-CSRFToken
        return response

    @extend_schema(request=None, responses={204: None})
    @action(detail=False, methods=["post"], authentication_classes=[], permission_classes=[AllowAny])
    def refresh(self, request):
        serializer = TokenRefreshSerializer(data={"refresh": request.COOKIES.get(REFRESH_COOKIE, "")})
        try:
            serializer.is_valid(raise_exception=True)
        except (TokenError, User.DoesNotExist):  # o simplejwt busca por User.objects, que esconde os inativos
            raise AuthenticationFailed(_("Sua sessão expirou. Entre de novo."))
        response = Response(status=204)
        set_token_cookie(response, ACCESS_COOKIE, serializer.validated_data["access"])
        return response

    @extend_schema(request=None, responses={204: None})
    @action(detail=False, methods=["post"], authentication_classes=[], permission_classes=[AllowAny])
    def logout(self, request):
        # Sem autenticação aqui (o access pode já ter expirado), ninguém confere o CSRF sozinho;
        # sem esta linha, qualquer site conseguiria derrubar a sessão de quem o visitasse.
        SessionAuthentication().enforce_csrf(request)
        raw_refresh = request.COOKIES.get(REFRESH_COOKIE)
        if raw_refresh:
            try:
                RefreshToken(raw_refresh).blacklist()
            except TokenError:
                pass  # já expirado ou inválido: não há o que invalidar
        response = Response(status=204)
        response.delete_cookie(ACCESS_COOKIE)
        response.delete_cookie(REFRESH_COOKIE, path=REFRESH_COOKIE_PATH)
        return response

    @extend_schema(responses=MeSerializer)
    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def me(self, request):
        return Response(MeSerializer(request.user).data)

    @extend_schema(request=PasswordSerializer, responses={204: None})
    @action(detail=False, methods=["post"], permission_classes=[IsAuthenticated])
    def password(self, request):
        serializer = PasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password", "updated_at"])  # derruba todas as sessões, inclusive esta
        response = Response(status=204)
        start_session(response, request.user)  # e abre uma nova para quem trocou
        return response


class UserViewSet(SoftDeleteModelViewSet):
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [HasProfile(Profile.ADMIN)]
    filter_backends = [SearchFilter]
    search_fields = ["name", "email"]

    def perform_destroy(self, instance):
        super().perform_destroy(instance)
        open_tokens = OutstandingToken.objects.filter(user=instance, blacklistedtoken__isnull=True)
        BlacklistedToken.objects.bulk_create([BlacklistedToken(token=token) for token in open_tokens])