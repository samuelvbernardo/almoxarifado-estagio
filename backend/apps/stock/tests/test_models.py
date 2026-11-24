from datetime import date
from decimal import Decimal

import pytest
from django.db import IntegrityError, transaction

from apps.materials.tests.fixtures_materiais import *  # noqa: F401,F403
from apps.stock.enums import AdjustmentReason, MovementType
from apps.stock.models import StockEntry, StockExit, StockMovement
from apps.sectors.models import Sector
from apps.suppliers.models import Suppliers

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize(
    "invalid_case",
    [
        "quantidade_zero",
        "entrada_negativa",
        "saida_positiva",
        "valor_unitario_negativo",
        "custo_medio_negativo",
        "saldo_apos_negativo",
    ],
)
def test_banco_rejeita_movimentacao_invalida(invalid_case, make_material):
    material = make_material()
    values = {
        "material": material,
        "movement_type": MovementType.AJUSTE,
        "quantity": Decimal("1"),
        "unit_value": Decimal("1"),
        "balance_after": Decimal("1"),
        "average_cost_after": Decimal("1"),
        "adjustment_reason": AdjustmentReason.OTHER,
    }

    if invalid_case == "quantidade_zero":
        values["quantity"] = Decimal("0")
    elif invalid_case == "entrada_negativa":
        supplier = Suppliers.objects.create(
            razao_social="Fornecedor de teste",
            cnpj="11222333000181",
            telefone="11999999999",
            email="fornecedor@teste.com",
        )
        values.update(
            movement_type=MovementType.ENTRADA,
            quantity=Decimal("-1"),
            adjustment_reason=None,
            entry=StockEntry.objects.create(
                supplier=supplier,
                invoice_series="1",
                invoice_number="123",
                issue_date=date(2026, 1, 1),
                arrival_date=date(2026, 1, 2),
            ),
        )
    elif invalid_case == "saida_positiva":
        sector = Sector.objects.create(name="Setor de teste")
        values.update(
            movement_type=MovementType.SAIDA,
            quantity=Decimal("1"),
            adjustment_reason=None,
            exit=StockExit.objects.create(sector=sector),
        )
    elif invalid_case == "valor_unitario_negativo":
        values["unit_value"] = Decimal("-1")
    elif invalid_case == "custo_medio_negativo":
        values["average_cost_after"] = Decimal("-1")
    elif invalid_case == "saldo_apos_negativo":
        values["balance_after"] = Decimal("-1")

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            StockMovement.objects.create(**values)
