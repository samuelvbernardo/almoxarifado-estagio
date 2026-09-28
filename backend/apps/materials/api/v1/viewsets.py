from rest_framework.filters import SearchFilter

from apps.core.permissions import HasProfile
from apps.core.viewsets import SoftDeleteModelViewSet
from apps.materials.models import Category
from apps.users.models import Profile

from .serializers import CategorySerializer


class CategoryViewSet(SoftDeleteModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER, read_all=True)]
    filter_backends = [SearchFilter]
    search_fields = ["name"]
