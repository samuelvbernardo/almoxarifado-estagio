"""Núcleo de estoque (cartão E2): a única porta para gravar movimentação.

Numa transaction.atomic(): trava o material com select_for_update(), valida o saldo (RN02),
grava a movimentação e atualiza saldo e custo médio do material (RN01, RN09).
Entrada (RF07), saída (RF08) e ajuste (RF10) chamam este service; nenhum outro código mexe no saldo.
"""

"""Núcleo de estoque: única porta para registrar movimentações."""

from decimal import Decimal, ROUND_HALF_UP

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.materials.models import Materials
from apps.stock.enums import MovementType
from apps.stock.models import StockMovement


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
