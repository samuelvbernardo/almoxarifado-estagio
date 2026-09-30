"""Materiais (RF05) e categorias (RF04). Categoria é o exemplo completo de cadastro a copiar."""

from django.db import models
from django.db.models.functions import Lower
from django.utils.translation import gettext_lazy as _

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
