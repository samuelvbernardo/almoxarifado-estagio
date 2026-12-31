"""Consultas e relatórios de estoque: saldo (RF11), histórico (RF12), estoque mínimo (RF13),
consumo por setor (RF14) e posição numa data (RF15).

Aqui só se lê: o saldo fica no material e só muda pelo núcleo em services.py.
"""

import re
from datetime import date, datetime, time, timedelta

from django.db.models import F, Q, QuerySet
from django.utils import timezone

from apps.materials.models import Materials
from apps.stock.models import StockMovement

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


def list_stock_below_minimum() -> QuerySet:
    """Lista os materiais ativos com saldo abaixo do estoque mínimo (RF13).

    Usa o `saldo_atual` guardado no próprio material (RN01), sem somar movimentações, e o
    manager padrão já esconde os materiais inativos (RN05). Ordena por pk, a mesma ordem de
    `codigo` (MAT-00001, MAT-00002...).
    """
    return (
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
        .filter(saldo_atual__lt=F("estoque_minimo"))
        .order_by("pk")
    )


def list_stock_movement_history(
    *,
    material_id: int | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
) -> QuerySet:
    """Lista as movimentações de um material no período (RF12, RN12).

    O período usa `created_at`, a data e hora do lançamento gravadas pelo sistema, e não
    as datas da nota fiscal. As datas inicial e final são inclusivas no fuso local
    (America/Sao_Paulo); a data final vira um limite exclusivo no dia seguinte para não
    perder lançamentos do último dia.
    """
    queryset = (
        StockMovement.objects.select_related(
            "material",
            "entry",
            "exit",
            "created_by",
            "updated_by",
        )
        .order_by("-created_at", "-pk")
    )

    if material_id is not None:
        queryset = queryset.filter(material_id=material_id)

    if start_date is not None:
        start = timezone.make_aware(datetime.combine(start_date, time.min))
        queryset = queryset.filter(created_at__gte=start)

    if end_date is not None:
        end_exclusive = timezone.make_aware(
            datetime.combine(end_date + timedelta(days=1), time.min)
        )
        queryset = queryset.filter(created_at__lt=end_exclusive)

    return queryset
