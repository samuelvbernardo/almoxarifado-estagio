"""Setores (RF03): o destino das saídas de material. Lista simples, sem hierarquia."""

from django.db import models
from django.db.models.functions import Lower
from django.utils.translation import gettext_lazy as _

from apps.core.models import SoftDeleteModel


class Sector(SoftDeleteModel):
    # Nome único, sem diferenciar maiúsculas, como em Category: na saída, ninguém escolheria entre dois setores iguais.
    name = models.CharField(_("Nome"), max_length=150, unique=True)

    class Meta:
        verbose_name = _("Setor")
        verbose_name_plural = _("Setores")
        ordering = ["name"]
        constraints = [models.UniqueConstraint(Lower("name"), name="sector_name_unique_ci")]

    def __str__(self):
        return self.name
