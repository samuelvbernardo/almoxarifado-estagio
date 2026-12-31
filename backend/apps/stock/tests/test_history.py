import time
from datetime import datetime
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.materials.enums import UnitOfMeasure
from apps.materials.models import Category, Materials
from apps.materials.tests.fixtures_materiais import *  # noqa: F401,F403
from apps.sectors.models import Sector
from apps.stock.enums import AdjustmentReason, MovementType
from apps.stock.models import StockEntry, StockExit, StockMovement
from apps.stock.services import register_movement
from apps.suppliers.models import Suppliers
from apps.users.enums import Profile

pytestmark = pytest.mark.django_db

URL = "/api/v1/stock-movements/"


def _adjustment(
    material,
    user,
    *,
    quantity="10",
    unit_value="5",
    reason=AdjustmentReason.INITIAL_BALANCE,
    justification="Registro do saldo inicial",
):
    return register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal(quantity),
        unit_value=Decimal(unit_value),
        user=user,
        adjustment_reason=reason,
        justification=justification,
    )


def _set_created_at(movement, value):
    StockMovement.objects.filter(pk=movement.pk).update(created_at=value)
    movement.refresh_from_db()
    return movement


def test_historico_traz_campos_exigidos_e_quem_registrou(client_as, make_material):
    client = client_as(Profile.STOREKEEPER)
    material = make_material(
        saldo_atual=Decimal("10"),
        custo_medio=Decimal("5"),
    )

    movement = _adjustment(
        material,
        client.user,
        quantity="-2",
        unit_value="5",
        reason=AdjustmentReason.COUNT_DIFFERENCE,
        justification="Correção após contagem física",
    )
    movement.refresh_from_db()

    response = client.get(URL, {"material": material.pk})

    assert response.status_code == 200
    assert response.data["count"] == 1
    row = response.data["results"][0]
    assert row["id"] == movement.pk
    assert row["material"] == material.pk
    assert row["movement_type"] == MovementType.AJUSTE
    assert row["movement_type_display"] == "Ajuste"
    assert row["quantity"] == str(movement.quantity)
    assert row["unit_value"] == str(movement.unit_value)
    assert row["balance_after"] == str(movement.balance_after)
    assert row["average_cost_after"] == str(movement.average_cost_after)
    assert row["adjustment_reason"] == AdjustmentReason.COUNT_DIFFERENCE
    assert row["adjustment_reason_display"] == "Diferença de contagem"
    assert row["justification"] == "Correção após contagem física"
    assert row["created_by"] == client.user.pk
    assert row["created_by_name"] == client.user.name
    assert row["created_at"] is not None


def test_tipo_da_movimentacao_aparece_em_texto_para_os_tres_tipos(client_as, make_material):
    client = client_as(Profile.STOREKEEPER)
    user = client.user
    material = make_material(saldo_atual=Decimal("10"), custo_medio=Decimal("5"))
    supplier = Suppliers.objects.create(
        razao_social="Fornecedor Teste",
        cnpj="11222333000181",
        telefone="83999999999",
        email="fornecedor@teste.local",
    )
    today = timezone.localdate()
    entry = StockEntry.objects.create(
        supplier=supplier,
        invoice_series="1",
        invoice_number="1001",
        issue_date=today,
        arrival_date=today,
    )
    register_movement(
        material_id=material.pk,
        movement_type=MovementType.ENTRADA,
        quantity=Decimal("2"),
        unit_value=Decimal("6"),
        entry=entry,
        user=user,
    )
    sector = Sector.objects.create(name="Setor Teste")
    exit_obj = StockExit.objects.create(sector=sector)
    register_movement(
        material_id=material.pk,
        movement_type=MovementType.SAIDA,
        quantity=Decimal("-1"),
        exit=exit_obj,
        user=user,
    )
    _adjustment(
        material,
        user,
        quantity="1",
        unit_value="5",
        reason=AdjustmentReason.OTHER,
        justification="Ajuste de conferência",
    )

    response = client.get(URL, {"material": material.pk})

    assert response.status_code == 200
    assert [row["movement_type"] for row in response.data["results"]] == [
        "AJUSTE",
        "SAIDA",
        "ENTRADA",
    ]
    assert [row["movement_type_display"] for row in response.data["results"]] == [
        "Ajuste",
        "Saída",
        "Entrada",
    ]


def test_filtra_por_material(client_as, make_material):
    client = client_as(Profile.STOREKEEPER)
    first = make_material(descricao="Primeiro")
    second = make_material(descricao="Segundo")
    first_movement = _adjustment(first, client.user)
    _adjustment(second, client.user)

    response = client.get(URL, {"material": first.pk})

    assert response.status_code == 200
    assert response.data["count"] == 1
    assert response.data["results"][0]["id"] == first_movement.pk
    assert client.get(URL).data["count"] == 2


