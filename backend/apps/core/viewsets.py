from django.contrib.admin.models import ADDITION, CHANGE
from django.utils.translation import gettext as _
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.logs.services import record_action


class SoftDeleteModelViewSet(viewsets.ModelViewSet):
    """CRUD de cadastro (RN05): grava quem criou/alterou, DELETE inativa e POST .../reactivate/ reativa.

    Mostra só os ativos; ?is_active=false lista os inativos. Toda ação fica no registro de ações (RN15).
    """

    def get_queryset(self):
        if self.action == "reactivate" or self.request.query_params.get("is_active") == "false":
            return self.queryset.model.all_objects.filter(is_active=False)
        return super().get_queryset()

    def perform_create(self, serializer):
        obj = serializer.save(created_by=self.request.user, updated_by=self.request.user)
        record_action(self.request.user, obj, ADDITION, [{"added": {}}])

    def perform_update(self, serializer):
        obj = serializer.save(updated_by=self.request.user)
        fields = [str(field.verbose_name) for field in obj._meta.fields if field.name in serializer.validated_data]
        record_action(self.request.user, obj, CHANGE, [{"changed": {"fields": fields}}])

    def perform_destroy(self, instance):
        self._set_active(instance, False, _("Inativado."))

    @action(detail=True, methods=["post"])
    def reactivate(self, request, pk=None):
        instance = self.get_object()
        self._set_active(instance, True, _("Reativado."))
        return Response(self.get_serializer(instance).data)

    def _set_active(self, instance, is_active, message):
        instance.is_active = is_active
        instance.updated_by = self.request.user
        instance.save(update_fields=["is_active", "updated_by", "updated_at"])
        record_action(self.request.user, instance, CHANGE, message)
