from rest_framework import routers

from .viewsets import SectorViewSet

router = routers.SimpleRouter()
router.register(r"sectors", SectorViewSet)

urlpatterns = router.urls