from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response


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
