import pytest
from django.contrib.auth.password_validation import validate_password
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.users.enums import Profile
from apps.users.models import User

PASSWORD = "Senha-de-teste-123"


@pytest.fixture
def user(db):
    return User.objects.create_user(email="almox@teste.local", password=PASSWORD, name="Almoxarife", profile=Profile.STOREKEEPER)


def login(client, password=PASSWORD):
    return client.post("/api/v1/auth/login/", {"email": "ALMOX@teste.local", "password": password}, format="json")


def test_login_grava_os_tokens_em_cookie_httponly(user):  # RF01
    client = APIClient()

    response = login(client)

    assert response.status_code == 200
    assert response.cookies["access"]["httponly"]
    assert response.cookies["refresh"]["httponly"]
    assert client.get("/api/v1/auth/me/").data["email"] == "almox@teste.local"


def test_bloqueia_login_depois_de_5_senhas_erradas(user):  # RNF10
    client = APIClient()
    for _ in range(5):
        assert login(client, "senha-errada").status_code == 400

    response = login(client)  # agora com a senha certa

    assert response.status_code == 429
    assert "Tente de novo às" in response.data["message"]


def test_com_cookie_exige_csrf_e_troca_a_senha(user):
    client = APIClient(enforce_csrf_checks=True)
    login(client)
    data = {"current_password": PASSWORD, "new_password": "Nova-Senha-456"}

    assert client.post("/api/v1/auth/password/", data, format="json").status_code == 403

    client.credentials(HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
    assert client.post("/api/v1/auth/password/", data, format="json").status_code == 204
    user.refresh_from_db()
    assert user.check_password("Nova-Senha-456")


def test_logout_invalida_o_refresh(user):
    client = APIClient()
    login(client)
    refresh = client.cookies["refresh"].value

    assert client.post("/api/v1/auth/logout/").status_code == 204

    client.cookies["refresh"] = refresh
    assert client.post("/api/v1/auth/refresh/").status_code == 403


def test_refresh_de_usuario_inativado_pede_novo_login(user):
    client = APIClient()
    login(client)
    user.is_active = False
    user.save(update_fields=["is_active"])

    assert client.post("/api/v1/auth/refresh/").status_code == 403


def test_trocar_a_senha_derruba_as_outras_sessoes(user):
    this_device, other_device = APIClient(), APIClient()
    login(this_device)
    login(other_device)
    data = {"current_password": PASSWORD, "new_password": "Nova-Senha-456"}

    assert this_device.post("/api/v1/auth/password/", data, format="json").status_code == 204

    assert other_device.post("/api/v1/auth/refresh/").status_code == 403
    assert this_device.post("/api/v1/auth/refresh/").status_code == 204  # quem trocou continua logado


@pytest.mark.parametrize("weak", ["Cur-t0", "sem-maiuscula-1", "SEM-MINUSCULA-1", "Sem-Numero", "SemEspecial1"])
def test_senha_nova_precisa_ter_8_caracteres_maiuscula_minuscula_numero_e_especial(user, weak):  # RNF14
    client = APIClient()
    login(client)

    response = client.post("/api/v1/auth/password/", {"current_password": PASSWORD, "new_password": weak}, format="json")

    assert response.status_code == 400
    assert "new_password" in response.data["fields"]


def test_logout_exige_csrf(user):
    """Sem isso, qualquer site conseguiria derrubar a sessão de quem o visitasse."""
    client = APIClient(enforce_csrf_checks=True)
    login(client)

    assert client.post("/api/v1/auth/logout/").status_code == 403

    client.credentials(HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
    assert client.post("/api/v1/auth/logout/").status_code == 204


def test_usuarios_do_loaddata_dev_seguem_a_regra_de_senha(db):  # RNF14
    """O loaddata grava o hash direto e não passa pelos validadores; sem este teste, a senha de exemplo podia furar a regra."""
    call_command("loaddata", "dev", verbosity=0)
    dev_password = "Senha-dev-123"  # a mesma do README, do Postman e de frontend/e2e/users.ts

    validate_password(dev_password)
    assert all(user.check_password(dev_password) for user in User.objects.filter(email__endswith="@dev.local"))
    assert User.objects.filter(email__endswith="@dev.local").count() == 2
