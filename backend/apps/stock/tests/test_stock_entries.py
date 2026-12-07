from datetime import timedelta
from decimal import Decimal
from django.db import IntegrityError
import pytest
from django.utils import timezone

from apps.materials.enums import UnitOfMeasure
from apps.materials.tests.fixtures_materiais import *  # noqa: F401,F403
from apps.stock.models import StockEntry, StockMovement
from apps.stock.models import StockEntry, StockEntryHeaderAudit, StockMovement
from apps.suppliers.models import Suppliers

pytestmark = pytest.mark.django_db

ENTRIES_URL = "/api/v1/stock-entries/"


def _make_supplier(user, *, active=True, suffix="1"):
    valid_cnpjs = {
        "1": "11222333000181",
        "2": "11444777000161",
    }
    cnpj = valid_cnpjs.get(str(suffix), "11222333000181")
    return Suppliers.objects.create(
        razao_social=f"Fornecedor Teste {suffix}",
        cnpj=cnpj,
        telefone="83999999999",
        is_active=active,
        created_by=user,
        updated_by=user,
    )


def _today():
    return timezone.localdate()


def test_entry_requires_authentication(api_client):
    response = api_client.get(ENTRIES_URL)
    assert response.status_code == 401


@pytest.mark.parametrize("profile_fixture", ["admin", "storekeeper"])
def test_create_entry_updates_balance_average_cost_and_audit(
    api_client, request, profile_fixture, make_material
):
    user = request.getfixturevalue(profile_fixture)
    supplier = _make_supplier(user, active=True, suffix="1")
    mat_unid = make_material(
        unidade=UnitOfMeasure.unid,
        saldo_atual=Decimal("10.000"),
        custo_medio=Decimal("5.0000"),
    )
    mat_kg = make_material(
        unidade=UnitOfMeasure.kg,
        saldo_atual=Decimal("0.000"),
        custo_medio=Decimal("0.0000"),
    )

    api_client.force_authenticate(user=user)
    payload = {
        "supplier": supplier.pk,
        "invoice_series": "1",
        "invoice_number": "1001",
        "issue_date": str(_today() - timedelta(days=1)),
        "arrival_date": str(_today()),
        "items": [
            {"material": mat_unid.pk, "quantity": "5", "unit_value": "11.0000"},
            {"material": mat_kg.pk, "quantity": "2.500", "unit_value": "20.0000"},
        ],
    }

    response = api_client.post(ENTRIES_URL, payload, format="json")
    assert response.status_code == 201

    entry = StockEntry.objects.get(pk=response.data["id"])
    assert entry.created_by == user
    assert entry.updated_by == user
    assert entry.created_at is not None
    assert entry.updated_at is not None

    mat_unid.refresh_from_db()
    mat_kg.refresh_from_db()
    assert mat_unid.saldo_atual == Decimal("15.000")
    assert mat_unid.custo_medio == Decimal("7.0000")

    assert mat_kg.saldo_atual == Decimal("2.500")
    assert mat_kg.custo_medio == Decimal("20.0000")

    assert StockMovement.objects.filter(entry=entry).count() == 2

    detail_url = f"{ENTRIES_URL}{entry.pk}/"
    assert api_client.put(detail_url, {}, format="json").status_code == 405
    assert api_client.delete(detail_url).status_code == 405
def test_duplicate_invoice_for_same_supplier_and_series_rejected(
    api_client, storekeeper, make_material
):
    supplier = _make_supplier(storekeeper, active=True, suffix="1")
    mat = make_material(unidade=UnitOfMeasure.unid)
    api_client.force_authenticate(user=storekeeper)

    payload = {
        "supplier": supplier.pk,
        "invoice_series": "A1",
        "invoice_number": "9900",
        "issue_date": str(_today() - timedelta(days=1)),
        "arrival_date": str(_today()),
        "items": [{"material": mat.pk, "quantity": "2", "unit_value": "10.0000"}],
    }

    first = api_client.post(ENTRIES_URL, payload, format="json")
    assert first.status_code == 201

    duplicate = api_client.post(ENTRIES_URL, payload, format="json")
    assert duplicate.status_code == 400


def test_entry_dates_validation_in_api(api_client, storekeeper, make_material):
    supplier = _make_supplier(storekeeper, active=True, suffix="1")
    mat = make_material(unidade=UnitOfMeasure.unid)
    api_client.force_authenticate(user=storekeeper)

    r_issue = api_client.post(
        ENTRIES_URL,
        {
            "supplier": supplier.pk,
            "invoice_series": "1",
            "invoice_number": "2001",
            "issue_date": str(_today()),
            "arrival_date": str(_today() - timedelta(days=1)),
            "items": [{"material": mat.pk, "quantity": "1", "unit_value": "10.0000"}],
        },
        format="json",
    )
    assert r_issue.status_code == 400

    r_arrival = api_client.post(
        ENTRIES_URL,
        {
            "supplier": supplier.pk,
            "invoice_series": "1",
            "invoice_number": "2002",
            "issue_date": str(_today()),
            "arrival_date": str(_today() + timedelta(days=1)),
            "items": [{"material": mat.pk, "quantity": "1", "unit_value": "10.0000"}],
        },
        format="json",
    )
    assert r_arrival.status_code == 400


def test_db_check_constraint_issue_lte_arrival(storekeeper):
    supplier = _make_supplier(storekeeper, active=True, suffix="1")
    with pytest.raises(IntegrityError):
        StockEntry.objects.create(
            supplier=supplier,
            invoice_series="1",
            invoice_number="3001",
            issue_date=_today(),
            arrival_date=_today() - timedelta(days=1),
            created_by=storekeeper,
            updated_by=storekeeper,
        )


