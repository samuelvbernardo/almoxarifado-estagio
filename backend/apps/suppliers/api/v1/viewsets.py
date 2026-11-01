from rest_framework import mixins, permissions, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from apps.suppliers.models import Suppliers
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from .serializers import SupplierSerializer
from apps.suppliers.permissions import PodeGerenciarFornecedores

@extend_schema_view(
    list=extend_schema(
        parameters=[
            OpenApiParameter(
                "status", str, enum=["ativos", "inativos", "todos"],
                description="Filtra a lista: ativos (padrão), inativos ou todos.",
            )
        ]
    )
)


class FornecedorViewSet( mixins.CreateModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, mixins.ListModelMixin, viewsets.GenericViewSet,):  # sem DestroyModelMixin: nada é excluído (RN05)
    queryset = Suppliers.all_objects.all()
    serializer_class = SupplierSerializer
    permission_classes = [IsAuthenticated, PodeGerenciarFornecedores]

    def get_queryset(self):
        qs = super().get_queryset()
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
    
    
    @extend_schema(request=None, responses=SupplierSerializer)
    @action(detail=True, methods=["post"])
    def inativar(self, request, pk=None):
        fornecedor = self.get_object()
        fornecedor.is_active = False
        fornecedor.updated_by = request.user
        fornecedor.save()
        return Response(self.get_serializer(fornecedor).data)

    @extend_schema(request=None, responses=SupplierSerializer)
    @action(detail=True, methods=["post"])
    def reativar(self, request, pk=None):
        fornecedor = self.get_object()
        fornecedor.is_active = True
        fornecedor.updated_by = request.user
        fornecedor.save()
        return Response(self.get_serializer(fornecedor).data)