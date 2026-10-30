import pytest

from apps.suppliers.models import Suppliers

URL = "/api/v1/Suppliers/"  # confira com o supervisor se a rota fica em minúsculo

CNPJ_VALIDO = "11444777000161"
CNPJ_INVALIDO = "11444777000162"  # dígito verificador errado
CNPJ_ALFANUMERICO = "12ABC34501DE35"


def payload(**extra):
    dados = {
        "razao_social": "Papelaria Silva Ltda",
        "cnpj": CNPJ_VALIDO,
        "telefone": "83999999999",
        "email": "contato@silva.com",
    }
    dados.update(extra)
    return dados


def itens(resposta):
    dados = resposta.data
    return dados["results"] if isinstance(dados, dict) and "results" in dados else dados


@pytest.mark.django_db
class TestCadastro:
    def test_cria_fornecedor(self, client_logado, user):          # critério 1 e 6
        r = client_logado.post(URL, payload(), format="json")
        assert r.status_code == 201
        s = Suppliers.all_objects.get(cnpj=CNPJ_VALIDO)
        assert s.created_by == user and s.updated_by == user

    def test_aceita_cnpj_formatado(self, client_logado):
        r = client_logado.post(URL, payload(cnpj="11.444.777/0001-61"), format="json")
        assert r.status_code == 201
        assert Suppliers.all_objects.filter(cnpj=CNPJ_VALIDO).exists()

    def test_aceita_cnpj_alfanumerico(self, client_logado):
        r = client_logado.post(URL, payload(cnpj=CNPJ_ALFANUMERICO), format="json")
        assert r.status_code == 201

    def test_cnpj_digito_invalido(self, client_logado):           # critério 2
        r = client_logado.post(URL, payload(cnpj=CNPJ_INVALIDO), format="json")
        assert r.status_code == 400
        assert "cnpj" in r.data["fields"]

    def test_cnpj_repetido(self, client_logado):                  # critério 3
        client_logado.post(URL, payload(), format="json")
        r = client_logado.post(URL, payload(), format="json")
        assert r.status_code == 400

    def test_cnpj_repetido_mesmo_inativo(self, client_logado):    # critério 3
        criado = client_logado.post(URL, payload(), format="json").data
        client_logado.post(f"{URL}{criado['id']}/inativar/")
        r = client_logado.post(URL, payload(), format="json")
        assert r.status_code == 400

    def test_cpf_nao_aceito(self, client_logado):                 # critério 4
        r = client_logado.post(URL, payload(cnpj="52998224725"), format="json")
        assert r.status_code == 400

    def test_cpf_com_mascara_nao_aceito(self, client_logado):     # critério 4
        r = client_logado.post(URL, payload(cnpj="529.982.247-25"), format="json")
        assert r.status_code == 400


@pytest.mark.django_db
class TestInativacao:
    def test_inativa_e_reativa(self, client_logado):              # critério 5
        id_ = client_logado.post(URL, payload(), format="json").data["id"]

        r = client_logado.post(f"{URL}{id_}/inativar/")
        assert r.status_code == 200 and r.data["is_active"] is False

        # some da lista padrão e aparece no filtro "inativos"
        assert all(i["id"] != id_ for i in itens(client_logado.get(URL)))
        assert any(i["id"] == id_ for i in itens(client_logado.get(URL, {"status": "inativos"})))

        r = client_logado.post(f"{URL}{id_}/reativar/")
        assert r.status_code == 200 and r.data["is_active"] is True
        assert any(i["id"] == id_ for i in itens(client_logado.get(URL)))

    def test_inativar_nao_exclui_do_banco(self, client_logado):   # RN05
        id_ = client_logado.post(URL, payload(), format="json").data["id"]
        client_logado.post(f"{URL}{id_}/inativar/")

        assert not Suppliers.objects.filter(pk=id_).exists()                       # escondido
        assert Suppliers.all_objects.filter(pk=id_, is_active=False).exists()      # mas gravado

    def test_delete_nao_existe(self, client_logado):              # RN05
        id_ = client_logado.post(URL, payload(), format="json").data["id"]
        r = client_logado.delete(f"{URL}{id_}/")
        assert r.status_code == 405
        assert Suppliers.all_objects.filter(pk=id_).exists()

    def test_edicao_atualiza_updated_by(self, client_logado, user):   # critério 6
        id_ = client_logado.post(URL, payload(), format="json").data["id"]
        r = client_logado.patch(f"{URL}{id_}/", {"telefone": "83888888888"}, format="json")
        assert r.status_code == 200
        assert Suppliers.all_objects.get(pk=id_).updated_by == user


@pytest.mark.django_db
class TestAcesso:
    def test_sem_login_401(self, client_anonimo):                 # critério 7
        assert client_anonimo.get(URL).status_code == 401
        assert client_anonimo.post(URL, payload(), format="json").status_code == 401