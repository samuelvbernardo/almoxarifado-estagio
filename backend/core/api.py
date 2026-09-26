from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.translation import gettext_lazy as _
from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler


def exception_handler(exc, context):
    """Todo erro sai no mesmo formato: {"message": "...", "fields": {"campo": ["..."]}}.

    Services podem levantar o ValidationError do Django; ele vira 400 aqui.
    """
    if isinstance(exc, DjangoValidationError):
        exc = ValidationError(exc.message_dict if hasattr(exc, "error_dict") else exc.messages)
    response = drf_exception_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, ValidationError):
        data = response.data
        fields = dict(data) if isinstance(data, dict) else {}
        general = fields.pop("non_field_errors", []) if isinstance(data, dict) else data
        message = " ".join(general) or _("Verifique os campos destacados.")
    else:
        fields, message = {}, response.data.get("detail", "")
    response.data = {"message": str(message), "fields": fields}
    return response


def HasProfile(*profiles, read_all=False):
    """Libera a view só para os perfis indicados. Com read_all=True, qualquer usuário logado pode ler (GET)."""

    class Permission(permissions.BasePermission):
        message = _("Seu perfil não tem acesso a esta ação.")

        def has_permission(self, request, view):
            user = request.user
            if not user.is_authenticated:
                return False
            return user.profile in profiles or (read_all and request.method in permissions.SAFE_METHODS)

    return Permission


class SoftDeleteModelViewSet(viewsets.ModelViewSet):
    """CRUD de cadastro (RN05): grava quem criou/alterou, DELETE inativa e POST .../reactivate/ reativa.

    Aceita ?is_active=true|false na listagem.
    """

    def get_queryset(self):
        queryset = super().get_queryset()
        is_active = self.request.query_params.get("is_active")
        if is_active in ("true", "false"):
            queryset = queryset.filter(is_active=is_active == "true")
        return queryset

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user, updated_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)

    def perform_destroy(self, instance):
        self._set_active(instance, False)

    @action(detail=True, methods=["post"])
    def reactivate(self, request, pk=None):
        instance = self.get_object()
        self._set_active(instance, True)
        return Response(self.get_serializer(instance).data)

    def _set_active(self, instance, is_active):
        instance.is_active = is_active
        instance.updated_by = self.request.user
        instance.save(update_fields=["is_active", "updated_by", "updated_at"])
