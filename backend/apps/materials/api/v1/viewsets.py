from rest_framework.filters import SearchFilter

from apps.core.permissions import HasProfile
from apps.core.viewsets import SoftDeleteModelViewSet
from apps.materials.models import Category, Materials
from apps.users.enums import Profile

from .serializers import CategorySerializer, MaterialsSerializer


class CategoryViewSet(SoftDeleteModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER)]
    filter_backends = [SearchFilter]
    search_fields = ["name"]

class MaterialsViewSet(SoftDeleteModelViewSet):
    queryset = Materials.objects.all()
    serializer_class = MaterialsSerializer
    permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER)]
    filter_backends = [SearchFilter]
    search_fields = ["descricao"]