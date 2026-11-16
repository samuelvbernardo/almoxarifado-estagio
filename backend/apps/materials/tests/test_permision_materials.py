"""Permissões por perfil em /materials/ (RNF07).

Almoxarife e Administrador acessam; qualquer outro perfil recebe 403; sem login, 401.
"""
import pytest
from apps.users.enums import Profile
from apps.materials.tests.fixtures_materiais import *  # noqa: F401,F403

pytestmark = pytest.mark.django_db

PERMITIDOS = [Profile.ADMIN, Profile.STOREKEEPER]
NEGADOS = [perfil for perfil in Profile if perfil not in PERMITIDOS]  # vazio se só existirem os dois
ACOES = ["listar", "criar", "detalhar", "editar", "inativar", "reativar"]


def _chamar(client, acao, material, payload):
    """Executa a ação na API e devolve a resposta."""
    detalhe = url_detalhe(material)
    chamadas = {
        "listar": lambda: client.get(URL_BASE),
        "criar": lambda: client.post(URL_BASE, payload(), format="json"),
        "detalhar": lambda: client.get(detalhe),
        "editar": lambda: client.patch(detalhe, {"localizacao": "Prateleira B"}, format="json"),
        "inativar": lambda: client.delete(detalhe),
        "reativar": lambda: client.post(url_reativar(material)),
    }
    return chamadas[acao]()


@pytest.mark.parametrize("acao", ACOES)
def test_sem_login_retorna_401(api_client, material, payload, acao):
    resposta = _chamar(api_client, acao, material, payload)
    assert resposta.status_code == 401


@pytest.mark.parametrize("acao", ACOES)
@pytest.mark.parametrize("perfil", PERMITIDOS, ids=lambda p: p.name)
def test_perfis_permitidos_acessam(api_client, make_user, material, payload, perfil, acao):
    api_client.force_authenticate(user=make_user(perfil))
    resposta = _chamar(api_client, acao, material, payload)
    # Não valida o sucesso em si (isso é das regras): só que a permissão deixou passar.
    # "reativar" num material ativo responde 404 (esperado); nas outras ações, 404 seria rota errada.
    proibidos = (401, 403) if acao == "reativar" else (401, 403, 404)
    assert resposta.status_code not in proibidos


@pytest.mark.parametrize("acao", ACOES)
@pytest.mark.parametrize("perfil", NEGADOS, ids=lambda p: p.name)
def test_outros_perfis_recebem_403(api_client, make_user, material, payload, perfil, acao):
    api_client.force_authenticate(user=make_user(perfil))
    resposta = _chamar(api_client, acao, material, payload)
    assert resposta.status_code == 403