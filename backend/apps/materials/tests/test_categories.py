from apps.materials.models import Category
from apps.users.models import Profile

URL = "/api/v1/categories/"


def test_almoxarife_cadastra_e_fica_registrado_quem_criou(client_as):
    client = client_as(Profile.STOREKEEPER)

    response = client.post(URL, {"name": "Limpeza"}, format="json")

    assert response.status_code == 201
    assert Category.objects.get().created_by == client.user


def test_solicitante_lista_mas_nao_cadastra(client_as):  # RNF07
    client = client_as(Profile.REQUESTER)

    assert client.get(URL).status_code == 200
    assert client.post(URL, {"name": "Limpeza"}, format="json").status_code == 403


def test_excluir_inativa_e_reativar_volta(client_as):  # RN05
    client = client_as(Profile.STOREKEEPER)
    category = Category.objects.create(name="Limpeza")

    assert client.delete(f"{URL}{category.id}/").status_code == 204
    category.refresh_from_db()
    assert category.is_active is False
    assert client.get(URL, {"is_active": "true"}).data["count"] == 0

    assert client.post(f"{URL}{category.id}/reactivate/").data["is_active"] is True


def test_nome_repetido_volta_erro_no_campo(client_as):
    client = client_as(Profile.STOREKEEPER)
    Category.objects.create(name="Limpeza")

    response = client.post(URL, {"name": "Limpeza"}, format="json")

    assert response.status_code == 400
    assert response.data["fields"]["name"] == ["Categoria com este Nome já existe."]
