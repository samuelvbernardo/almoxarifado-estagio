import pytest
from django.contrib.admin.models import LogEntry, ADDITION, CHANGE

from django.db import IntegrityError

from rest_framework.test import APIClient

from apps.sectors.models import Sector
from apps.users.enums import Profile

URL = "/api/v1/sectors/"

def test_almoxarife_cadastra_e_fica_registrado_quem_criou(client_as):
    client = client_as(Profile.STOREKEEPER)

    response = client.post(URL, {"name": "Financeiro"}, format="json")

    assert response.status_code == 201
    assert Sector.objects.get().created_by == client.user
    
    

def test_sem_login_nao_acessa():  # RNF07
    assert APIClient().get(URL).status_code == 401


def test_editar_setor_e_registrar_quem_alterou(client_as):
    client = client_as(Profile.STOREKEEPER)
    sector = Sector.objects.create(name="Financeiro")

    response = client.patch(
        f"{URL}{sector.id}/",
        {"name": "Contabilidade"},
        format="json",
    )

    assert response.status_code == 200
    sector.refresh_from_db()
    assert sector.name == "Contabilidade"
    assert sector.updated_by == client.user


def test_inativar_e_reativar_setor(client_as):  # RN05
    client = client_as(Profile.STOREKEEPER)
    sector = Sector.objects.create(name="Financeiro")

    assert client.delete(f"{URL}{sector.id}/").status_code == 204

    sector.refresh_from_db()
    assert sector.is_active is False
    assert client.get(URL).data["count"] == 0
    assert client.get(URL, {"is_active": "false"}).data["count"] == 1

    response = client.post(f"{URL}{sector.id}/reactivate/")
    assert response.data["is_active"] is True


def test_nome_de_setor_inativo_conta_como_repetido(client_as):
    client = client_as(Profile.STOREKEEPER)
    Sector.objects.create(name="Financeiro", is_active=False)

    response = client.post(URL, {"name": "Financeiro"}, format="json")

    assert response.status_code == 400
    assert response.data["fields"]["name"] == ["Setor com este Nome já existe."]


def test_nome_com_outras_maiusculas_conta_como_repetido(client_as):
    client = client_as(Profile.STOREKEEPER)
    Sector.objects.create(name="Financeiro")

    response = client.post(URL, {"name": "FINANCEIRO"}, format="json")

    assert response.status_code == 400
    assert response.data["fields"]["name"] == ["Setor com este Nome já existe."]

def test_banco_recusa_nome_com_outras_maiusculas(db):
    Sector.objects.create(name="Financeiro")

    with pytest.raises(IntegrityError):
        Sector.objects.create(name="financeiro")

def test_admin_cadastra_setor(client_as):
    client = client_as(Profile.ADMIN)

    response = client.post(URL, {"name": "Recursos Humanos"}, format="json")

    assert response.status_code == 201
    assert Sector.objects.get().created_by == client.user
    
    
def test_admin_inativa_e_reativa_setor(client_as):
    client = client_as(Profile.ADMIN)
    sector = Sector.objects.create(name="Recursos Humanos")

    response = client.delete(f"{URL}{sector.id}/")
    assert response.status_code == 204

    sector.refresh_from_db()
    assert sector.is_active is False

    response = client.post(f"{URL}{sector.id}/reactivate/")
    assert response.status_code == 200
    assert response.data["is_active"] is True
    
    
def test_admin_lista_setores(client_as):
    client = client_as(Profile.ADMIN)
    Sector.objects.create(name="Financeiro")

    response = client.get(URL)

    assert response.status_code == 200
    assert response.data["count"] == 1
    
def test_admin_edita_setor_e_registra_quem_alterou(client_as):
    client = client_as(Profile.ADMIN)
    sector = Sector.objects.create(name="Recursos Humanos")

    response = client.patch(
        f"{URL}{sector.id}/",
        {"name": "Departamento Pessoal"},
        format="json",
    )

    assert response.status_code == 200

    sector.refresh_from_db()
    assert sector.name == "Departamento Pessoal"
    assert sector.updated_by == client.user
 

def test_cadastro_pela_api_registra_auditoria(client_as):
    client = client_as(Profile.STOREKEEPER)

    response = client.post(URL, {"name": "Financeiro"}, format="json")

    sector = Sector.objects.get()
    log = LogEntry.objects.get(object_id=str(sector.id))

    assert response.status_code == 201
    assert log.user == client.user
    assert log.action_flag == ADDITION


def test_edicao_pela_api_registra_auditoria(client_as):
    client = client_as(Profile.STOREKEEPER)
    sector = Sector.objects.create(name="Financeiro")

    response = client.patch(
        f"{URL}{sector.id}/",
        {"name": "Contabilidade"},
        format="json",
    )

    log = LogEntry.objects.filter(
        object_id=str(sector.id),
        action_flag=CHANGE,
    ).latest("action_time")

    assert response.status_code == 200
    assert log.user == client.user


def test_inativacao_pela_api_registra_auditoria(client_as):
    client = client_as(Profile.STOREKEEPER)
    sector = Sector.objects.create(name="Financeiro")

    response = client.delete(f"{URL}{sector.id}/")

    log = LogEntry.objects.filter(
        object_id=str(sector.id),
        action_flag=CHANGE,
    ).latest("action_time")

    assert response.status_code == 204
    assert log.user == client.user
    assert log.change_message == "Inativado."


def test_reativacao_pela_api_registra_auditoria(client_as):
    client = client_as(Profile.STOREKEEPER)
    sector = Sector.objects.create(name="Financeiro", is_active=False)

    response = client.post(f"{URL}{sector.id}/reactivate/")

    log = LogEntry.objects.filter(
        object_id=str(sector.id),
        action_flag=CHANGE,
    ).latest("action_time")

    assert response.status_code == 200
    assert log.user == client.user
    assert log.change_message == "Reativado."    