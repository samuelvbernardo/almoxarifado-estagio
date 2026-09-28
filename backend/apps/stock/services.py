"""Núcleo de estoque (cartão E2): a única porta para gravar movimentação.

Numa transaction.atomic(): trava o material com select_for_update(), valida o saldo (RN02),
grava a movimentação e atualiza saldo e custo médio do material (RN01, RN09).
Entrada (RF07), saída (RF08) e ajuste (RF10) chamam este service; nenhum outro código mexe no saldo.
"""
