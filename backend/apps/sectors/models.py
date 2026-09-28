"""Setores e secretarias (RF03). A hierarquia secretaria > unidade (RN18) entra no cartão do RF03."""

from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.models import SoftDeleteModel


class Sector(SoftDeleteModel):
    name = models.CharField(_("Nome"), max_length=150)

    class Meta:
        verbose_name = _("Setor")
        verbose_name_plural = _("Setores")
        ordering = ["name"]

    def __str__(self):
        return self.name
