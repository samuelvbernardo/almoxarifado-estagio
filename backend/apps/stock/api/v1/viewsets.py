"""Viewsets da API v1. Exemplo a seguir: apps/materials/api/v1/viewsets.py."""

from rest_framework.viewsets import ReadOnlyModelViewSet

from apps.core.permissions import HasProfile
from apps.stock.models import StockMovement
from apps.users.enums import Profile

from .serializers import StockMovementSerializer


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
