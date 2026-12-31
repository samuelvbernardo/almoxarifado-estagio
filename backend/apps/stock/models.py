from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q
from django.db.models.expressions import RawSQL
from django.utils.translation import gettext_lazy as _

from apps.core.models import BaseModel
from apps.materials.models import Materials
from apps.sectors.models import Sector
from apps.stock.enums import AdjustmentReason, MovementType
from apps.suppliers.models import Suppliers


class StockEntry(BaseModel):
    supplier = models.ForeignKey(
        Suppliers,
        on_delete=models.PROTECT,
        related_name="stock_entries",
        verbose_name=_("Fornecedor"),
    )
    invoice_series = models.CharField(
        _("Série da nota fiscal"),
        max_length=50,
    )
    invoice_number = models.CharField(
        _("Número da nota fiscal"),
        max_length=50,
    )
    issue_date = models.DateField(_("Data de emissão"))
    arrival_date = models.DateField(_("Data de chegada"))

    class Meta:
        verbose_name = _("Entrada de estoque")
        verbose_name_plural = _("Entradas de estoque")
        ordering = ["-arrival_date", "-pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["supplier", "invoice_series", "invoice_number"],
                name="stock_entry_invoice_unique",
            ),
            models.CheckConstraint(
                condition=Q(issue_date__lte=F("arrival_date")),
                name="stock_entry_issue_lte_arrival",
            ),
        ]

    def __str__(self):
        return f"{self.invoice_series}/{self.invoice_number}"


class StockEntryHeaderAudit(models.Model):
    entry = models.ForeignKey(
        StockEntry,
        on_delete=models.CASCADE,
        related_name="header_audits",
        verbose_name=_("Entrada de estoque"),
    )
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="+",
        verbose_name=_("Alterado por"),
    )
    changed_at = models.DateTimeField(_("Alterado em"), auto_now_add=True)
    changes = models.JSONField(_("Alterações"), default=dict)

    class Meta:
        verbose_name = _("Auditoria de cabeçalho de entrada")
        verbose_name_plural = _("Auditorias de cabeçalho de entrada")
        ordering = ["-changed_at", "-pk"]


class StockExit(BaseModel):
    sector = models.ForeignKey(
        Sector,
        on_delete=models.PROTECT,
        related_name="stock_exits",
        verbose_name=_("Setor de destino"),
    )

    class Meta:
        verbose_name = _("Saída de estoque")
        verbose_name_plural = _("Saídas de estoque")

    def __str__(self):
        return f"Saída para {self.sector.name}"


class StockMovementQuerySet(models.QuerySet):
    def delete(self):
        raise ValidationError(
            "Movimentações registradas não podem ser excluídas."
        )


class StockMovement(BaseModel):
    objects = StockMovementQuerySet.as_manager()

    material = models.ForeignKey(
        Materials,
        on_delete=models.PROTECT,
        related_name="movements",
        verbose_name=_("Material"),
    )
    entry = models.ForeignKey(
        StockEntry,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="movements",
        verbose_name=_("Entrada"),
    )
    exit = models.ForeignKey(
        StockExit,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="movements",
        verbose_name=_("Saída"),
    )
    movement_type = models.CharField(
        _("Tipo de movimentação"),
        max_length=10,
        choices=MovementType.choices,
    )
    quantity = models.DecimalField(
        _("Quantidade"),
        max_digits=12,
        decimal_places=3,
    )
    unit_value = models.DecimalField(
        _("Valor unitário"),
        max_digits=14,
        decimal_places=4,
    )
    balance_after = models.DecimalField(
        _("Saldo após movimentação"),
        max_digits=12,
        decimal_places=3,
    )
    average_cost_after = models.DecimalField(
        _("Custo médio após movimentação"),
        max_digits=14,
        decimal_places=4,
    )
    adjustment_reason = models.CharField(
        _("Motivo do ajuste"),
        max_length=20,
        choices=AdjustmentReason.choices,
        null=True,
        blank=True,
    )
    justification = models.TextField(
        _("Justificativa"),
        blank=True,
    )

    class Meta:
        verbose_name = _("Movimentação de estoque")
        verbose_name_plural = _("Movimentações de estoque")
        constraints = [
            models.CheckConstraint(
                condition=~Q(quantity=0),
                name="stock_movement_quantity_nonzero",
            ),
            models.CheckConstraint(
                condition=Q(unit_value__gte=0),
                name="stock_movement_unit_value_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(balance_after__gte=0),
                name="stock_movement_balance_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(average_cost_after__gte=0),
                name="stock_movement_average_cost_nonnegative",
            ),
            models.CheckConstraint(
                condition=(
                    Q(
                        movement_type=MovementType.ENTRADA,
                        quantity__gt=0,
                        entry__isnull=False,
                        exit__isnull=True,
                        adjustment_reason__isnull=True,
                    )
                    | Q(
                        movement_type=MovementType.SAIDA,
                        quantity__lt=0,
                        entry__isnull=True,
                        exit__isnull=False,
                        adjustment_reason__isnull=True,
                    )
                    | Q(
                        movement_type=MovementType.AJUSTE,
                        entry__isnull=True,
                        exit__isnull=True,
                        adjustment_reason__isnull=False,
                    )
                ),
                name="stock_movement_type_consistency",
            ),
           models.CheckConstraint(
    condition=(
        ~Q(movement_type=MovementType.AJUSTE)
        | (
            Q(adjustment_reason__isnull=False)
            & Q(
                RawSQL(
                    "CHAR_LENGTH(BTRIM(justification, ' ')) >= %s",
                    [10],
                    output_field=models.BooleanField(),
                )
            )
        )
    ),
    name="stock_movement_adjustment_justification_min10",
),
        ]
        indexes = [
            models.Index(
                fields=["material", "created_at"],
                name="stock_mov_material_created_idx",
            ),
        ]

    def __str__(self):
        return f"{self.get_movement_type_display()} - {self.material}"

    def save(self, *args, **kwargs):
        if self.pk and type(self).objects.filter(pk=self.pk).exists():
            raise ValidationError(
                "Movimentações registradas não podem ser alteradas."
            )

        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError(
            "Movimentações registradas não podem ser excluídas."
        )