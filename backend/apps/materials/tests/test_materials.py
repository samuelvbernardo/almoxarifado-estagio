"""Regras do cartão para materiais: RN05, RN06, RN07 e RN13."""
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction

from apps.materials.enums import UnitOfMeasure
from apps.materials.models import Materials
from apps.materials.tests.fixtures_materiais import *  # noqa: F401,F403

pytestmark = pytest.mark.django_db


def _ids(resposta):
    """Ids de uma listagem, paginada ou não."""
    dados = resposta.data
    itens = dados["results"] if isinstance(dados, dict) else dados
    return {item["id"] for item in itens}


def _campos(resposta):
    """Erros por campo. O handler de erros do projeto devolve {"message": ..., "fields": {...}}."""
    return resposta.data.get("fields", resposta.data)


def _detalhe(material):
    return url_detalhe(material)


# ---------------------------------------------------------------- RN05
class TestRN05Cadastro:
    """Categoria ativa, nada é excluído, inativar/reativar, autoria."""

    def test_aceita_categoria_ativa(self, auth_client, url_lista, payload):
        resposta = auth_client.post(url_lista, payload(), format="json")
        assert resposta.status_code == 201

    def test_recusa_categoria_inativa(self, auth_client, url_lista, payload, categoria_inativa):
        resposta = auth_client.post(url_lista, payload(categoria=categoria_inativa.pk), format="json")
        assert resposta.status_code == 400
        assert "categoria" in _campos(resposta)

    def test_edita_material(self, auth_client, material):
        resposta = auth_client.patch(_detalhe(material), {"localizacao": "Prateleira B"}, format="json")
        assert resposta.status_code == 200
        material.refresh_from_db()
        assert material.localizacao == "Prateleira B"

    def test_inativar_nao_exclui(self, auth_client, material):
        resposta = auth_client.delete(_detalhe(material))
        assert resposta.status_code == 204
        # o registro continua no banco, só ficou inativo
        assert Materials.all_objects.get(pk=material.pk).is_active is False

    def test_inativo_some_da_lista_e_aparece_no_filtro(self, auth_client, url_lista, material, make_material):
        inativo = make_material(descricao="Antigo", is_active=False)

        ativos = _ids(auth_client.get(url_lista))
        assert material.pk in ativos
        assert inativo.pk not in ativos

        so_inativos = _ids(auth_client.get(url_lista, {"is_active": "false"}))
        assert so_inativos == {inativo.pk}

    def test_reativar(self, auth_client, make_material):
        inativo = make_material(is_active=False)
        resposta = auth_client.post(url_reativar(inativo))
        assert resposta.status_code == 200
        assert Materials.objects.filter(pk=inativo.pk).exists()  # voltou para o manager padrão

    def test_guarda_quem_criou_e_quem_alterou(self, auth_client, storekeeper, admin, url_lista, payload):
        criado = auth_client.post(url_lista, payload(), format="json")  # como Almoxarife
        material = Materials.objects.get(pk=criado.data["id"])

        auth_client.force_authenticate(user=admin)  # alteração feita por outro usuário
        auth_client.patch(_detalhe(material), {"localizacao": "Prateleira B"}, format="json")

        material.refresh_from_db()
        assert material.created_by == storekeeper
        assert material.updated_by == admin
        assert material.updated_at >= material.created_at


# ---------------------------------------------------------------- RN06
class TestRN06Codigo:
    """Código gerado pelo sistema, em sequência, que nunca muda."""

    def test_codigo_gerado_em_sequencia(self, make_material):
        primeiro = make_material(descricao="A")
        segundo = make_material(descricao="B")
        assert segundo.pk > primeiro.pk
        assert primeiro.codigo == f"MAT-{primeiro.pk:05d}"
        assert segundo.codigo != primeiro.codigo

    def test_codigo_nao_muda_ao_editar(self, material):
        original = material.codigo
        material.descricao = "Outro nome"
        material.save()
        material.refresh_from_db()
        assert material.codigo == original

    def test_api_ignora_codigo_e_id_enviados(self, auth_client, url_lista, payload):
        resposta = auth_client.post(url_lista, payload(codigo="MAT-99999", id=99999), format="json")
        assert resposta.status_code == 201
        assert resposta.data["codigo"] != "MAT-99999"
        assert resposta.data["id"] != 99999

    def test_api_nao_altera_codigo_no_patch(self, auth_client, material):
        resposta = auth_client.patch(_detalhe(material), {"codigo": "MAT-99999"}, format="json")
        assert resposta.status_code == 200
        assert resposta.data["codigo"] == material.codigo

    def test_banco_recusa_codigo_repetido(self, material, categoria):
        # bulk_create pula o full_clean(): quem barra é o banco (PK única)
        duplicado = Materials(
            pk=material.pk,
            descricao="Duplicado",
            categoria=categoria,
            unidade=UnitOfMeasure.kg,
            estoque_minimo=Decimal("1"),
            localizacao="X",
        )
        with pytest.raises(IntegrityError), transaction.atomic():
            Materials.objects.bulk_create([duplicado])


