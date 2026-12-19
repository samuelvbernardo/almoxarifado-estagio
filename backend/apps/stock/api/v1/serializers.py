"""Serializers da API v1. Exemplo a seguir: apps/materials/api/v1/serializers.py."""

from rest_framework import serializers

from apps.materials.models import Materials
from apps.stock.models import StockMovement


class StockBalanceSerializer(serializers.ModelSerializer):
    """Linha da consulta de saldo (RF11): saldo atual guardado no material (RN01)."""

    codigo = serializers.CharField(read_only=True)
    categoria_nome = serializers.CharField(source="categoria.name", read_only=True)

    class Meta:
        model = Materials
        fields = [
            "id",
            "codigo",
            "descricao",
            "categoria",
            "categoria_nome",
            "unidade",
            "saldo_atual",
            "estoque_minimo",
            "localizacao",
        ]
        read_only_fields = fields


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
