"""Viewsets da API v1. Exemplo a seguir: apps/materials/api/v1/viewsets.py."""

from rest_framework import status, viewsets
from rest_framework.exceptions import MethodNotAllowed
from rest_framework.response import Response
from rest_framework.viewsets import ReadOnlyModelViewSet

from apps.core.permissions import HasProfile
from apps.stock.models import StockEntry, StockMovement
from apps.stock.services import register_stock_entry, update_stock_entry_header
from apps.users.enums import Profile

from .serializers import (
    StockEntryCreateSerializer,
    StockEntryHeaderUpdateSerializer,
    StockEntrySerializer,
    StockMovementSerializer,
)


class StockMovementViewSet(ReadOnlyModelViewSet):
    queryset = (
        StockMovement.objects.select_related(
            "material",
            "entry",
            "exit",
            "created_by",
            "updated_by",
        )
        .order_by("-created_at", "-pk")
    )
    serializer_class = StockMovementSerializer
    permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER)]


class StockEntryViewSet(viewsets.ModelViewSet):
    queryset = (
        StockEntry.objects.select_related("supplier", "created_by", "updated_by")
        .prefetch_related("movements__material", "header_audits")
        .order_by("-arrival_date", "-pk")
    )
    serializer_class = StockEntrySerializer
    permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER)]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return StockEntryCreateSerializer
        if self.action == "partial_update":
            return StockEntryHeaderUpdateSerializer
        return StockEntrySerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        entry = register_stock_entry(
            supplier_id=serializer.validated_data["supplier"],
            invoice_series=serializer.validated_data["invoice_series"],
            invoice_number=serializer.validated_data["invoice_number"],
            issue_date=serializer.validated_data["issue_date"],
            arrival_date=serializer.validated_data["arrival_date"],
            items=[
                {
                    "material_id": item["material"],
                    "quantity": item["quantity"],
                    "unit_value": item["unit_value"],
                }
                for item in serializer.validated_data["items"]
            ],
            user=request.user,
        )
        output = StockEntrySerializer(entry, context=self.get_serializer_context())
        return Response(output.data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        entry = self.get_object()
        serializer = self.get_serializer(entry, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        payload = dict(serializer.validated_data)
        if "items" in request.data:
            payload["items"] = request.data["items"]
        updated = update_stock_entry_header(entry=entry, data=payload, user=request.user)
        output = StockEntrySerializer(updated, context=self.get_serializer_context())
        return Response(output.data, status=status.HTTP_200_OK)

    def update(self, request, *args, **kwargs):
        raise MethodNotAllowed("PUT", detail="Use PATCH apenas para corrigir o cabeçalho da entrada.")

    def destroy(self, request, *args, **kwargs):
        raise MethodNotAllowed("DELETE", detail="Entradas e itens de material não podem ser excluídos.")