# ---------------------------------------------------------------- RN07
class TestRN07Inativo:
    """Inativo não aparece para escolha. A escolha em entradas/saídas usa o manager padrão."""

    def test_manager_padrao_esconde_inativo(self, make_material):
        inativo = make_material(is_active=False)
        assert not Materials.objects.filter(pk=inativo.pk).exists()
        assert Materials.all_objects.filter(pk=inativo.pk).exists()

    def test_inativo_nao_aparece_na_lista_padrao(self, auth_client, url_lista, make_material):
        inativo = make_material(is_active=False)
        assert inativo.pk not in _ids(auth_client.get(url_lista))

    def test_inativo_nao_e_acessivel_pelo_detalhe(self, auth_client, make_material):
        inativo = make_material(is_active=False)
        assert auth_client.get(_detalhe(inativo)).status_code == 404

    # TODO: quando existir o model de movimentação, testar que entrada/saída com
    # material inativo retorna 400 (o FK deve usar Materials.objects, não all_objects).


# ---------------------------------------------------------------- RN13
class TestRN13EstoqueMinimo:
    """UNID, PCT e CX: só inteiro. KG e LTS: até 3 casas decimais."""

    # --- regra pura (sem API)
    @pytest.mark.parametrize("unidade", [UnitOfMeasure.unid, UnitOfMeasure.pct, UnitOfMeasure.cx])
    @pytest.mark.parametrize("valor, esperado", [("0", True), ("5", True), ("5.000", True), ("1.5", False), ("0.001", False)])
    def test_unidades_inteiras(self, unidade, valor, esperado):
        assert Materials.estoque_minimo_valido(unidade, Decimal(valor)) is esperado

    @pytest.mark.parametrize("unidade", [UnitOfMeasure.kg, UnitOfMeasure.lts])
    @pytest.mark.parametrize("valor", ["0", "1.5", "1.250", "0.001"])
    def test_unidades_fracionadas(self, unidade, valor):
        assert Materials.estoque_minimo_valido(unidade, Decimal(valor)) is True

    # --- model (clean via save)
    @pytest.mark.parametrize("unidade", [UnitOfMeasure.unid, UnitOfMeasure.pct, UnitOfMeasure.cx])
    def test_model_recusa_fracao_em_unidade_inteira(self, make_material, unidade):
        with pytest.raises(ValidationError) as erro:
            make_material(unidade=unidade, estoque_minimo=Decimal("1.5"))
        assert "estoque_minimo" in erro.value.message_dict

    @pytest.mark.parametrize("unidade", [UnitOfMeasure.kg, UnitOfMeasure.lts])
    def test_model_aceita_fracao_em_kg_e_lts(self, make_material, unidade):
        material = make_material(unidade=unidade, estoque_minimo=Decimal("1.500"))
        assert material.pk is not None

    # --- API (tem que ser 400 com a mensagem no campo, nunca 500)
    @pytest.mark.parametrize("unidade", ["UNID", "PCT", "CX"])
    def test_api_recusa_fracao_em_unidade_inteira(self, auth_client, url_lista, payload, unidade):
        resposta = auth_client.post(url_lista, payload(unidade=unidade, estoque_minimo="1.5"), format="json")
        assert resposta.status_code == 400
        assert "estoque_minimo" in _campos(resposta)

    @pytest.mark.parametrize("unidade", ["KG", "LTS"])
    @pytest.mark.parametrize("valor", ["1.5", "1.250", "0.001"])
    def test_api_aceita_ate_tres_casas_em_kg_e_lts(self, auth_client, url_lista, payload, unidade, valor):
        resposta = auth_client.post(url_lista, payload(unidade=unidade, estoque_minimo=valor), format="json")
        assert resposta.status_code == 201

    def test_api_recusa_mais_de_tres_casas(self, auth_client, url_lista, payload):
        resposta = auth_client.post(url_lista, payload(unidade="KG", estoque_minimo="1.2345"), format="json")
        assert resposta.status_code == 400
        assert "estoque_minimo" in _campos(resposta)

    def test_api_patch_trocando_unidade_revalida_estoque_minimo(self, auth_client, make_material):
        material = make_material(unidade=UnitOfMeasure.kg, estoque_minimo=Decimal("1.500"))
        resposta = auth_client.patch(_detalhe(material), {"unidade": "UNID"}, format="json")
        assert resposta.status_code == 400
        assert "estoque_minimo" in _campos(resposta)