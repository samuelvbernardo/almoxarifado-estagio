"""Serializers da API v1. Exemplo a seguir: apps/materials/api/v1/serializers.py."""

from rest_framework import serializers

from apps.materials.models import Materials
from apps.stock.enums import AdjustmentReason, MovementType
from apps.stock.models import StockEntry, StockEntryHeaderAudit, StockMovement
from apps.suppliers.models import Suppliers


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


class StockEntryItemInputSerializer(serializers.Serializer):
    material = serializers.IntegerField()
    quantity = serializers.DecimalField(max_digits=12, decimal_places=3)
    unit_value = serializers.DecimalField(max_digits=14, decimal_places=4)


class StockEntryCreateSerializer(serializers.Serializer):
    supplier = serializers.IntegerField()
    invoice_series = serializers.CharField(max_length=50)
    invoice_number = serializers.CharField(max_length=50)
    issue_date = serializers.DateField()
    arrival_date = serializers.DateField()
    items = StockEntryItemInputSerializer(many=True)


class StockEntryHeaderUpdateSerializer(serializers.Serializer):
    supplier = serializers.PrimaryKeyRelatedField(
        queryset=Suppliers.all_objects.all(),
        required=False,
    )
    invoice_series = serializers.CharField(max_length=50, required=False)
    invoice_number = serializers.CharField(max_length=50, required=False)
    issue_date = serializers.DateField(required=False)
    arrival_date = serializers.DateField(required=False)


class StockEntryHeaderAuditSerializer(serializers.ModelSerializer):
    class Meta:
        model = StockEntryHeaderAudit
        fields = ["id", "changed_by", "changed_at", "changes"]
        read_only_fields = fields


class StockEntrySerializer(serializers.ModelSerializer):
    movements = StockMovementSerializer(many=True, read_only=True)
    header_audits = StockEntryHeaderAuditSerializer(many=True, read_only=True)

    class Meta:
        model = StockEntry
        fields = [
            "id",
            "supplier",
            "invoice_series",
            "invoice_number",
            "issue_date",
            "arrival_date",
            "created_by",
            "created_at",
            "updated_by",
            "updated_at",
            "movements",
            "header_audits",
        ]
        read_only_fields = fields


class StockAdjustmentCreateSerializer(serializers.Serializer):
    """Payload para criar ajuste de estoque (RF10): POST /api/v1/stock-adjustments/."""

    material = serializers.IntegerField()
    movement_type = serializers.ChoiceField(
        choices=[MovementType.AJUSTE],
        default=MovementType.AJUSTE,
        required=False,
    )
    quantity = serializers.DecimalField(max_digits=12, decimal_places=3)
    adjustment_reason = serializers.ChoiceField(choices=AdjustmentReason.choices)
    justification = serializers.CharField(min_length=10)
    unit_value = serializers.DecimalField(
        max_digits=14,
        decimal_places=4,
        required=False,
        allow_null=True,
    )