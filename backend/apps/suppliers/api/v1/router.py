from rest_framework import routers
from .viewsets import FornecedorViewSet
router = routers.SimpleRouter()
router.register("Suppliers", FornecedorViewSet, basename="fornecedor")
urlpatterns = router.urls
