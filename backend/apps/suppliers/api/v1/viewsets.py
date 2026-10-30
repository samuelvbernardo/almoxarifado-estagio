from rest_framework import mixins, permissions, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.suppliers.models import Suppliers

from .serializers import SupplierSerializer


class FornecedorViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,  # sem DestroyModelMixin: nada é excluído (RN05)
):
    serializer_class = SupplierSerializer
    permission_classes = [permissions.IsAuthenticated]  # trocar pela permissão por perfil depois

    def get_queryset(self):
        qs = Suppliers.all_objects.all()  # enxerga ativos e inativos
        if self.action == "list":
            status = self.request.query_params.get("status", "ativos")
            if status == "ativos":
                qs = qs.filter(is_active=True)
            elif status == "inativos":
                qs = qs.filter(is_active=False)
        return qs  # nas ações de detalhe (editar, inativar, reativar) acha qualquer um

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user, updated_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)

    @action(detail=True, methods=["post"])
    def inativar(self, request, pk=None):
        fornecedor = self.get_object()
        fornecedor.is_active = False
        fornecedor.updated_by = request.user
        fornecedor.save()
        return Response(self.get_serializer(fornecedor).data)

    @action(detail=True, methods=["post"])
    def reativar(self, request, pk=None):
        fornecedor = self.get_object()
        fornecedor.is_active = True
        fornecedor.updated_by = request.user
        fornecedor.save()
        return Response(self.get_serializer(fornecedor).data)