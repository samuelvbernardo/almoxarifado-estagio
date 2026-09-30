import pytest
from rest_framework.test import APIClient

from apps.users.models import User


@pytest.fixture
def client_as(db):
    """Cliente da API já logado com o perfil pedido. Uso: client = client_as(Profile.STOREKEEPER); client.user."""

    def make(profile):
        user = User.objects.create_user(
            email=f"{profile.lower()}@teste.local",
            password="Senha-de-teste-123",
            name=profile.label,
            profile=profile,
        )
        client = APIClient()
        client.force_authenticate(user)
        client.user = user
        return client

    return make
