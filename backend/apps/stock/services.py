"""Núcleo de estoque: única porta para registrar movimentações."""

from decimal import Decimal, ROUND_HALF_UP

from django.contrib.admin.models import CHANGE
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.logs.services import record_action
from apps.materials.models import Materials
from apps.stock.enums import MovementType
from apps.stock.models import StockEntry, StockEntryHeaderAudit, StockMovement
from apps.suppliers.models import Suppliers

EDITABLE_ENTRY_HEADER_FIELDS = (
    "supplier",
    "invoice_series",
    "invoice_number",
    "issue_date",
    "arrival_date",
)


@transaction.atomic
def register_movement(
    *,
    material_id,
    movement_type,
    quantity,
    user,
    unit_value=None,
    entry=None,
    exit=None,
    adjustment_reason=None,
    justification="",
):
    """Registra uma movimentação e atualiza saldo e custo médio."""

    material = Materials.objects.select_for_update().get(pk=material_id)

    quantity = Decimal(str(quantity))

    if quantity == 0:
        raise ValidationError(_("A quantidade deve ser diferente de zero."))

    balance_before = material.saldo_atual
    average_cost_before = material.custo_medio

    if movement_type == MovementType.ENTRADA and quantity <= 0:
        raise ValidationError(_("A quantidade da entrada deve ser positiva."))

    if movement_type == MovementType.SAIDA and quantity >= 0:
        raise ValidationError(_("A quantidade da saída deve ser negativa."))

    if movement_type == MovementType.AJUSTE:
        if not adjustment_reason:
            raise ValidationError(_("Informe o motivo do ajuste."))

        if len(justification.strip()) < 10:
            raise ValidationError(
                _("A justificativa deve possuir pelo menos 10 caracteres.")
            )

    if movement_type == MovementType.ENTRADA:
        if entry is None:
            raise ValidationError(_("Informe a entrada correspondente."))

        if unit_value is None:
            raise ValidationError(_("Informe o valor unitário."))

    elif movement_type == MovementType.SAIDA:
        if exit is None:
            raise ValidationError(_("Informe a saída correspondente."))

        if unit_value is None:
            unit_value = average_cost_before

    elif movement_type == MovementType.AJUSTE:
        if entry is not None or exit is not None:
            raise ValidationError(
                _("Ajustes não podem estar vinculados a entradas ou saídas.")
            )

        if quantity > 0 and unit_value is None:
            if average_cost_before > 0:
                unit_value = average_cost_before
            else:
                raise ValidationError(
                    _("Informe o valor unitário para o ajuste positivo.")
                )

        if quantity < 0:
            unit_value = average_cost_before

    else:
        raise ValidationError(_("Tipo de movimentação inválido."))

    unit_value = Decimal(str(unit_value))

    if unit_value < 0:
        raise ValidationError(_("O valor unitário não pode ser negativo."))

    balance_after = balance_before + quantity

    if balance_after < 0:
        raise ValidationError(_("Saldo insuficiente para essa movimentação."))

    if movement_type == MovementType.ENTRADA or (
        movement_type == MovementType.AJUSTE and quantity > 0
    ):
        if balance_after == 0:
            average_cost_after = unit_value
        else:
            average_cost_after = (
                (balance_before * average_cost_before)
                + (quantity * unit_value)
            ) / balance_after
    else:
        average_cost_after = average_cost_before

    average_cost_after = average_cost_after.quantize(
        Decimal("0.0001"),
        rounding=ROUND_HALF_UP,
    )

    movement = StockMovement.objects.create(
        material=material,
        entry=entry,
        exit=exit,
        movement_type=movement_type,
        quantity=quantity,
        unit_value=unit_value,
        balance_after=balance_after,
        average_cost_after=average_cost_after,
        adjustment_reason=adjustment_reason,
        justification=justification,
        created_by=user,
        updated_by=user,
    )

    material.saldo_atual = balance_after
    material.custo_medio = average_cost_after
    material.updated_by = user
    material.save(
        update_fields=[
            "saldo_atual",
            "custo_medio",
            "updated_by",
            "updated_at",
        ]
    )

    return movement


@transaction.atomic
def register_movements(*, movements):
    """Registra um lote de movimentações sem permitir gravação parcial."""

    return [register_movement(**movement) for movement in movements]


def _validate_entry_dates(issue_date, arrival_date):
    errors = {}
    today = timezone.localdate()
    if issue_date > arrival_date:
        errors["issue_date"] = [
            _("A data de emissão não pode ser maior que a data de chegada. Informe uma data igual ou anterior à chegada.")
        ]
    if arrival_date > today:
        errors["arrival_date"] = [
            _("A data de chegada não pode ser maior que a data de hoje. Informe uma data até hoje.")
        ]
    if errors:
        raise ValidationError(errors)


