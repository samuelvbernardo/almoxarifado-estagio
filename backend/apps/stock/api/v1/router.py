from rest_framework import routers

from .viewsets import StockMovementViewSet

router = routers.SimpleRouter()
router.register(r"stock-movements", StockMovementViewSet)

urlpatterns = router.urls
