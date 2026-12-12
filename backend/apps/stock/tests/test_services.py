from concurrent.futures import ThreadPoolExecutor
from datetime import date
from decimal import Decimal
from threading import Barrier

import pytest
from django.core.exceptions import ValidationError
from django.db import close_old_connections
from apps.stock.enums import AdjustmentReason, MovementType
from apps.stock.services import register_movement, register_movements
from apps.materials.tests.fixtures_materiais import *  # noqa: F401,F403
from apps.stock.models import StockEntry, StockExit, StockMovement
from apps.sectors.models import Sector
from apps.suppliers.models import Suppliers

pytestmark = pytest.mark.django_db


def test_ajuste_positivo_atualiza_saldo(make_material, storekeeper):
    material = make_material()

    movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("10"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )

    material.refresh_from_db()

    assert movement.quantity == Decimal("10")
    assert movement.balance_after == Decimal("10")
    assert material.saldo_atual == Decimal("10")
    assert movement.created_by == storekeeper
    assert movement.updated_by == storekeeper
    assert movement.created_at is not None
    assert movement.updated_at is not None
    

def test_entrada_atualiza_saldo_e_custo_com_saldo_zero(make_material, storekeeper):
    material = make_material()
    supplier = Suppliers.objects.create(
        razao_social="Fornecedor de teste",
        cnpj="11222333000181",
        telefone="11999999999",
        email="fornecedor@teste.com",
    )
    entry = StockEntry.objects.create(
        supplier=supplier,
        invoice_series="1",
        invoice_number="123",
        issue_date=date(2026, 1, 1),
        arrival_date=date(2026, 1, 2),
    )

    movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.ENTRADA,
        quantity=Decimal("3"),
        unit_value=Decimal("7.25"),
        user=storekeeper,
        entry=entry,
    )

    material.refresh_from_db()

    assert movement.balance_after == Decimal("3")
    assert movement.average_cost_after == Decimal("7.2500")
    assert material.saldo_atual == Decimal("3")
    assert material.custo_medio == Decimal("7.25")


def test_saldo_atual_e_soma_das_movimentacoes(
    make_material, storekeeper
):
    material = make_material()
    register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("10"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )

    supplier = Suppliers.objects.create(
        razao_social="Fornecedor de teste",
        cnpj="11222333000181",
        telefone="11999999999",
        email="fornecedor@teste.com",
    )
    entry = StockEntry.objects.create(
        supplier=supplier,
        invoice_series="1",
        invoice_number="123",
        issue_date=date(2026, 1, 1),
        arrival_date=date(2026, 1, 2),
    )
    entry_movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.ENTRADA,
        quantity=Decimal("5"),
        unit_value=Decimal("7"),
        user=storekeeper,
        entry=entry,
    )

    sector = Sector.objects.create(name="Setor do saldo acumulado")
    stock_exit = StockExit.objects.create(sector=sector)
    register_movement(
        material_id=material.pk,
        movement_type=MovementType.SAIDA,
        quantity=Decimal("-3"),
        user=storekeeper,
        exit=stock_exit,
    )
    register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("-2"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.COUNT_DIFFERENCE,
        justification="Correção da contagem",
    )

    material.refresh_from_db()
    movements = list(
        StockMovement.objects.filter(material=material).order_by(
            "created_at", "pk"
        )
    )
    running_balance = Decimal("0")

    for movement in movements:
        running_balance += movement.quantity
        assert movement.balance_after == running_balance

    assert material.saldo_atual == running_balance
    assert entry_movement.average_cost_after == Decimal("5.6667")
    assert material.custo_medio == Decimal("5.6667")
    assert material.saldo_atual == sum(
        (movement.quantity for movement in movements),
        Decimal("0"),
    )


def test_impede_saldo_negativo(make_material, storekeeper):
    material = make_material()

    # Registra o saldo inicial de 5 unidades.
    register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("5"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )

    # Tenta retirar 6 unidades, deixando o saldo negativo.
    with pytest.raises(ValidationError):
        register_movement(
            material_id=material.pk,
            movement_type=MovementType.AJUSTE,
            quantity=Decimal("-6"),
            user=storekeeper,
            adjustment_reason=AdjustmentReason.COUNT_DIFFERENCE,
            justification="Correção da contagem",
        )

    material.refresh_from_db()

    assert material.saldo_atual == Decimal("5")

def test_recalcula_custo_medio_ponderado(make_material, storekeeper):
    material = make_material()

    register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("10"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )

    movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("10"),
        unit_value=Decimal("10"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.DONATION,
        justification="Recebimento de nova doacao",
    )

    material.refresh_from_db()

    assert movement.average_cost_after == Decimal("7.5000")
    assert material.custo_medio == Decimal("7.50")
    assert material.saldo_atual == Decimal("20")   


def test_custo_medio_periodico_salva_quatro_casas(make_material, storekeeper):
    material = make_material()
    register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("10"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )

    movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("5"),
        unit_value=Decimal("7"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.DONATION,
        justification="Recebimento de nova doacao",
    )

    material.refresh_from_db()

    assert movement.average_cost_after == Decimal("5.6667")
    assert material.custo_medio == Decimal("5.6667")
    assert material.saldo_atual == Decimal("15")



