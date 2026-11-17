from rest_framework import routers

from .viewsets import CategoryViewSet, MaterialsViewSet

router = routers.SimpleRouter()
router.register(r"categories", CategoryViewSet)
router.register(r"materials", MaterialsViewSet)
urlpatterns = router.urls
