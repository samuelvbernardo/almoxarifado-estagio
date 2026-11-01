from rest_framework import routers
from .viewsets import FornecedorViewSet


router = routers.SimpleRouter()
router.register(r"Suppliers", FornecedorViewSet, basename="suppliers")
urlpatterns = router.urls
