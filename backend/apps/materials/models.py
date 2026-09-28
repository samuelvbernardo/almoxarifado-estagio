"""Materiais (RF05) e categorias (RF04). Categoria é o exemplo completo de cadastro a copiar."""

from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.models import SoftDeleteModel


class Category(SoftDeleteModel):
    name = models.CharField(_("Nome"), max_length=100, unique=True)

    class Meta:
        verbose_name = _("Categoria")
        verbose_name_plural = _("Categorias")
        ordering = ["name"]

    def __str__(self):
        return self.name
