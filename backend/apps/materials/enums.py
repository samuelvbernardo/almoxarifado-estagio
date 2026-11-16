"""Listas fixas de materiais.

- UnitOfMeasure (RF05): UNID, PCT, CX, KG, LTS. KG e LTS aceitam até 3 casas decimais;
  UNID, PCT e CX, só número inteiro (RN13).

Exemplo de enum: apps/users/enums.py.
"""
from django.db import models
from django.core.exceptions import ValidationError


class UnitOfMeasure(models.TextChoices):
    unid = 'UNID', 'Unidade'
    kg = 'KG', 'Quilograma'
    pct = 'PCT', 'Pacote'
    cx = 'CX', 'Caixa'
    lts = 'LTS', 'Litros'

