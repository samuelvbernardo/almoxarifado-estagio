"""Viewsets da API v1. Exemplo a seguir: apps/materials/api/v1/viewsets.py."""

from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.viewsets import ReadOnlyModelViewSet

from apps.core.permissions import HasProfile
from apps.stock.models import StockMovement
from apps.stock.selectors import list_stock_balance
from apps.users.enums import Profile

from .serializers import StockBalanceSerializer, StockMovementSerializer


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
