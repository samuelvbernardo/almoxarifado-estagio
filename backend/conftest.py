import pytest
from rest_framework.test import APIClient

from apps.sectors.models import Sector
from apps.users.models import Profile, User


@pytest.fixture
def client_as(db):
    """Cliente da API já logado com o perfil pedido. Uso: client = client_as(Profile.STOREKEEPER); client.user."""

    def make(profile):
        sector = Sector.objects.create(name="Setor de teste") if profile in (Profile.MANAGER, Profile.REQUESTER) else None
        user = User.objects.create_user(
            email=f"{profile.lower()}@teste.local",
            password="senha-de-teste-123",
            name=profile.label,
            profile=profile,
            sector=sector,
        )
        client = APIClient()
        client.force_authenticate(user)
        client.user = user
        return client

    return make