def _validate_entry_quantity(material: Materials, quantity: Decimal):
    if quantity <= 0:
        raise ValidationError({
            "quantity": _("A quantidade deve ser maior que zero.")
        })
    if material.unidade in Materials.UNIDADES_INTEIRAS and quantity != quantity.to_integral_value():
        raise ValidationError({
            "quantity": _(
                "A unidade %(un)s aceita apenas números inteiros. Informe um valor inteiro."
            ) % {"un": material.get_unidade_display()}
        })


@transaction.atomic
def register_stock_entry(
    *,
    supplier_id,
    invoice_series,
    invoice_number,
    issue_date,
    arrival_date,
    items,
    user,
):
    """Registra entrada de material de forma atômica chamando o núcleo de estoque."""
    if not items:
        raise ValidationError({
            "items": _("Informe ao menos um item para registrar a entrada de material.")
        })

    supplier = Suppliers.objects.filter(pk=supplier_id, is_active=True).first()
    if supplier is None:
        raise ValidationError({
            "supplier": _("Selecione um fornecedor ativo.")
        })

    _validate_entry_dates(issue_date, arrival_date)

    prepared_movements = []
    for item in items:
        material = Materials.objects.filter(pk=item["material_id"], is_active=True).first()
        if material is None:
            raise ValidationError({
                "material": _("Selecione um material ativo.")
            })

        quantity = Decimal(str(item["quantity"]))
        _validate_entry_quantity(material, quantity)

        unit_value = Decimal(str(item["unit_value"]))
        if unit_value <= 0:
            raise ValidationError({
                "unit_value": _("O valor unitário deve ser maior que zero. Informe um valor positivo.")
            })

        prepared_movements.append({
            "material_id": material.pk,
            "movement_type": MovementType.ENTRADA,
            "quantity": quantity,
            "unit_value": unit_value,
            "user": user,
        })

    try:
        entry = StockEntry.objects.create(
            supplier=supplier,
            invoice_series=invoice_series.strip(),
            invoice_number=invoice_number.strip(),
            issue_date=issue_date,
            arrival_date=arrival_date,
            created_by=user,
            updated_by=user,
        )
    except IntegrityError:
        raise ValidationError({
            "invoice_number": _(
                "Esta nota fiscal já foi registrada para este fornecedor e série. Verifique série e número."
            )
        })

    for mov in prepared_movements:
        mov["entry"] = entry

    register_movements(movements=prepared_movements)
    record_action(
        user=user,
        obj=entry,
        action_flag=CHANGE,
        message=f"Entrada de material {entry} registrada.",
    )
    return entry


@transaction.atomic
def update_stock_entry_header(*, entry: StockEntry, data: dict, user):
    """Corrige apenas campos do cabeçalho da entrada e registra auditoria."""
    if "items" in data:
        raise ValidationError({
            "items": _("Os itens da entrada não podem ser editados nem apagados. Corrija apenas o cabeçalho.")
        })

    supplier = data.get("supplier", entry.supplier)
    if not supplier.is_active:
        raise ValidationError({
            "supplier": _("Selecione um fornecedor ativo.")
        })

    invoice_series = data.get("invoice_series", entry.invoice_series).strip()
    invoice_number = data.get("invoice_number", entry.invoice_number).strip()
    issue_date = data.get("issue_date", entry.issue_date)
    arrival_date = data.get("arrival_date", entry.arrival_date)

    _validate_entry_dates(issue_date, arrival_date)

    changes = {}
    for field in EDITABLE_ENTRY_HEADER_FIELDS:
        old_val = getattr(entry, field)
        new_val = {
            "supplier": supplier,
            "invoice_series": invoice_series,
            "invoice_number": invoice_number,
            "issue_date": issue_date,
            "arrival_date": arrival_date,
        }[field]
        if old_val != new_val:
            changes[field] = {
                "from": old_val.pk if field == "supplier" else str(old_val),
                "to": new_val.pk if field == "supplier" else str(new_val),
            }
            setattr(entry, field, new_val)

    if not changes:
        return entry

    entry.updated_by = user
    try:
        entry.save(
            update_fields=[
                "supplier",
                "invoice_series",
                "invoice_number",
                "issue_date",
                "arrival_date",
                "updated_by",
                "updated_at",
            ]
        )
    except IntegrityError:
        raise ValidationError({
            "invoice_number": _(
                "Esta nota fiscal já foi registrada para este fornecedor e série. Verifique série e número."
            )
        })

    StockEntryHeaderAudit.objects.create(
        entry=entry,
        changed_by=user,
        changes=changes,
    )
    record_action(
        user=user,
        obj=entry,
        action_flag=CHANGE,
        message=f"Cabeçalho da entrada {entry} corrigido.",
    )
    return entry