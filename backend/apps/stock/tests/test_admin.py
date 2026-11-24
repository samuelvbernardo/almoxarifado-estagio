from decimal import Decimal

from apps.materials.tests.fixtures_materiais import *
from apps.stock.enums import AdjustmentReason, MovementType
from apps.stock.services import register_movement
import pytest
from django.test import Client

from apps.stock.models import StockMovement
from apps.users.enums import Profile
from apps.users.models import User

URL = "/admin/stock/stockmovement/"


@pytest.fixture
def admin_client(db):
    client = Client()
    client.force_login(
        User.objects.create_user(
            email="admin@teste.local",
            password="x",
            name="Admin",
            profile=Profile.ADMIN,
        )
    )
    return client


def test_admin_permite_consultar_movimentacoes(admin_client):
    response = admin_client.get(URL)

    assert response.status_code == 200


def test_admin_nao_permite_adicionar_movimentacao(admin_client):
    response = admin_client.get(f"{URL}add/")

    assert response.status_code == 403


def test_admin_nao_permite_editar_movimentacao(
    admin_client, make_material, storekeeper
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

    response = admin_client.get(f"{URL}{movement.pk}/change/")

    assert response.status_code == 200
    assert "quantity" in response.context["adminform"].readonly_fields


def test_admin_nao_permite_excluir_movimentacao(admin_client):
    response = admin_client.get(f"{URL}1/delete/")

    assert response.status_code == 403