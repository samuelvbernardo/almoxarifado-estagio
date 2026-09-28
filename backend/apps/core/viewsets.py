from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response


class SoftDeleteModelViewSet(viewsets.ModelViewSet):
    """CRUD de cadastro (RN05): grava quem criou/alterou, DELETE inativa e POST .../reactivate/ reativa.

    Mostra só os ativos; ?is_active=false lista os inativos.
    """

    def get_queryset(self):
        if self.action == "reactivate" or self.request.query_params.get("is_active") == "false":
            return self.queryset.model.all_objects.filter(is_active=False)
        return super().get_queryset()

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
