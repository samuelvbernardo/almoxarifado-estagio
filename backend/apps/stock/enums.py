"""Listas fixas de estoque (nomes no glossário do AGENTS.md).

- MovementType: entrada, saída e ajuste.
- AdjustmentReason (RN08): saldo inicial, diferença de contagem, perda, avaria, doação, outro.

Exemplo de enum: apps/users/enums.py.
"""

from django.db import models
from django.utils.translation import gettext_lazy as _


class MovementType(models.TextChoices):
    ENTRADA = "ENTRADA", _("Entrada")
    SAIDA = "SAIDA", _("Saída")
    AJUSTE = "AJUSTE", _("Ajuste")


class AdjustmentReason(models.TextChoices):
    INITIAL_BALANCE = "INITIAL_BALANCE", _("Saldo inicial")
    COUNT_DIFFERENCE = "COUNT_DIFFERENCE", _("Diferença de contagem")
    LOSS = "LOSS", _("Perda")
    DAMAGE = "DAMAGE", _("Avaria")
    DONATION = "DONATION", _("Doação")
    OTHER = "OTHER", _("Outro")
