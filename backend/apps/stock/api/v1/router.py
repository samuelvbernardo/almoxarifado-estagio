from rest_framework import routers

from .viewsets import (
    StockBalanceViewSet,
    StockEntryViewSet,
    StockMinimumViewSet,
    StockMovementViewSet,
)

router = routers.SimpleRouter()
router.register(r"stock-movements", StockMovementViewSet)
router.register(r"stock-balance", StockBalanceViewSet, basename="stock-balance")
router.register(r"stock-minimum", StockMinimumViewSet, basename="stock-minimum")
router.register(r"stock-entries", StockEntryViewSet)

urlpatterns = router.urls
