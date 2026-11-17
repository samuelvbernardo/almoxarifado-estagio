"""Fixtures dos testes de materiais (importadas pelos arquivos de teste)."""
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from apps.materials.enums import UnitOfMeasure
from apps.materials.models import Category, Materials
from apps.users.enums import Profile

SENHA = "senha-forte-123"


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def make_user(django_user_model):
    """Cria um usuário com o perfil informado (use uma vez por perfil em cada teste)."""

    def _make(perfil):
        return django_user_model.objects.create_user(
            **{django_user_model.USERNAME_FIELD: f"{perfil.name.lower()}@teste.com"},
            password=SENHA,
            profile=perfil,  # AJUSTE: nome do campo de perfil no seu model de usuário
        )

    return _make


@pytest.fixture
def storekeeper(make_user):
    return make_user(Profile.STOREKEEPER)


@pytest.fixture
def admin(make_user):
    return make_user(Profile.ADMIN)


@pytest.fixture
def auth_client(api_client, storekeeper):
    """Cliente autenticado como Almoxarife (force_authenticate funciona com qualquer auth)."""
    api_client.force_authenticate(user=storekeeper)
    return api_client


URL_BASE = "/api/v1/materials/"  # mesmo padrão dos testes de categorias


def url_detalhe(material):
    return f"{URL_BASE}{material.pk}/"


def url_reativar(material):
    return f"{URL_BASE}{material.pk}/reactivate/"


@pytest.fixture
def url_lista():
    return URL_BASE


@pytest.fixture
def categoria(db):
    return Category.objects.create(name="Limpeza")


@pytest.fixture
def categoria_inativa(db):
    return Category.objects.create(name="Antiga", is_active=False)


@pytest.fixture
def make_material(categoria):
    """Cria um Materials direto pelo ORM (passa pelo save() -> full_clean())."""

    def _make(**kwargs):
        dados = {
            "descricao": "Detergente",
            "categoria": categoria,
            "unidade": UnitOfMeasure.unid,
            "estoque_minimo": Decimal("1"),
            "localizacao": "Prateleira A",
        }
        dados.update(kwargs)
        return Materials.objects.create(**dados)

    return _make


@pytest.fixture
def material(make_material):
    return make_material()


@pytest.fixture
def payload(categoria):
    """Corpo válido de POST /materials/; passe campos para sobrescrever."""

    def _payload(**extra):
        dados = {
            "descricao": "Detergente",
            "categoria": categoria.pk,
            "unidade": "UNID",
            "estoque_minimo": "10",
            "localizacao": "Prateleira A",
        }
        dados.update(extra)
        return dados

    return _payload