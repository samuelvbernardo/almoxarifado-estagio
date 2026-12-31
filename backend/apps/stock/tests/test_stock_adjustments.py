from decimal import Decimal
import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction

from apps.materials.models import Category, Materials
from apps.stock.enums import AdjustmentReason, MovementType
from apps.stock.models import StockMovement
from apps.stock.services import register_movement


def _create_material(unit="UNID", balance=Decimal("0"), avg_cost=Decimal("0.0000"), code="MAT-ADJ-1"):
    category, _ = Category.objects.get_or_create(name="Geral")
    return Materials.objects.create(
        descricao=f"Material {code}",
        categoria=category,
        unidade=unit,
        saldo_atual=balance,
        custo_medio=avg_cost,
        estoque_minimo=Decimal("0"),
        localizacao="Prateleira A1",
        is_active=True,
    )


@pytest.mark.django_db
@pytest.mark.parametrize(
    "reason",
    [
        AdjustmentReason.INITIAL_BALANCE,
        AdjustmentReason.COUNT_DIFFERENCE,
        AdjustmentReason.LOSS,
        AdjustmentReason.DAMAGE,
        AdjustmentReason.DONATION,
        AdjustmentReason.OTHER,
    ],
)
def test_ajuste_positivo_aceita_todos_os_motivos_rn08_rn11(admin_user, reason):
    material = _create_material(unit="UNID", avg_cost=Decimal("10.0000"), code=f"ADJ-{reason}")
    mov = register_movement(
        material_id=material.id,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("5"),
        unit_value=Decimal("10.0000"),
        adjustment_reason=reason,
        justification="Ajuste valido com mais de 10 caracteres",
        user=admin_user,
    )
    material.refresh_from_db()
    assert mov.adjustment_reason == reason
    assert material.saldo_atual == Decimal("5")


@pytest.mark.django_db
def test_banco_recusa_ajuste_sem_motivo_ou_justificativa_curta_rn08(admin_user):
    material = _create_material(unit="UNID", code="ADJ-DB-1")

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            StockMovement.objects.create(
                material=material,
                movement_type=MovementType.AJUSTE,
                quantity=Decimal("1"),
                balance_after=Decimal("1"),
                unit_value=Decimal("5.0000"),
                average_cost_after=Decimal("5.0000"),
                adjustment_reason=None,
                justification="Justificativa valida com 10+",
                created_by=admin_user,
            )

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            StockMovement.objects.create(
                material=material,
                movement_type=MovementType.AJUSTE,
                quantity=Decimal("1"),
                balance_after=Decimal("1"),
                unit_value=Decimal("5.0000"),
                average_cost_after=Decimal("5.0000"),
                adjustment_reason=AdjustmentReason.OTHER,
                justification="curta",
                created_by=admin_user,
            )


@pytest.mark.django_db
def test_ajuste_positivo_exige_valor_unitario_sem_custo_rn09(admin_user):
    material = _create_material(unit="UNID", avg_cost=Decimal("0.0000"), code="ADJ-COST-1")
    with pytest.raises(ValidationError):
        register_movement(
            material_id=material.id,
            movement_type=MovementType.AJUSTE,
            quantity=Decimal("3"),
            unit_value=None,
            adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
            justification="Saldo inicial sem custo informado",
            user=admin_user,
        )


@pytest.mark.django_db
def test_ajuste_negativo_nao_pode_deixar_saldo_negativo_rn02(admin_user):
    material = _create_material(
        unit="UNID",
        balance=Decimal("2"),
        avg_cost=Decimal("10.0000"),
        code="ADJ-BAL-1",
    )
    with pytest.raises(ValidationError):
        register_movement(
            material_id=material.id,
            movement_type=MovementType.AJUSTE,
            quantity=Decimal("-3"),
            adjustment_reason=AdjustmentReason.LOSS,
            justification="Perda maior que o saldo atual",
            user=admin_user,
        )