from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate
from django.core.cache import cache
from django.middleware.csrf import get_token
from django.utils import timezone
from django.utils.translation import gettext as _
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import AuthenticationFailed, Throttled, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from apps.users.authentication import ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_COOKIE_PATH

from .serializers import LoginSerializer, MeSerializer, PasswordSerializer

MAX_LOGIN_ATTEMPTS = 5  # RNF12
LOGIN_LOCK = timedelta(minutes=15)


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


class AuthViewSet(viewsets.ViewSet):
    @extend_schema(request=LoginSerializer, responses=MeSerializer)
    @action(detail=False, methods=["post"], authentication_classes=[], permission_classes=[AllowAny])
    def login(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower()
        fails_key, lock_key = f"login-fails:{email}", f"login-lock:{email}"

        locked_until = cache.get(lock_key)
        if locked_until:
            hour = timezone.localtime(locked_until).strftime("%H:%M")
            raise Throttled(detail=_("Muitas tentativas com senha errada. Tente de novo às %(hora)s.") % {"hora": hour})

        user = authenticate(request, email=email, password=serializer.validated_data["password"])
        if user is None:
            fails = cache.get(fails_key, 0) + 1
            cache.set(fails_key, fails, LOGIN_LOCK.total_seconds())
            if fails >= MAX_LOGIN_ATTEMPTS:
                cache.set(lock_key, timezone.now() + LOGIN_LOCK, LOGIN_LOCK.total_seconds())
                cache.delete(fails_key)
            raise ValidationError(_("E-mail ou senha incorretos."))

        cache.delete(fails_key)
        refresh = RefreshToken.for_user(user)
        response = Response(MeSerializer(user).data)
        set_token_cookie(response, ACCESS_COOKIE, refresh.access_token)
        set_token_cookie(response, REFRESH_COOKIE, refresh, path=REFRESH_COOKIE_PATH)
        get_token(request)  # envia o cookie csrftoken, que o front devolve no header X-CSRFToken
        return response

    @extend_schema(request=None, responses={204: None})
    @action(detail=False, methods=["post"], authentication_classes=[], permission_classes=[AllowAny])
    def refresh(self, request):
        serializer = TokenRefreshSerializer(data={"refresh": request.COOKIES.get(REFRESH_COOKIE, "")})
        try:
            serializer.is_valid(raise_exception=True)
        except TokenError:
            raise AuthenticationFailed(_("Sua sessão expirou. Entre de novo."))
        response = Response(status=204)
        set_token_cookie(response, ACCESS_COOKIE, serializer.validated_data["access"])
        return response

    @extend_schema(request=None, responses={204: None})
    @action(detail=False, methods=["post"], authentication_classes=[], permission_classes=[AllowAny])
    def logout(self, request):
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
    @action(detail=False, methods=["get"])
    def me(self, request):
        return Response(MeSerializer(request.user).data)

    @extend_schema(request=PasswordSerializer, responses={204: None})
    @action(detail=False, methods=["post"])
    def password(self, request):
        serializer = PasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password", "updated_at"])
        return Response(status=204)