def test_inactive_supplier_or_material_rejected(api_client, storekeeper, make_material):
    inactive_supplier = _make_supplier(storekeeper, active=False, suffix="1")
    active_supplier = _make_supplier(storekeeper, active=True, suffix="2")
    active_mat = make_material(unidade=UnitOfMeasure.unid, is_active=True)
    inactive_mat = make_material(unidade=UnitOfMeasure.unid, is_active=False)
    api_client.force_authenticate(user=storekeeper)

    r_supplier = api_client.post(
        ENTRIES_URL,
        {
            "supplier": inactive_supplier.pk,
            "invoice_series": "1",
            "invoice_number": "4001",
            "issue_date": str(_today()),
            "arrival_date": str(_today()),
            "items": [{"material": active_mat.pk, "quantity": "1", "unit_value": "5.0000"}],
        },
        format="json",
    )
    assert r_supplier.status_code == 400

    r_material = api_client.post(
        ENTRIES_URL,
        {
            "supplier": active_supplier.pk,
            "invoice_series": "1",
            "invoice_number": "4002",
            "issue_date": str(_today()),
            "arrival_date": str(_today()),
            "items": [{"material": inactive_mat.pk, "quantity": "1", "unit_value": "5.0000"}],
        },
        format="json",
    )
    assert r_material.status_code == 400


def test_unit_decimal_rules(api_client, storekeeper, make_material):
    supplier = _make_supplier(storekeeper, active=True, suffix="1")
    mat_unid = make_material(unidade=UnitOfMeasure.unid)
    mat_kg = make_material(unidade=UnitOfMeasure.kg)
    api_client.force_authenticate(user=storekeeper)

    r_decimal_unid = api_client.post(
        ENTRIES_URL,
        {
            "supplier": supplier.pk,
            "invoice_series": "1",
            "invoice_number": "5001",
            "issue_date": str(_today()),
            "arrival_date": str(_today()),
            "items": [{"material": mat_unid.pk, "quantity": "1.5", "unit_value": "10.0000"}],
        },
        format="json",
    )
    assert r_decimal_unid.status_code == 400

    r_four_decimals = api_client.post(
        ENTRIES_URL,
        {
            "supplier": supplier.pk,
            "invoice_series": "1",
            "invoice_number": "5002",
            "issue_date": str(_today()),
            "arrival_date": str(_today()),
            "items": [{"material": mat_kg.pk, "quantity": "1.2345", "unit_value": "10.0000"}],
        },
        format="json",
    )
    assert r_four_decimals.status_code == 400
def test_atomic_rollback_on_third_item_of_five_items(
    api_client, storekeeper, make_material
):
    supplier = _make_supplier(storekeeper, active=True, suffix="1")
    materials = [
        make_material(
            unidade=UnitOfMeasure.unid,
            saldo_atual=Decimal("10.000"),
            custo_medio=Decimal("4.0000"),
        )
        for _ in range(5)
    ]
    api_client.force_authenticate(user=storekeeper)

    entries_before = StockEntry.objects.count()
    movements_before = StockMovement.objects.count()

    payload = {
        "supplier": supplier.pk,
        "invoice_series": "1",
        "invoice_number": "6001",
        "issue_date": str(_today()),
        "arrival_date": str(_today()),
        "items": [
            {"material": materials[0].pk, "quantity": "2", "unit_value": "6.0000"},
            {"material": materials[1].pk, "quantity": "3", "unit_value": "6.0000"},
            # 3º item inválido (quantidade decimal em UNID)
            {"material": materials[2].pk, "quantity": "1.5", "unit_value": "6.0000"},
            {"material": materials[3].pk, "quantity": "4", "unit_value": "6.0000"},
            {"material": materials[4].pk, "quantity": "5", "unit_value": "6.0000"},
        ],
    }

    response = api_client.post(ENTRIES_URL, payload, format="json")
    assert response.status_code == 400

    assert StockEntry.objects.count() == entries_before
    assert StockMovement.objects.count() == movements_before

    for mat in materials:
        mat.refresh_from_db()
        assert mat.saldo_atual == Decimal("10.000")
        assert mat.custo_medio == Decimal("4.0000")


def test_patch_header_creates_audit_and_rejects_items_edit(
    api_client, storekeeper, make_material
):
    supplier = _make_supplier(storekeeper, active=True, suffix="1")
    mat = make_material(unidade=UnitOfMeasure.unid)
    api_client.force_authenticate(user=storekeeper)

    created = api_client.post(
        ENTRIES_URL,
        {
            "supplier": supplier.pk,
            "invoice_series": "1",
            "invoice_number": "7001",
            "issue_date": str(_today() - timedelta(days=1)),
            "arrival_date": str(_today()),
            "items": [{"material": mat.pk, "quantity": "3", "unit_value": "12.0000"}],
        },
        format="json",
    )
    assert created.status_code == 201
    entry_id = created.data["id"]
    detail_url = f"{ENTRIES_URL}{entry_id}/"

    # Tentar alterar itens no PATCH deve falhar (400)
    bad_patch = api_client.patch(
        detail_url,
        {"items": [{"material": mat.pk, "quantity": "10", "unit_value": "12.0000"}]},
        format="json",
    )
    assert bad_patch.status_code == 400

    # Corrigir cabeçalho no PATCH deve funcionar (200) e registrar auditoria
    good_patch = api_client.patch(
        detail_url,
        {"invoice_number": "7001-CORRIGIDA"},
        format="json",
    )
    assert good_patch.status_code == 200
    assert good_patch.data["invoice_number"] == "7001-CORRIGIDA"

    audits = StockEntryHeaderAudit.objects.filter(entry_id=entry_id)
    assert audits.count() == 1
    assert audits.first().changed_by == storekeeper
    assert "invoice_number" in audits.first().changes