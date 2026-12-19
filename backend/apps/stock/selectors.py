"""Consultas e relatórios de estoque: saldo (RF11), histórico (RF12), estoque mínimo (RF13),
consumo por setor (RF14) e posição numa data (RF15).

Aqui só se lê: o saldo fica no material e só muda pelo núcleo em services.py.
"""

import re

from django.db.models import Q, QuerySet

from apps.materials.models import Materials

# Aceita "MAT-04018", "mat-04018" ou só "04018".
CODE_PATTERN = re.compile(r"^(?:MAT-?)?(\d+)$", re.IGNORECASE)


def list_stock_balance(*, search: str = "", category_id: int | None = None) -> QuerySet:
    """Lista os materiais com o saldo atual guardado no próprio material (RF11, RN01).

    Não soma as movimentações: `saldo_atual` é mantido pelo núcleo de estoque a cada
    movimentação. Ordena por pk, que é a mesma ordem de `codigo` (MAT-00001, MAT-00002...).
    """
    queryset = (
        Materials.objects.select_related("categoria")
        .only(
            "id",
            "descricao",
            "unidade",
            "saldo_atual",
            "estoque_minimo",
            "localizacao",
            "categoria__id",
            "categoria__name",
        )
        .order_by("pk")
    )

    if category_id is not None:
        queryset = queryset.filter(categoria_id=category_id)

    term = search.strip()
    if term:
        condition = Q(descricao__icontains=term)
        match = CODE_PATTERN.match(term)
        if match:
            condition |= Q(pk=int(match.group(1)))
        queryset = queryset.filter(condition)

    return queryset
