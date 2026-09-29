from rest_framework import viewsets
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.materials.api.v1.serializers import CategorySerializer
from apps.materials.models import Category
from apps.users.enums import Profile
from apps.users.models import User


class ReadOnlyCategoryViewSet(viewsets.ReadOnlyModelViewSet):
    """Endpoint só de leitura, como o de movimentações (RN03)."""

    queryset = Category.objects.all()
    serializer_class = CategorySerializer


def test_options_traz_os_nomes_dos_campos_mesmo_em_endpoint_so_de_leitura(db):
    user = User.objects.create_user(email="almox@teste.local", password="x", name="Almox", profile=Profile.STOREKEEPER)
    request = APIRequestFactory().options("/")
    force_authenticate(request, user)

    response = ReadOnlyCategoryViewSet.as_view({"get": "list"})(request)

    assert "actions" not in response.data  # sem POST, o Django REST não descreve os campos
    assert response.data["labels"]["name"] == "Nome"
    assert response.data["labels"]["is_active"] == "Ativo"
