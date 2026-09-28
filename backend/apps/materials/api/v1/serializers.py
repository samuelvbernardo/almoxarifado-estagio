from apps.core.serializers import SoftDeleteModelSerializer
from apps.materials.models import Category


class CategorySerializer(SoftDeleteModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "is_active", "created_at", "updated_at"]
        read_only_fields = ["is_active"]
