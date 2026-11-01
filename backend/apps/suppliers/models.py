from django.db import models

from apps.core.models import SoftDeleteModel

from .validators import normalizar_cnpj, validar_cnpj


class Suppliers(SoftDeleteModel):
    """Fornecedor: sempre pessoa jurídica, CNPJ único e validado (RN06)."""

    razao_social = models.CharField(max_length=200)
    cnpj = models.CharField(max_length=14, unique=True, validators=[validar_cnpj])
    telefone = models.CharField(max_length=20)
    email = models.EmailField()

    class Meta:
        ordering = ["razao_social"]

    def __str__(self):
        return self.razao_social

    def save(self, *args, **kwargs):
        self.cnpj = normalizar_cnpj(self.cnpj)
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        # RN05: cadastros nunca são excluídos, só inativados
        raise NotImplementedError("Fornecedores não podem ser excluídos; inative-os.")