def test_movimentacao_nao_pode_ser_editada(make_material, storekeeper):
    material = make_material()

    movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("10"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )

    movement.quantity = Decimal("20")

    with pytest.raises(ValidationError):
        movement.save()    
        

def test_movimentacao_nao_pode_ser_excluida(make_material, storekeeper):
    material = make_material()

    movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("10"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )

    with pytest.raises(ValidationError):
        movement.delete()

    assert type(movement).objects.filter(pk=movement.pk).exists()
    
def test_movimentacao_nao_pode_ser_excluida_em_massa(
    make_material, storekeeper
):
    material = make_material()

    movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("10"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )

    with pytest.raises(ValidationError):
        type(movement).objects.filter(pk=movement.pk).delete()

    assert type(movement).objects.filter(pk=movement.pk).exists()
def test_ajuste_negativo_nao_altera_custo_medio(make_material, storekeeper):
    material = make_material()

    register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("10"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )

    movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("-2"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.COUNT_DIFFERENCE,
        justification="Correção da contagem",
    )

    material.refresh_from_db()

    assert movement.average_cost_after == Decimal("5.0000")
    assert material.custo_medio == Decimal("5.00")
    assert material.saldo_atual == Decimal("8")


def test_lote_reverte_movimentacoes_anteriores_se_um_item_falhar(
    make_material, storekeeper
):
    material = make_material()
    valid_adjustment = {
        "material_id": material.pk,
        "movement_type": MovementType.AJUSTE,
        "quantity": Decimal("5"),
        "unit_value": Decimal("5"),
        "user": storekeeper,
        "adjustment_reason": AdjustmentReason.INITIAL_BALANCE,
        "justification": "Registro do saldo inicial",
    }
    invalid_adjustment = {
        **valid_adjustment,
        "quantity": Decimal("-6"),
        "unit_value": None,
        "adjustment_reason": AdjustmentReason.COUNT_DIFFERENCE,
        "justification": "Correção da contagem",
    }

    with pytest.raises(ValidationError):
        register_movements(
            movements=[valid_adjustment, invalid_adjustment],
        )

    material.refresh_from_db()

    assert material.saldo_atual == Decimal("0")
    assert not StockMovement.objects.filter(material=material).exists()


@pytest.mark.django_db(transaction=True)
def test_saidas_concorrentes_nao_deixam_saldo_negativo(
    make_material, storekeeper
):
    material = make_material()
    register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("5"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )

    sector = Sector.objects.create(name="Setor de teste concorrente")
    exits = [
        StockExit.objects.create(sector=sector),
        StockExit.objects.create(sector=sector),
    ]
    barrier = Barrier(2)

    def register_exit(exit_id):
        close_old_connections()
        try:
            barrier.wait(timeout=10)
            register_movement(
                material_id=material.pk,
                movement_type=MovementType.SAIDA,
                quantity=Decimal("-4"),
                user=storekeeper,
                exit=StockExit.objects.get(pk=exit_id),
            )
            return True
        except ValidationError:
            return False
        finally:
            close_old_connections()

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(register_exit, [item.pk for item in exits]))

    material.refresh_from_db()

    assert results.count(True) == 1
    assert results.count(False) == 1
    assert material.saldo_atual == Decimal("1")




def test_saida_nao_altera_custo_medio(make_material, storekeeper):
    material = make_material()

    register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("10"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )

    sector = Sector.objects.create(name="Setor de teste")
    stock_exit = StockExit.objects.create(sector=sector)

    movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.SAIDA,
        quantity=Decimal("-2"),
        user=storekeeper,
        exit=stock_exit,
    )

    material.refresh_from_db()

    assert movement.quantity == Decimal("-2")
    assert movement.unit_value == Decimal("5.00")
    assert movement.average_cost_after == Decimal("5.0000")
    assert material.custo_medio == Decimal("5.00")
    assert material.saldo_atual == Decimal("8")


def test_saida_e_ajuste_negativo_usam_custo_medio_com_quatro_casas(
    make_material, storekeeper
):
    material = make_material()
    register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("10"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )
    register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("5"),
        unit_value=Decimal("7"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.DONATION,
        justification="Recebimento de nova doacao",
    )

    sector = Sector.objects.create(name="Setor do custo médio")
    stock_exit = StockExit.objects.create(sector=sector)
    exit_movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.SAIDA,
        quantity=Decimal("-2"),
        user=storekeeper,
        exit=stock_exit,
    )
    exit_movement.refresh_from_db()

    adjustment = register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("-1"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.COUNT_DIFFERENCE,
        justification="Correção da contagem",
    )
    adjustment.refresh_from_db()
    material.refresh_from_db()

    expected_cost = Decimal("5.6667")
    assert exit_movement.unit_value == expected_cost
    assert exit_movement.average_cost_after == expected_cost
    assert adjustment.unit_value == expected_cost
    assert adjustment.average_cost_after == expected_cost
    assert material.custo_medio == expected_cost


