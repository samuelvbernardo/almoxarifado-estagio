
import pytest

from apps.suppliers.models import Suppliers

# ---------------------------------------------------------------------------
# Dados de apoio
# ---------------------------------------------------------------------------

URL = "/api/v1/Suppliers/"  # confira com o supervisor se a rota fica em minúsculo

CNPJ_VALIDO = "11444777000161"
CNPJ_INVALIDO = "11444777000162"  # dígito verificador errado (o último dígito foi trocado)
CNPJ_ALFANUMERICO = "12ABC34501DE35"  # novo formato da Receita: letras e números


def payload(**extra):
    """Corpo válido para criar um fornecedor. Passe campos em `extra` para sobrescrever."""
    dados = {
        "razao_social": "Papelaria Silva Ltda",
        "cnpj": CNPJ_VALIDO,
        "telefone": "83999999999",
        "email": "contato@silva.com",
    }
    dados.update(extra)
    return dados


def itens(resposta):
    """Devolve a lista de itens, com ou sem paginação (results) na resposta."""
    dados = resposta.data
    return dados["results"] if isinstance(dados, dict) and "results" in dados else dados


# ---------------------------------------------------------------------------
# Cadastro: critérios 1 a 4 (RN06)
# ---------------------------------------------------------------------------

@pytest.mark.django_db
class TestCadastro:
    
    def test_cria_fornecedor(self, client_logado, user):          # critério 1 e 6
        r = client_logado.post(URL, payload(), format="json")
        assert r.status_code == 201

        # Auditoria: quem criou e quem alterou por último ficam gravados (RN05)
        s = Suppliers.all_objects.get(cnpj=CNPJ_VALIDO)
        assert s.created_by == user and s.updated_by == user


    def test_aceita_cnpj_formatado(self, client_logado):
        # CNPJ com máscara é válido: a API limpa a pontuação e salva só os 14 caracteres
        r = client_logado.post(URL, payload(cnpj="11.444.777/0001-61"), format="json")
        assert r.status_code == 201
        assert Suppliers.all_objects.filter(cnpj=CNPJ_VALIDO).exists()


    def test_aceita_cnpj_alfanumerico(self, client_logado):
        # CNPJ novo da Receita (letras nas 12 primeiras posições) também é aceito
        r = client_logado.post(URL, payload(cnpj=CNPJ_ALFANUMERICO), format="json")
        assert r.status_code == 201


    def test_cnpj_digito_invalido(self, client_logado):           # critério 2
        r = client_logado.post(URL, payload(cnpj=CNPJ_INVALIDO), format="json")
        assert r.status_code == 400
        # O handler de erros do projeto embrulha os erros em {"message": ..., "fields": {...}}
        assert "cnpj" in r.data["fields"]


    def test_cnpj_repetido(self, client_logado):                  # critério 3
        client_logado.post(URL, payload(), format="json")
        r = client_logado.post(URL, payload(), format="json")     # mesmo CNPJ de novo
        assert r.status_code == 400


    def test_cnpj_repetido_mesmo_inativo(self, client_logado):    # critério 3
        # A recusa vale mesmo quando o fornecedor que já tem o CNPJ está inativo
        criado = client_logado.post(URL, payload(), format="json").data
        client_logado.post(f"{URL}{criado['id']}/inativar/")
        r = client_logado.post(URL, payload(), format="json")
        assert r.status_code == 400


    def test_cpf_nao_aceito(self, client_logado):                 # critério 4
        # CPF tem 11 dígitos: fornecedor é sempre pessoa jurídica
        r = client_logado.post(URL, payload(cnpj="52998224725"), format="json")
        assert r.status_code == 400


    def test_cpf_com_mascara_nao_aceito(self, client_logado):     # critério 4
        r = client_logado.post(URL, payload(cnpj="529.982.247-25"), format="json")
        assert r.status_code == 400


# ---------------------------------------------------------------------------
# Inativação e auditoria: critérios 5 e 6 (RN05)
# ---------------------------------------------------------------------------

@pytest.mark.django_db
class TestInativacao:
    def test_inativa_e_reativa(self, client_logado):              # critério 5
        id_ = client_logado.post(URL, payload(), format="json").data["id"]

        # Inativar: responde 200 com is_active falso
        r = client_logado.post(f"{URL}{id_}/inativar/")
        assert r.status_code == 200 and r.data["is_active"] is False

        # Some da lista padrão e aparece no filtro "inativos"
        assert all(i["id"] != id_ for i in itens(client_logado.get(URL)))
        assert any(i["id"] == id_ for i in itens(client_logado.get(URL, {"status": "inativos"})))

        # Reativar: volta para a lista padrão
        r = client_logado.post(f"{URL}{id_}/reativar/")
        assert r.status_code == 200 and r.data["is_active"] is True
        assert any(i["id"] == id_ for i in itens(client_logado.get(URL)))


    def test_inativar_nao_exclui_do_banco(self, client_logado):   # RN05
        id_ = client_logado.post(URL, payload(), format="json").data["id"]
        client_logado.post(f"{URL}{id_}/inativar/")

        # Duas provas: o manager padrão esconde o registro, mas ele continua gravado
        assert not Suppliers.objects.filter(pk=id_).exists()                       # escondido
        assert Suppliers.all_objects.filter(pk=id_, is_active=False).exists()      # mas gravado



    def test_delete_nao_existe(self, client_logado):              # RN05
        id_ = client_logado.post(URL, payload(), format="json").data["id"]

        # A API não tem DELETE: 405 (método não permitido) e o registro continua lá
        r = client_logado.delete(f"{URL}{id_}/")
        assert r.status_code == 405
        assert Suppliers.all_objects.filter(pk=id_).exists()



    def test_edicao_atualiza_updated_by(self, client_logado, user):   # critério 6
        id_ = client_logado.post(URL, payload(), format="json").data["id"]

        # Editar só o telefone (PATCH = alteração parcial)
        r = client_logado.patch(f"{URL}{id_}/", {"telefone": "83888888888"}, format="json")
        assert r.status_code == 200
        assert Suppliers.all_objects.get(pk=id_).updated_by == user



# ---------------------------------------------------------------------------
# Acesso: critério 7
# ---------------------------------------------------------------------------

@pytest.mark.django_db
class TestAcesso:
    def test_sem_login_401(self, client_anonimo):                 # critério 7
        # Sem autenticação, a API responde 401 (a regra por perfil está em test_user.py)
        assert client_anonimo.get(URL).status_code == 401
        assert client_anonimo.post(URL, payload(), format="json").status_code == 401