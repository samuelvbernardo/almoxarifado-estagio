import pytest
from django.contrib.admin.models import LogEntry
from django.test import Client

from apps.sectors.models import Sector
from apps.users.enums import Profile
from apps.users.models import User

URL = "/admin/sectors/sector/"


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


def test_inativa_pela_acao_mostra_inativos_e_registra_a_acao(admin_client):
    sector = Sector.objects.create(name="Financeiro")

    admin_client.post(
        URL,
        {"action": "inactivate", "_selected_action": [sector.id]},
    )

    sector.refresh_from_db()

    assert sector.is_active is False
    assert "Financeiro" in admin_client.get(URL).content.decode()
    assert (
        LogEntry.objects.get(object_id=str(sector.id)).change_message
        == "Inativado."
    )


def test_admin_nao_exclui_de_verdade(admin_client):
    sector = Sector.objects.create(name="Financeiro")

    response = admin_client.get(f"{URL}{sector.id}/delete/")

    assert response.status_code == 403


def test_nome_de_setor_inativo_conta_como_repetido_no_admin(admin_client):
    Sector.objects.create(name="Financeiro", is_active=False)

    response = admin_client.post(
        f"{URL}add/",
        {"name": "Financeiro"},
    )

    assert response.status_code == 200
    assert "Setor com este Nome já existe." in response.content.decode()
    assert Sector.all_objects.count() == 1


def test_nome_com_outras_maiusculas_conta_como_repetido_no_admin(admin_client):
    Sector.objects.create(name="Financeiro")

    response = admin_client.post(
        f"{URL}add/",
        {"name": "financeiro"},
    )

    assert response.status_code == 200
    assert "Setor com este Nome já existe." in response.content.decode()
    assert Sector.all_objects.count() == 1
    