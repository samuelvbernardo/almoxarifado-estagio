"""Movimentações de estoque (RN01-RN04, RN12).

- StockMovement: cada entrada, saída ou ajuste de um material, com saldo e custo médio depois dela.
- StockEntry: o cabeçalho da nota fiscal (RF07, RN10); os itens são as movimentações de entrada.
- StockExit: a saída para um setor (RF08), com comprovante (RF09, RN14); os itens são as movimentações de saída.

Nada aqui é apagado nem editado (RN03). Quem grava é o núcleo em services.py.
"""
