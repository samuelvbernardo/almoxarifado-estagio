import re
from django.core.exceptions import ValidationError


def normalizar_cnpj(valor: str) -> str:
    """Tira a pontuação, deixa em maiúsculo e mantém letras e números (CNPJ alfanumérico)."""
    return re.sub(r"[^0-9A-Z]", "", (valor or "").upper())


def _calcular_digito(base: str) -> int:
    pesos = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2][-len(base):]
    soma = sum((ord(c) - 48) * p for c, p in zip(base, pesos))
    resto = soma % 11
    return 0 if resto < 2 else 11 - resto


def validar_cnpj(valor: str):
    cnpj = normalizar_cnpj(valor)

    if len(cnpj) == 11:
        raise ValidationError("CPF não é aceito: o fornecedor deve ser pessoa jurídica (CNPJ).")
    if not re.fullmatch(r"[0-9A-Z]{12}[0-9]{2}", cnpj):
        raise ValidationError("CNPJ inválido: formato incorreto.")
    if cnpj == cnpj[0] * 14:
        raise ValidationError("CNPJ inválido.")

    d1 = _calcular_digito(cnpj[:12])
    d2 = _calcular_digito(cnpj[:12] + str(d1))
    if cnpj[12:] != f"{d1}{d2}":
        raise ValidationError("CNPJ inválido: dígito verificador incorreto.")