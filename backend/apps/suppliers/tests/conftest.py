import pytest
from rest_framework.test import APIClient


@pytest.fixture
def user(django_user_model):
    return django_user_model.objects.create_user(
        email="almox@teste.com",
        password="123456",
    )


@pytest.fixture
def client_logado(user):
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.fixture
def client_anonimo():
    return APIClient()