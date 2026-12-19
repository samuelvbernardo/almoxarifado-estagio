from rest_framework import routers

from .viewsets import StockBalanceViewSet, StockMovementViewSet

router = routers.SimpleRouter()
router.register(r"stock-movements", StockMovementViewSet)
router.register(r"stock-balance", StockBalanceViewSet, basename="stock-balance")

urlpatterns = router.urls
