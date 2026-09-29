import pytest
from django.test import Client
from rest_framework.test import APIClient

from apps.users.enums import Profile
from apps.users.models import User

PASSWORD = "senha-de-teste-123"


def make_user(profile):
    return User.objects.create_user(email=f"{profile.lower()}@teste.local", password=PASSWORD, name=profile.label, profile=profile)


@pytest.mark.django_db
def test_so_o_administrador_entra_no_admin():
    client = Client()

    client.force_login(make_user(Profile.STOREKEEPER))
    assert client.get("/admin/").status_code == 302  # volta para o login do admin

    client.force_login(make_user(Profile.ADMIN))
    assert client.get("/admin/").status_code == 200


@pytest.mark.django_db
def test_bloqueio_de_login_vale_para_o_admin_e_para_a_api():  # RNF10
    make_user(Profile.ADMIN)
    admin_client = Client()
    for _ in range(5):
        admin_client.post("/admin/login/", {"username": "admin@teste.local", "password": "senha-errada"})

    response = APIClient().post("/api/v1/auth/login/", {"email": "admin@teste.local", "password": PASSWORD}, format="json")

    assert response.status_code == 429


@pytest.mark.django_db
def test_admin_cadastra_usuario_com_senha_e_registra_quem_criou():
    admin = make_user(Profile.ADMIN)
    client = Client()
    client.force_login(admin)

    client.post(
        "/admin/users/user/add/",
        {"email": "novo@teste.local", "name": "Novo", "profile": "STOREKEEPER", "password1": "senha-forte-789", "password2": "senha-forte-789"},
    )

    user = User.objects.get(email="novo@teste.local")
    assert user.check_password("senha-forte-789")
    assert user.created_by == admin
