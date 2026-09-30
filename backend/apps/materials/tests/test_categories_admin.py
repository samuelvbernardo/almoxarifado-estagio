import pytest
from django.contrib.admin.models import LogEntry
from django.test import Client

from apps.materials.models import Category
from apps.users.enums import Profile
from apps.users.models import User

URL = "/admin/materials/category/"


@pytest.fixture
def admin_client(db):
    client = Client()
    client.force_login(User.objects.create_user(email="admin@teste.local", password="x", name="Admin", profile=Profile.ADMIN))
    return client


def test_inativa_pela_acao_mostra_inativos_e_registra_a_acao(admin_client):  # RN05
    category = Category.objects.create(name="Limpeza")

    admin_client.post(URL, {"action": "inactivate", "_selected_action": [category.id]})

    category.refresh_from_db()
    assert category.is_active is False
    assert "Limpeza" in admin_client.get(URL).content.decode()  # o admin mostra os inativos
    assert LogEntry.objects.get(object_id=str(category.id)).change_message == "Inativado."


def test_admin_nao_exclui_de_verdade(admin_client):  # RN05
    category = Category.objects.create(name="Limpeza")

    assert admin_client.get(f"{URL}{category.id}/delete/").status_code == 403


def test_nome_de_categoria_inativa_conta_como_repetido_no_admin(admin_client):
    Category.objects.create(name="Limpeza", is_active=False)

    response = admin_client.post(f"{URL}add/", {"name": "Limpeza"})

    assert response.status_code == 200  # volta ao formulário com erro, não quebra com 500
    assert "Categoria com este Nome já existe." in response.content.decode()
    assert Category.all_objects.count() == 1


def test_nome_com_outras_maiusculas_conta_como_repetido_no_admin(admin_client):
    Category.objects.create(name="Limpeza")

    response = admin_client.post(f"{URL}add/", {"name": "limpeza"})

    assert response.status_code == 200
    assert "Categoria com este Nome já existe." in response.content.decode()
    assert Category.all_objects.count() == 1
