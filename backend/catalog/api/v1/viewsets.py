from rest_framework.filters import SearchFilter

from accounts.models import Profile
from catalog.models import Category
from core.api import HasProfile, SoftDeleteModelViewSet

from .serializers import CategorySerializer


class CategoryViewSet(SoftDeleteModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER, read_all=True)]
    filter_backends = [SearchFilter]
    search_fields = ["name"]
