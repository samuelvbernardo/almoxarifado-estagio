import pytest
from django.contrib.admin.models import ADDITION, CHANGE, LogEntry
from django.test import Client
from rest_framework.test import APIClient

from apps.logs.enums import AccessResult
from apps.logs.models import AccessLog
from apps.users.enums import Profile
from apps.users.models import User

URL = "/api/v1/categories/"


def test_acoes_pela_api_ficam_registradas(client_as):  # RN15
    client = client_as(Profile.STOREKEEPER)

    category_id = client.post(URL, {"name": "Limpeza"}, format="json").data["id"]
    client.patch(f"{URL}{category_id}/", {"name": "Limpeza pesada"}, format="json")
    client.delete(f"{URL}{category_id}/")

    entries = LogEntry.objects.filter(object_id=str(category_id), user=client.user).order_by("id")
    assert [entry.action_flag for entry in entries] == [ADDITION, CHANGE, CHANGE]
    assert [entry.get_change_message() for entry in entries] == ["Adicionado.", "Alterado Nome.", "Inativado."]


@pytest.mark.django_db
def test_cada_tentativa_de_login_fica_registrada():  # RN16
    user = User.objects.create_user(email="almox@teste.local", password="senha-certa-123", name="Almox", profile=Profile.STOREKEEPER)
    api = APIClient()

    def login(password):
        return api.post("/api/v1/auth/login/", {"email": "almox@teste.local", "password": password}, format="json")

    login("senha-certa-123")
    for _ in range(5):
        login("senha-errada")
    login("senha-certa-123")  # já bloqueado

    results = list(AccessLog.objects.order_by("id").values_list("result", flat=True))
    assert results == [AccessResult.SUCCESS] + [AccessResult.FAILURE] * 5 + [AccessResult.LOCKED]
    assert AccessLog.objects.get(result=AccessResult.SUCCESS).user == user


@pytest.mark.django_db
def test_registros_nao_se_editam_nem_se_apagam_no_admin():  # RN15, RN16
    client = Client()
    client.force_login(User.objects.create_user(email="admin@teste.local", password="x", name="Admin", profile=Profile.ADMIN))
    access = AccessLog.objects.create(email="x@teste.local", result=AccessResult.FAILURE)

    assert client.get("/admin/logs/accesslog/").status_code == 200
    assert client.post(f"/admin/logs/accesslog/{access.id}/change/", {"email": "outro@teste.local"}).status_code == 403
    assert client.post(f"/admin/logs/accesslog/{access.id}/delete/").status_code == 403
    assert client.get("/admin/logs/actionlog/").status_code == 200
