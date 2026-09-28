"""Núcleo de estoque (cartão E2a): a única porta para gravar movimentação.

Numa transaction.atomic(): trava o material com select_for_update(), valida o saldo (RN02),
grava a movimentação e atualiza saldo e custo médio do material (RN01, RN11).
Entrada (RF07), atendimento (RF10) e ajuste (RF12) chamam este service; nenhum outro código mexe no saldo.
"""
