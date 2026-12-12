from decimal import Decimal

import pytest

from apps.materials.tests.fixtures_materiais import *  # noqa: F401,F403
from apps.stock.enums import AdjustmentReason, MovementType
from apps.stock.services import register_movement

pytestmark = pytest.mark.django_db

LIST_URL = "/api/v1/stock-movements/"


@pytest.mark.parametrize("profile_fixture", ["admin", "storekeeper"])
def test_api_consulta_movimentacoes_sem_permitir_escrita(
    api_client, request, profile_fixture, make_material
):
    user = request.getfixturevalue(profile_fixture)
    material = make_material()
    movement = register_movement(
        material_id=material.pk,
        movement_type=MovementType.AJUSTE,
        quantity=Decimal("5"),
        unit_value=Decimal("3"),
        user=user,
        adjustment_reason=AdjustmentReason.INITIAL_BALANCE,
        justification="Registro do saldo inicial",
    )
    api_client.force_authenticate(user=user)

    list_response = api_client.get(LIST_URL)
    detail_url = f"{LIST_URL}{movement.pk}/"
    detail_response = api_client.get(detail_url)

    assert list_response.status_code == 200
    assert list_response.data["results"][0]["id"] == movement.pk
    assert detail_response.status_code == 200
    assert detail_response.data["created_by"] == user.pk
    assert detail_response.data["created_at"] is not None

    assert api_client.post(LIST_URL, {}, format="json").status_code == 405
    assert api_client.put(detail_url, {}, format="json").status_code == 405
    assert api_client.patch(detail_url, {}, format="json").status_code == 405
    assert api_client.delete(detail_url).status_code == 405
