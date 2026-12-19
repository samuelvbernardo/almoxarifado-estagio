import time
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.materials.enums import UnitOfMeasure
from apps.materials.models import Category, Materials
from apps.materials.tests.fixtures_materiais import *  # noqa: F401,F403
from apps.stock.enums import AdjustmentReason, MovementType
from apps.stock.models import StockMovement
from apps.stock.services import register_movement
from apps.users.enums import Profile

pytestmark = pytest.mark.django_db

URL = "/api/v1/stock-balance/"


def test_lista_codigo_descricao_categoria_unidade_e_saldo(client_as, make_material):
    client = client_as(Profile.STOREKEEPER)
    material = make_material(descricao="Detergente Neutro")

    response = client.get(URL)

    assert response.status_code == 200
    assert response.data["count"] == 1
    assert response.data["results"][0] == {
        "id": material.pk,
        "codigo": material.codigo,
        "descricao": "Detergente Neutro",
        "categoria": material.categoria_id,
        "categoria_nome": material.categoria.name,
        "unidade": material.unidade,
        "saldo_atual": "0.000",
        "estoque_minimo": "1.000",
        "localizacao": "Prateleira A",
    }


def test_lista_em_ordem_de_codigo_e_pagina_de_20(client_as, make_material):
    category = Category.objects.create(name="Diversos")
    for index in range(25):
        make_material(descricao=f"Material {index:02d}", categoria=category)
    expected_codes = list(
        Materials.objects.filter(categoria=category)
        .order_by("pk")
        .values_list("id", flat=True)
    )
    client = client_as(Profile.STOREKEEPER)

    response = client.get(URL)
    second_page = client.get(URL, {"page": 2})

    assert response.data["count"] == 25
    codes = [row["codigo"] for row in response.data["results"]]
    assert len(codes) == 20
    assert codes == [f"MAT-{pk:05d}" for pk in expected_codes[:20]]
    assert len(second_page.data["results"]) == 5
    assert second_page.data["results"][0]["codigo"] == f"MAT-{expected_codes[20]:05d}"


def test_saldo_e_o_do_material_e_igual_a_soma_das_movimentacoes(
    client_as, make_material, storekeeper
):  # RN01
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
        quantity=Decimal("-2"),
        unit_value=Decimal("5"),
        user=storekeeper,
        adjustment_reason=AdjustmentReason.COUNT_DIFFERENCE,
        justification="Correção da contagem",
    )
    material.refresh_from_db()
    movements_total = sum(
        StockMovement.objects.filter(material=material).values_list("quantity", flat=True),
        Decimal("0"),
    )

    client = client_as(Profile.STOREKEEPER)
    response = client.get(URL)

    assert response.data["results"][0]["saldo_atual"] == str(material.saldo_atual)
    assert Decimal(response.data["results"][0]["saldo_atual"]) == movements_total


def test_consulta_e_somente_leitura_nao_altera_saldo(client_as, make_material):  # RN01
    material = make_material()
    client = client_as(Profile.STOREKEEPER)

    assert client.post(URL, {"id": material.pk}, format="json").status_code == 405
    assert client.put(URL, {}, format="json").status_code == 405
    assert client.patch(URL, {}, format="json").status_code == 405
    assert client.delete(URL).status_code == 405

    material.refresh_from_db()
    assert material.saldo_atual == Decimal("0")


def test_busca_por_descricao_sem_diferenciar_maiusculas(client_as, make_material):
    make_material(descricao="Detergente Neutro")
    make_material(descricao="Papel Sulfite A4")
    client = client_as(Profile.STOREKEEPER)

    assert client.get(URL, {"search": "detergente"}).data["count"] == 1
    assert client.get(URL, {"search": "NEUTRO"}).data["count"] == 1
    assert client.get(URL, {"search": "papel"}).data["results"][0]["descricao"] == "Papel Sulfite A4"
    assert client.get(URL, {"search": "zzzz"}).data["count"] == 0


def test_busca_por_codigo_com_prefixo_sem_prefixo_e_minusculo(client_as, make_material):
    material = make_material(descricao="Amoxicilina")
    other = make_material(descricao="Outro material", categoria=material.categoria)
    digits = material.codigo.split("-", 1)[1]
    client = client_as(Profile.STOREKEEPER)

    for term in (material.codigo, material.codigo.lower(), digits):
        response = client.get(URL, {"search": term})
        assert response.data["count"] == 1
        assert response.data["results"][0]["id"] == material.pk

    assert other.codigo != material.codigo


def test_filtra_por_categoria_e_combina_com_busca(client_as, make_material):
    limpeza = Category.objects.create(name="Higiene")
    papelaria = Category.objects.create(name="Papelaria")
    make_material(descricao="Detergente Neutro", categoria=limpeza)
    make_material(descricao="Papel Sulfite A4", categoria=papelaria)
    client = client_as(Profile.STOREKEEPER)

    response = client.get(URL, {"categoria": limpeza.pk})
    assert response.data["count"] == 1
    assert response.data["results"][0]["descricao"] == "Detergente Neutro"

    combined = client.get(URL, {"categoria": papelaria.pk, "search": "papel"})
    assert combined.data["count"] == 1
    assert combined.data["results"][0]["categoria_nome"] == "Papelaria"

    mismatch = client.get(URL, {"categoria": limpeza.pk, "search": "papel"})
    assert mismatch.data["count"] == 0


def test_categoria_invalida_retorna_400_com_formato_unico(client_as):
    client = client_as(Profile.STOREKEEPER)

    response = client.get(URL, {"categoria": "abc"})

    assert response.status_code == 400
    assert response.data["fields"]["categoria"] == ["Informe uma categoria válida."]


def test_material_inativo_nao_aparece(client_as, make_material):
    make_material(descricao="Ativo")
    make_material(descricao="Inativo", is_active=False)
    client = client_as(Profile.STOREKEEPER)

    response = client.get(URL)

    assert response.data["count"] == 1
    assert response.data["results"][0]["descricao"] == "Ativo"


@pytest.mark.parametrize("profile", [Profile.ADMIN, Profile.STOREKEEPER])
def test_admin_e_almoxarife_acessam(client_as, profile, make_material):  # RNF07
    make_material()
    client = client_as(profile)

    assert client.get(URL).status_code == 200


def test_sem_login_retorna_401(make_material):  # RNF07
    from rest_framework.test import APIClient

    assert APIClient().get(URL).status_code == 401


def test_consulta_nao_faz_uma_query_por_material(client_as, make_material):
    category = Category.objects.create(name="Diversos")
    for index in range(30):
        make_material(descricao=f"Material {index:02d}", categoria=category)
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
            estoque_minimo=Decimal("0"),
            localizacao="Corredor A",
            saldo_atual=Decimal("5"),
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
    list_response = client.get(URL)
    list_elapsed = time.perf_counter() - started

    started = time.perf_counter()
    search_response = client.get(URL, {"search": "Material de teste 04999"})
    search_elapsed = time.perf_counter() - started

    assert list_response.status_code == 200
    assert list_response.data["count"] == 5_000
    assert list_elapsed < 2.0
    assert search_response.status_code == 200
    assert search_response.data["count"] == 1
    assert search_elapsed < 2.0
