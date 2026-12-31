"""Viewsets da API v1. Exemplo a seguir: apps/materials/api/v1/viewsets.py."""

from datetime import date

from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.exceptions import MethodNotAllowed, ValidationError
from rest_framework.response import Response
from rest_framework.viewsets import ReadOnlyModelViewSet

from apps.core.permissions import HasProfile
from apps.stock.enums import MovementType
from apps.stock.models import StockEntry, StockMovement
from apps.stock.selectors import (
    list_stock_balance,
    list_stock_below_minimum,
    list_stock_movement_history,
)
from apps.stock.services import (
    register_movement,
    register_stock_entry,
    update_stock_entry_header,
)
from apps.users.enums import Profile

from .serializers import (
    StockAdjustmentCreateSerializer,
    StockBalanceSerializer,
    StockEntryCreateSerializer,
    StockEntryHeaderUpdateSerializer,
    StockEntrySerializer,
    StockMinimumSerializer,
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

    def get_queryset(self):
        if self.action != "list":
            return super().get_queryset()

        material_id = self._parse_int_param("material")
        start_date = self._parse_date_param("data_inicio")
        end_date = self._parse_date_param("data_fim")

        if start_date is not None and end_date is not None and start_date > end_date:
            raise ValidationError(
                {
                    "data_fim": [
                        _("A data final deve ser igual ou posterior à data inicial.")
                    ]
                }
            )

        return list_stock_movement_history(
            material_id=material_id,
            start_date=start_date,
            end_date=end_date,
        )

    def _parse_int_param(self, name):
        raw_value = self.request.query_params.get(name)
        if raw_value in (None, ""):
            return None
        try:
            return int(raw_value)
        except (TypeError, ValueError):
            raise ValidationError({name: [_("Informe um material válido.")]})

    def _parse_date_param(self, name):
        raw_value = self.request.query_params.get(name)
        if raw_value in (None, ""):
            return None
        try:
            return date.fromisoformat(raw_value)
        except (TypeError, ValueError):
            label = "data inicial" if name == "data_inicio" else "data final"
            raise ValidationError(
                {name: [_("Informe uma %(label)s válida (AAAA-MM-DD).") % {"label": label}]}
            )

    @extend_schema(
        parameters=[
            OpenApiParameter(
                "material",
                int,
                OpenApiParameter.QUERY,
                description="Filtra pelo material (id).",
            ),
            OpenApiParameter(
                "data_inicio",
                str,
                OpenApiParameter.QUERY,
                description="Data inicial do período (AAAA-MM-DD), inclusiva.",
            ),
            OpenApiParameter(
                "data_fim",
                str,
                OpenApiParameter.QUERY,
                description="Data final do período (AAAA-MM-DD), inclusiva.",
            ),
        ],
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)


class StockBalanceViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Consulta de saldo (RF11): GET /api/v1/stock-balance/ — somente leitura (RN01)."""

    serializer_class = StockBalanceSerializer
    permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER)]

    def get_queryset(self):
        raw_category = self.request.query_params.get("categoria")
        category_id = None
        if raw_category not in (None, ""):
            try:
                category_id = int(raw_category)
            except ValueError:
                raise ValidationError(
                    {"categoria": [_("Informe uma categoria válida.")]}
                )

        return list_stock_balance(
            search=self.request.query_params.get("search", ""),
            category_id=category_id,
        )

    @extend_schema(
        parameters=[
            OpenApiParameter(
                "search",
                str,
                OpenApiParameter.QUERY,
                description="Busca por descrição ou código.",
            ),
            OpenApiParameter(
                "categoria",
                int,
                OpenApiParameter.QUERY,
                description="Filtra pela categoria (id).",
            ),
        ],
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)


class StockMinimumViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Materiais abaixo do estoque mínimo (RF13): GET /api/v1/stock-minimum/ — somente leitura."""

    serializer_class = StockMinimumSerializer
    permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER)]

    def get_queryset(self):
        return list_stock_below_minimum()

    @extend_schema(
        description=(
            "Lista os materiais ativos com saldo atual abaixo do estoque mínimo, com o "
            "status em texto (RNF02). Somente leitura."
        ),
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)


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


class StockAdjustmentViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    """Ajustes de estoque (RF10): GET/POST /api/v1/stock-adjustments/."""

    queryset = (
        StockMovement.objects.filter(movement_type=MovementType.AJUSTE)
        .select_related("material", "created_by", "updated_by")
        .order_by("-created_at", "-pk")
    )
    serializer_class = StockMovementSerializer
    permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER)]
    http_method_names = ["get", "post", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return StockAdjustmentCreateSerializer
        return StockMovementSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        movement = register_movement(
            material_id=serializer.validated_data["material"],
            movement_type=serializer.validated_data.get(
                "movement_type", MovementType.AJUSTE
            ),
            quantity=serializer.validated_data["quantity"],
            unit_value=serializer.validated_data.get("unit_value"),
            adjustment_reason=serializer.validated_data["adjustment_reason"],
            justification=serializer.validated_data["justification"],
            user=request.user,
        )
        output = StockMovementSerializer(movement, context=self.get_serializer_context())
        return Response(output.data, status=status.HTTP_201_CREATED)