def test_periodo_usa_created_at_com_limites_inclusivos_e_fuso_local(
    client_as, make_material
):
    client = client_as(Profile.STOREKEEPER)
    material = make_material()
    before = _set_created_at(
        _adjustment(material, client.user),
        timezone.make_aware(datetime(2026, 1, 9, 23, 59, 59)),
    )
    first_day = _set_created_at(
        _adjustment(material, client.user),
        timezone.make_aware(datetime(2026, 1, 10, 0, 0, 0)),
    )
    last_day = _set_created_at(
        _adjustment(material, client.user),
        timezone.make_aware(datetime(2026, 1, 12, 23, 59, 59)),
    )
    after = _set_created_at(
        _adjustment(material, client.user),
        timezone.make_aware(datetime(2026, 1, 13, 0, 0, 0)),
    )

    response = client.get(
        URL,
        {
            "material": material.pk,
            "data_inicio": "2026-01-10",
            "data_fim": "2026-01-12",
        },
    )

    assert response.status_code == 200
    assert response.data["count"] == 2
    assert [row["id"] for row in response.data["results"]] == [
        last_day.pk,
        first_day.pk,
    ]
    assert before.pk not in [row["id"] for row in response.data["results"]]
    assert after.pk not in [row["id"] for row in response.data["results"]]


def test_periodo_segue_created_at_da_movimentacao_e_nao_updated_at(
    client_as, make_material
):
    client = client_as(Profile.STOREKEEPER)
    material = make_material()
    movement = _adjustment(material, client.user)
    StockMovement.objects.filter(pk=movement.pk).update(
        created_at=timezone.make_aware(datetime(2026, 2, 10, 12, 0, 0)),
        updated_at=timezone.make_aware(datetime(2026, 2, 20, 12, 0, 0)),
    )

    created_period = client.get(
        URL,
        {
            "material": material.pk,
            "data_inicio": "2026-02-10",
            "data_fim": "2026-02-10",
        },
    )
    updated_period = client.get(
        URL,
        {
            "material": material.pk,
            "data_inicio": "2026-02-20",
            "data_fim": "2026-02-20",
        },
    )

    assert created_period.data["count"] == 1
    assert created_period.data["results"][0]["id"] == movement.pk
    assert updated_period.data["count"] == 0


def test_parametros_invalidos_retornam_400_no_formato_unico(client_as, make_material):
    client = client_as(Profile.STOREKEEPER)
    material = make_material()

    invalid_material = client.get(URL, {"material": "abc"})
    assert invalid_material.status_code == 400
    assert invalid_material.data["fields"]["material"] == [
        "Informe um material válido."
    ]

    invalid_start = client.get(URL, {"data_inicio": "10/01/2026"})
    assert invalid_start.status_code == 400
    assert invalid_start.data["fields"]["data_inicio"] == [
        "Informe uma data inicial válida (AAAA-MM-DD)."
    ]

    invalid_end = client.get(URL, {"data_fim": "xxx"})
    assert invalid_end.status_code == 400
    assert invalid_end.data["fields"]["data_fim"] == [
        "Informe uma data final válida (AAAA-MM-DD)."
    ]

    inverted = client.get(
        URL,
        {
            "material": material.pk,
            "data_inicio": "2026-03-10",
            "data_fim": "2026-03-01",
        },
    )
    assert inverted.status_code == 400
    assert inverted.data["fields"]["data_fim"] == [
        "A data final deve ser igual ou posterior à data inicial."
    ]


@pytest.mark.parametrize("profile", [Profile.ADMIN, Profile.STOREKEEPER])
def test_admin_e_almoxarife_consultam_historico(client_as, profile, make_material):
    client = client_as(profile)
    material = make_material()
    _adjustment(material, client.user)

    response = client.get(
        URL,
        {
            "material": material.pk,
            "data_inicio": str(timezone.localdate()),
            "data_fim": str(timezone.localdate()),
        },
    )

    assert response.status_code == 200
    assert response.data["count"] == 1


def test_sem_login_retorna_401():
    assert APIClient().get(URL).status_code == 401


def test_consulta_nao_faz_uma_query_por_movimentacao(client_as, make_material):
    client = client_as(Profile.STOREKEEPER)
    material = make_material()
    for _ in range(25):
        _adjustment(material, client.user)

    with CaptureQueriesContext(connection) as captured:
        response = client.get(URL, {"material": material.pk})

    assert response.status_code == 200
    assert len(response.data["results"]) == 20
    assert len(captured) <= 3


def test_consulta_em_ate_2_segundos_com_5000_materiais_e_100000_movimentacoes(
    client_as,
):  # RNF11
    category = Category.objects.create(name="Categoria de desempenho")
    materials = [
        Materials(
            descricao=f"Material de teste {index:05d}",
            categoria=category,
            unidade=UnitOfMeasure.unid,
            estoque_minimo=Decimal("0"),
            localizacao="Corredor A",
            saldo_atual=Decimal("5"),
        )
        for index in range(5_000)
    ]
    Materials.objects.bulk_create(materials, batch_size=1_000)
    selected = Materials.objects.filter(categoria=category).order_by("pk").first()
    movements = [
        StockMovement(
            material=selected,
            movement_type=MovementType.AJUSTE,
            quantity=Decimal("1"),
            unit_value=Decimal("1"),
            balance_after=Decimal("1"),
            average_cost_after=Decimal("1"),
            adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
            justification="Carga de teste de desempenho",
        )
        for _ in range(100_000)
    ]
    StockMovement.objects.bulk_create(movements, batch_size=5_000)

    client = client_as(Profile.STOREKEEPER)
    today = str(timezone.localdate())
    params = {
        "material": selected.pk,
        "data_inicio": today,
        "data_fim": today,
    }
    client.get(URL, params)  # aquece a conexão

    started = time.perf_counter()
    response = client.get(URL, params)
    elapsed = time.perf_counter() - started

    assert response.status_code == 200
    assert response.data["count"] == 100_000
    assert len(response.data["results"]) == 20
    assert elapsed < 2.0
