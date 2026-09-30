import pytest
from django.db import IntegrityError
from rest_framework.test import APIClient

from apps.materials.models import Category
from apps.users.enums import Profile

URL = "/api/v1/categories/"


def test_almoxarife_cadastra_e_fica_registrado_quem_criou(client_as):
    client = client_as(Profile.STOREKEEPER)

    response = client.post(URL, {"name": "Limpeza"}, format="json")

    assert response.status_code == 201
    assert Category.objects.get().created_by == client.user


def test_sem_login_nao_acessa():  # RNF07
    assert APIClient().get(URL).status_code == 401


def test_excluir_inativa_e_reativar_volta(client_as):  # RN05
    client = client_as(Profile.STOREKEEPER)
    category = Category.objects.create(name="Limpeza")

    assert client.delete(f"{URL}{category.id}/").status_code == 204
    category.refresh_from_db()
    assert category.is_active is False
    assert client.get(URL).data["count"] == 0  # escondida automaticamente
    assert client.get(URL, {"is_active": "false"}).data["count"] == 1

    assert client.post(f"{URL}{category.id}/reactivate/").data["is_active"] is True


def test_nome_de_categoria_inativa_conta_como_repetido(client_as):
    client = client_as(Profile.STOREKEEPER)
    Category.objects.create(name="Limpeza", is_active=False)

    response = client.post(URL, {"name": "Limpeza"}, format="json")

    assert response.status_code == 400
    assert response.data["fields"]["name"] == ["Categoria com este Nome já existe."]


def test_nome_com_outras_maiusculas_conta_como_repetido(client_as):
    client = client_as(Profile.STOREKEEPER)
    Category.objects.create(name="Limpeza")

    response = client.post(URL, {"name": "LIMPEZA"}, format="json")

    assert response.status_code == 400
    assert response.data["fields"]["name"] == ["Categoria com este Nome já existe."]


def test_banco_recusa_nome_com_outras_maiusculas(db):  # a última barreira, se a validação falhar
    Category.objects.create(name="Limpeza")

    with pytest.raises(IntegrityError):
        Category.objects.create(name="limpeza")
