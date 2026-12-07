from rest_framework import routers

from .viewsets import StockEntryViewSet, StockMovementViewSet

router = routers.SimpleRouter()
router.register(r"stock-movements", StockMovementViewSet)
router.register(r"stock-entries", StockEntryViewSet)

urlpatterns = router.urls