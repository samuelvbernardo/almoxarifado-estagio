"""Serializers da API v1. Exemplo a seguir: apps/materials/api/v1/serializers.py."""
from apps.core.serializers import SoftDeleteModelSerializer
from apps.sectors.models import Sector
class SectorSerializer(SoftDeleteModelSerializer):
    class Meta:
        model = Sector
        fields = ["id", "name", "is_active", "created_at", "updated_at"]
        read_only_fields = ["is_active"]