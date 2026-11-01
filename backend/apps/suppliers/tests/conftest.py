import uuid
import pytest
from rest_framework.test import APIClient
from apps.suppliers.permissions import PERFIS_PERMITIDOS


def _criar_usuario(django_user_model, profile):
    # uuid no e-mail evita conflito se o mesmo perfil for criado duas vezes no mesmo teste
    return django_user_model.objects.create_user(
        email=f"{uuid.uuid4().hex[:8]}@teste.com",
        password="123456",
        name="Usuário de teste",
        profile=profile,
    )


def _client_de(user):
    client = APIClient()
    client.force_authenticate(user=user)  # ignora o JWT: testa a API, não o login
    return client


@pytest.fixture
def user(django_user_model):
    """Usuário padrão dos testes: um perfil permitido (o último da lista, o Almoxarife)."""
    return _criar_usuario(django_user_model, PERFIS_PERMITIDOS[-1])


@pytest.fixture
def client_logado(user):
    """Client autenticado com o usuário padrão."""
    return _client_de(user)


@pytest.fixture
def client_anonimo():
    """Client sem login."""
    return APIClient()


@pytest.fixture
def client_por_perfil(django_user_model):
    """Fábrica: client_por_perfil(perfil) devolve um client logado com esse perfil."""

    def _fabrica(profile):
        return _client_de(_criar_usuario(django_user_model, profile))

    return _fabrica