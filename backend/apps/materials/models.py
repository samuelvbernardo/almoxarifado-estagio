"""Materiais (RF05) e categorias (RF04). Categoria é o exemplo completo de cadastro a copiar."""

from django.db.models.functions import Lower
from decimal import Decimal
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils.translation import gettext_lazy as _
from apps.materials.enums import UnitOfMeasure
from apps.core.models import SoftDeleteModel


class Category(SoftDeleteModel):
    # unique=True dá a mensagem "já existe" na API e no admin; a restrição com Lower garante no banco
    # que "Limpeza" e "limpeza" não existam ao mesmo tempo.
    name = models.CharField(_("Nome"), max_length=100, unique=True)

    class Meta:
        verbose_name = _("Categoria")
        verbose_name_plural = _("Categorias")
        ordering = ["name"]
        constraints = [models.UniqueConstraint(Lower("name"), name="category_name_unique_ci")]

    def __str__(self):
        return self.name

class Materials(SoftDeleteModel):
    # Unidades que só aceitam número inteiro (RN13)
    UNIDADES_INTEIRAS = {UnitOfMeasure.unid, UnitOfMeasure.pct, UnitOfMeasure.cx}

    descricao = models.CharField(_("Descrição"), max_length=100)
    # RN05: admin/forms só mostram ativas
    # nada é excluído (RN05)
    categoria = models.ForeignKey(Category, verbose_name=_("Categoria"), on_delete=models.PROTECT, related_name="materiais",)
    unidade = models.CharField(_("Unidade"), max_length=max(len(v) for v in UnitOfMeasure.values), choices=UnitOfMeasure.choices,)
    estoque_minimo = models.DecimalField(_("Estoque mínimo"), max_digits=10, decimal_places=3, validators=[MinValueValidator(Decimal("0"))],) # até 3 casas (KG/LTS)
    localizacao = models.CharField(_("Localização"), max_length=100)

    # RN01: só mudam por movimentações. editable=False também deixa read-only no DRF.
    saldo_atual = models.DecimalField(_("Saldo atual"), max_digits=12, decimal_places=3, default=Decimal("0"), editable=False)
    # ajuste a precisão à regra de custo médio do projeto
    custo_medio = models.DecimalField(_("Custo médio"), max_digits=12, decimal_places=2, default=Decimal("0"), editable=False)

    class Meta:
        verbose_name = _("Material")
        verbose_name_plural = _("Materiais")
        constraints = [
            # O banco recusa mesmo gravando fora da API
            models.CheckConstraint(condition=Q(saldo_atual__gte=0), name="material_saldo_nao_negativo"),
            models.CheckConstraint(condition=Q(custo_medio__gte=0), name="material_custo_medio_nao_negativo"),
            models.CheckConstraint(condition=Q(estoque_minimo__gte=0), name="material_estoque_minimo_nao_negativo"),
        ]

    def __str__(self):
        return f"{self.descricao} ({self.get_unidade_display()})"

    @property
    def codigo(self) -> str | None:
        # RN06: sequencial e imutável, derivado da PK (única, gerada pelo banco)
        return f"MAT-{self.pk:05d}" if self.pk else None

    @classmethod
    def estoque_minimo_valido(cls, unidade, valor: Decimal) -> bool:
        """RN13: usada pelo clean() e pelo serializer, para a regra ficar em um lugar só."""
        if unidade in cls.UNIDADES_INTEIRAS:
            return valor == valor.to_integral_value()
        return True

    def clean(self):
        super().clean()
        if isinstance(self.estoque_minimo, Decimal) and not self.estoque_minimo_valido(
            self.unidade, self.estoque_minimo
        ):
            raise ValidationError({
                "estoque_minimo": _("A unidade %(un)s aceita apenas números inteiros.")
                % {"un": self.get_unidade_display()}
            })

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)