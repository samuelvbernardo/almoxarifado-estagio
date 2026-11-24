"""Serializers da API v1. Exemplo a seguir: apps/materials/api/v1/serializers.py."""

from rest_framework import serializers

from apps.stock.models import StockMovement


class StockMovementSerializer(serializers.ModelSerializer):
    class Meta:
        model = StockMovement
        fields = [
            "id",
            "material",
            "entry",
            "exit",
            "movement_type",
            "quantity",
            "unit_value",
            "balance_after",
            "average_cost_after",
            "adjustment_reason",
            "justification",
            "created_by",
            "created_at",
            "updated_by",
            "updated_at",
        ]
        read_only_fields = fields
