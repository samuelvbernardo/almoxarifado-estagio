import time
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.materials.enums import UnitOfMeasure
from apps.materials.models import Category, Materials
from apps.materials.tests.fixtures_materiais import *  # noqa: F401,F403
from apps.stock.enums import AdjustmentReason, MovementType
from apps.stock.models import StockMovement
from apps.stock.services import register_movement
from apps.users.enums import Profile

pytestmark = pytest.mark.django_db

URL = "/api/v1/stock-minimum/"


def _adjustment(material, user, *, quantity):
    return register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal(quantity),
        unit_value=Decimal("5"),
        user=user,
        adjustment_reason=AdjustmentReason.COUNT_DIFFERENCE,
        justification="Ajuste para conferir o estoque mínimo",
    )


def test_lista_apenas_ativos_abaixo_do_minimo_com_saldo_e_minimo(client_as, make_material):
    category = Category.objects.create(name="Higiene")
    below = make_material(
        descricao="Detergente abaixo",
        categoria=category,
        estoque_minimo=Decimal("10"),
        saldo_atual=Decimal("4"),
    )
    make_material(
        descricao="No limite",
        categoria=category,
        estoque_minimo=Decimal("10"),
        saldo_atual=Decimal("10"),
    )
    make_material(
        descricao="Acima",
        categoria=category,
        estoque_minimo=Decimal("10"),
        saldo_atual=Decimal("11"),
    )
    make_material(
        descricao="Sem estoque mínimo",
        categoria=category,
        estoque_minimo=Decimal("0"),
        saldo_atual=Decimal("0"),
    )
    make_material(
        descricao="Inativo abaixo",
        categoria=category,
        estoque_minimo=Decimal("10"),
        saldo_atual=Decimal("1"),
        is_active=False,
    )
    client = client_as(Profile.STOREKEEPER)

    response = client.get(URL)

    assert response.status_code == 200
    assert response.data["count"] == 1
    assert response.data["results"][0] == {
        "id": below.pk,
        "codigo": below.codigo,
        "descricao": "Detergente abaixo",
        "categoria": category.pk,
        "categoria_nome": "Higiene",
        "unidade": UnitOfMeasure.unid,
        "saldo_atual": "4.000",
        "estoque_minimo": "10.000",
        "localizacao": "Prateleira A",
        "status_display": "Abaixo do estoque mínimo",
    }


def test_material_sai_da_lista_quando_saldo_deixa_de_estar_abaixo(client_as, make_material):
    material = make_material(estoque_minimo=Decimal("10"), saldo_atual=Decimal("0"))
    client = client_as(Profile.STOREKEEPER)

    assert client.get(URL).data["count"] == 1

    _adjustment(material, client.user, quantity="10")
    material.refresh_from_db()
    assert material.saldo_atual == Decimal("10")
    assert client.get(URL).data["count"] == 0

    _adjustment(material, client.user, quantity="-1")
    material.refresh_from_db()
    assert material.saldo_atual == Decimal("9")
    response = client.get(URL)
    assert response.data["count"] == 1
    assert response.data["results"][0]["id"] == material.pk
    assert response.data["results"][0]["saldo_atual"] == "9.000"
    assert response.data["results"][0]["estoque_minimo"] == "10.000"


def test_lista_em_ordem_de_codigo_e_pagina_de_20(client_as, make_material):
    category = Category.objects.create(name="Diversos")
    for index in range(25):
        make_material(
            descricao=f"Material {index:02d}",
            categoria=category,
            estoque_minimo=Decimal("10"),
            saldo_atual=Decimal("1"),
        )
    expected_ids = list(
        Materials.objects.filter(categoria=category).order_by("pk").values_list("id", flat=True)
    )
    client = client_as(Profile.STOREKEEPER)

    response = client.get(URL)
    second_page = client.get(URL, {"page": 2})

    assert response.data["count"] == 25
    codes = [row["codigo"] for row in response.data["results"]]
    assert len(codes) == 20
    assert codes == [f"MAT-{pk:05d}" for pk in expected_ids[:20]]
    assert len(second_page.data["results"]) == 5
    assert second_page.data["results"][0]["codigo"] == f"MAT-{expected_ids[20]:05d}"


def test_consulta_e_somente_leitura_nao_altera_saldo(client_as, make_material):
    material = make_material(estoque_minimo=Decimal("10"), saldo_atual=Decimal("1"))
    client = client_as(Profile.STOREKEEPER)

    assert client.post(URL, {"saldo_atual": "999"}, format="json").status_code == 405
    assert client.put(URL, {}, format="json").status_code == 405
    assert client.patch(URL, {}, format="json").status_code == 405
    assert client.delete(URL).status_code == 405

    material.refresh_from_db()
    assert material.saldo_atual == Decimal("1")


@pytest.mark.parametrize("profile", [Profile.ADMIN, Profile.STOREKEEPER])
def test_admin_e_almoxarife_acessam(client_as, profile, make_material):  # RNF07
    make_material(estoque_minimo=Decimal("10"), saldo_atual=Decimal("1"))
    client = client_as(profile)

    assert client.get(URL).status_code == 200


def test_sem_login_retorna_401(make_material):  # RNF07
    make_material(estoque_minimo=Decimal("10"), saldo_atual=Decimal("1"))

    assert APIClient().get(URL).status_code == 401


def test_consulta_nao_faz_uma_query_por_material(client_as, make_material):
    category = Category.objects.create(name="Diversos")
    for index in range(30):
        make_material(
            descricao=f"Material {index:02d}",
            categoria=category,
            estoque_minimo=Decimal("10"),
            saldo_atual=Decimal("1"),
        )
    client = client_as(Profile.STOREKEEPER)

    with CaptureQueriesContext(connection) as captured:
        response = client.get(URL)

    assert response.status_code == 200
    assert len(response.data["results"]) == 20
    assert len(captured) <= 3  # count + página com select_related


def test_consulta_em_ate_2_segundos_com_5000_materiais_e_100000_movimentacoes(
    client_as,
):  # RNF11
    category = Category.objects.create(name="Categoria de desempenho")
    materials = [
        Materials(
            descricao=f"Material de teste {index:05d}",
            categoria=category,
            unidade=UnitOfMeasure.unid,
            estoque_minimo=Decimal("10"),
            localizacao="Corredor A",
            saldo_atual=Decimal("5") if index % 2 == 0 else Decimal("15"),
        )
        for index in range(5_000)
    ]
    Materials.objects.bulk_create(materials, batch_size=1_000)
    created_materials = list(Materials.objects.filter(categoria=category))
    movements = [
        StockMovement(
            material=created_materials[index % len(created_materials)],
            movement_type=MovementType.AJUSTE,
            quantity=Decimal("1"),
            unit_value=Decimal("1"),
            balance_after=Decimal("1"),
            average_cost_after=Decimal("1"),
            adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
            justification="Carga de teste de desempenho",
        )
        for index in range(100_000)
    ]
    StockMovement.objects.bulk_create(movements, batch_size=5_000)

    client = client_as(Profile.STOREKEEPER)
    client.get(URL)  # aquece a conexão

    started = time.perf_counter()
    response = client.get(URL)
    elapsed = time.perf_counter() - started

    assert response.status_code == 200
    assert response.data["count"] == 2_500
    assert len(response.data["results"]) == 20
    assert elapsed < 2.0
