import pytest
from rest_framework.test import APIClient

from apps.logs.models import ActionLog
from apps.users.enums import Profile
from apps.users.models import User


@pytest.mark.django_db
class TestUserPermissions:
    def test_unauthenticated_cannot_access_users(self):
        client = APIClient()
        response = client.get("/api/v1/users/")
        assert response.status_code in (401, 403)

    def test_storekeeper_receives_403_on_users_api(self, client_as):
        client = client_as(Profile.STOREKEEPER)
        response = client.get("/api/v1/users/")
        assert response.status_code == 403

    def test_admin_can_list_users(self, client_as):
        client = client_as(Profile.ADMIN)
        response = client.get("/api/v1/users/")
        assert response.status_code == 200


@pytest.mark.django_db
class TestUserRules:
    def test_create_user_and_hide_password_in_response(self, client_as):
        client = client_as(Profile.ADMIN)
        payload = {
            "name": "Novo Almoxarife",
            "email": "novo.almox@dev.local",
            "profile": Profile.STOREKEEPER,
            "password": "SenhaForte@2026",
        }
        response = client.post("/api/v1/users/", payload, format="json")
        assert response.status_code == 201
        assert "password" not in response.data
        assert response.data["status_display"] == "Ativo"

        created = User.objects.get(email="novo.almox@dev.local")
        assert created.check_password("SenhaForte@2026")
        assert created.created_by == client.user
        assert ActionLog.objects.exists()

    def test_weak_password_shows_what_is_missing(self, client_as):
        client = client_as(Profile.ADMIN)
        payload = {
            "name": "Usuario Senha Fraca",
            "email": "fraca@dev.local",
            "profile": Profile.STOREKEEPER,
            "password": "apenasminusculas",
        }
        response = client.post("/api/v1/users/", payload, format="json")
        assert response.status_code == 400
        errors = " ".join(response.data["fields"]["password"])
        assert "letra maiúscula" in errors
        assert "número" in errors
        assert "caractere especial" in errors

    def test_duplicate_email_rejected_even_when_inactive(self, client_as):
        client = client_as(Profile.ADMIN)
        inactive_user = User.objects.create_user(
            email="inativo@dev.local",
            name="Inativo",
            profile=Profile.STOREKEEPER,
            password="SenhaForte@2026",
            is_active=False,
        )
        payload = {
            "name": "Outro Nome",
            "email": inactive_user.email.upper(),
            "profile": Profile.ADMIN,
            "password": "SenhaForte@2026",
        }
        response = client.post("/api/v1/users/", payload, format="json")
        assert response.status_code == 400
        assert "email" in response.data["fields"]

    def test_inactivate_and_reactivate_user_revokes_access_immediately(self, client_as):
        admin_client = client_as(Profile.ADMIN)
        target = User.objects.create_user(
            email="alvo@dev.local",
            name="Alvo Inativacao",
            profile=Profile.STOREKEEPER,
            password="SenhaForte@2026",
        )

        # Faz login real para gerar cookies/tokens JWT ativos
        target_client = APIClient()
        login_res = target_client.post(
            "/api/v1/auth/login/",
            {"email": target.email, "password": "SenhaForte@2026"},
            format="json",
        )
        assert login_res.status_code == 200

        # Admin inativa o usuário
        del_response = admin_client.delete(f"/api/v1/users/{target.id}/")
        assert del_response.status_code == 204
        target.refresh_from_db()
        assert target.is_active is False
        assert User.all_objects.filter(id=target.id).exists()

        # Sessão e refresh token do usuário inativado são recusados imediatamente
        me_response = target_client.get("/api/v1/auth/me/")
        assert me_response.status_code in (401, 403)
        refresh_response = target_client.post("/api/v1/auth/refresh/")
        assert refresh_response.status_code in (401, 403)

        # Admin reativa o usuário
        reactivate_response = admin_client.post(f"/api/v1/users/{target.id}/reactivate/")
        assert reactivate_response.status_code == 200
        target.refresh_from_db()
        assert target.is_active is True