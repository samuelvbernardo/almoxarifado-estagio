from types import SimpleNamespace
import pytest
from apps.suppliers.models import Suppliers
from apps.suppliers.permissions import PERFIS_PERMITIDOS, PodeGerenciarFornecedores



URL = "/api/v1/Suppliers/"  # se a rota mudar para minúsculo, troque só aqui


def payload(**extra):
    """Corpo válido para criar um fornecedor; passe campos em `extra` para sobrescrever."""
    dados = {
        "razao_social": "Papelaria Silva Ltda",
        "cnpj": "11444777000161",
        "telefone": "83999999999",
        "email": "contato@silva.com",
    }
    dados.update(extra)
    return dados


# ---------------------------------------------------------------------------
# 1) Perfis permitidos acessam pela API
# ---------------------------------------------------------------------------

@pytest.mark.django_db
class TestPerfisPermitidos:
    def test_perfil_almoxarife_foi_encontrado(self):
        # PERFIS_PERMITIDOS = Administrador + o perfil cujo rótulo contém "almox".
        # Se vier só 1, o enum não tem o Almoxarife e a regra está incompleta.
        assert len(PERFIS_PERMITIDOS) >= 2, "não encontrei o perfil Almoxarife"

    @pytest.mark.parametrize("perfil", PERFIS_PERMITIDOS)
    def test_perfil_permitido_acessa(self, client_por_perfil, perfil):
        # Roda uma vez para cada perfil permitido (Administrador e Almoxarife).
        client = client_por_perfil(perfil)

        assert client.get(URL).status_code == 200
        assert client.post(URL, payload(), format="json").status_code == 201


# ---------------------------------------------------------------------------
# 2) Sem login: 401 em todas as rotas
# ---------------------------------------------------------------------------

@pytest.mark.django_db
class TestSemLogin:
    def test_anonimo_recebe_401_em_todas_as_rotas(self, client_anonimo, client_logado):
        # Cria um fornecedor com um usuário logado só para ter um id real nas rotas de detalhe.
        id_ = client_logado.post(URL, payload(), format="json").data["id"]

        assert client_anonimo.get(URL).status_code == 401
        assert client_anonimo.post(URL, payload(), format="json").status_code == 401
        assert client_anonimo.get(f"{URL}{id_}/").status_code == 401
        assert client_anonimo.post(f"{URL}{id_}/inativar/").status_code == 401
        assert client_anonimo.post(f"{URL}{id_}/reativar/").status_code == 401

        # Nada foi alterado pelas tentativas sem login.
        assert Suppliers.objects.filter(pk=id_, is_active=True).exists()


# ---------------------------------------------------------------------------
# 3) Regra da permission, testada sem banco
# ---------------------------------------------------------------------------

class TestRegraDaPermissao:
    """
    Chama a permission direto com um usuário "de mentira" (SimpleNamespace).
    Assim dá para testar um perfil que não existe no enum e garantir que a regra
    continua negando acesso se alguém criar um perfil novo no futuro.
    """

    @staticmethod
    def _requisicao(**dados_do_usuario):
        return SimpleNamespace(user=SimpleNamespace(**dados_do_usuario))

    @pytest.mark.parametrize("perfil", PERFIS_PERMITIDOS)
    def test_perfil_da_lista_e_aceito(self, perfil):
        req = self._requisicao(is_authenticated=True, profile=perfil)
        assert PodeGerenciarFornecedores().has_permission(req, None) is True

    def test_perfil_fora_da_lista_e_negado(self):
        # "visitante" não existe no enum: representa qualquer perfil futuro não autorizado.
        req = self._requisicao(is_authenticated=True, profile="visitante")
        assert PodeGerenciarFornecedores().has_permission(req, None) is False

    def test_anonimo_e_negado(self):
        req = self._requisicao(is_authenticated=False, profile=None)
        assert PodeGerenciarFornecedores().has_permission(req, None) is False