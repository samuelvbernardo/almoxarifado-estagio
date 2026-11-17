"""Viewsets da API v1. Exemplo a seguir: apps/materials/api/v1/viewsets.py."""
from rest_framework.filters import SearchFilter
from apps.core.permissions import HasProfile
from apps.core.viewsets import SoftDeleteModelViewSet
from apps.sectors.models import Sector
from apps.users.enums import Profile
from .serializers import SectorSerializer
class SectorViewSet(SoftDeleteModelViewSet):
    queryset = Sector.objects.all()
    serializer_class = SectorSerializer
    permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER)]
    filter_backends = [SearchFilter]
    search_fields = ["name"]
    
    

