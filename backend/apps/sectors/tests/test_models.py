import pytest
from django.db import IntegrityError

from apps.sectors.models import Sector


def test_banco_recusa_setor_com_nome_repetido_em_outras_maiusculas(db):
    Sector.objects.create(name="Almoxarifado Central")

    with pytest.raises(IntegrityError):
        Sector.objects.create(name="ALMOXARIFADO CENTRAL")
