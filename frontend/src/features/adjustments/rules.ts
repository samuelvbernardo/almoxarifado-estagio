/**
 * Regras de formato do ajuste de estoque, sem React. O front só confere o formato; saldo negativo (RN02), custo
 * médio (RN09) e a regra do material são do backend.
 */

import type { Unit } from "@/services/adjustments";

/** RN13: nestas unidades a quantidade só pode ser número inteiro; em KG e LTS, até 3 casas decimais. */
const INTEGER_UNITS: Unit[] = ["UNID", "PCT", "CX"];
export const isIntegerUnit = (unit: Unit) => INTEGER_UNITS.includes(unit);

export const JUSTIFICATION_MIN = 10; // RN08
const QUANTITY_MAX_INTEGER_DIGITS = 9; // numeric(12, 3), como Material.saldo_atual
const PRICE_MAX_INTEGER_DIGITS = 10;

const QUANTITY = /^[+-]?\d+([.,]\d+)?$/;
const PRICE = /^\d+([.,]\d+)?$/;
const ZEROS = /^0*$/;

/** "-1,250" ou "+1.250" → [sinal, "1", "250"]. A vírgula é o separador decimal; milhar não é aceito. */
function split(text: string): [string, string, string] {
  const raw = text.trim();
  const sign = raw.startsWith("-") ? "-" : "+";
  const [integer, fraction = ""] = raw.replace(/^[+-]/, "").replace(",", ".").split(".");
  return [sign, integer, fraction];
}

/** Ajuste negativo (perda): a quantidade começa com "-". */
export const isNegative = (text: string) => text.trim().startsWith("-");

export function quantityError(text: string, unit: Unit): string | null {
  const raw = text.trim();
  if (!raw) return "Informe a quantidade. Use + para sobra e - para perda, por exemplo -3.";
  if (!QUANTITY.test(raw))
    return "Quantidade inválida. Use só números e vírgula, com + ou - na frente, por exemplo -1,5.";
  const [, integer, fraction] = split(raw);
  if (ZEROS.test(integer) && ZEROS.test(fraction)) return "A quantidade do ajuste não pode ser zero.";
  if (integer.replace(/^0+/, "").length > QUANTITY_MAX_INTEGER_DIGITS)
    return "Quantidade acima do máximo de 999.999.999,999.";
  if (isIntegerUnit(unit) && !ZEROS.test(fraction))
    return `Material em ${unit} aceita só números inteiros. Remova as casas decimais.`;
  if (!isIntegerUnit(unit) && fraction.length > 3)
    return `Material em ${unit} aceita até 3 casas decimais, por exemplo 1,250.`;
  return null;
}

export function priceError(text: string): string | null {
  const raw = text.trim();
  if (!raw) return "Informe o valor unitário.";
  if (raw.startsWith("-")) return "O valor unitário não pode ser negativo.";
  if (!PRICE.test(raw)) return "Valor unitário inválido. Use só números e vírgula, por exemplo 12,50.";
  const [, integer, fraction] = split(raw);
  if (fraction.length > 2) return "O valor unitário aceita até 2 casas decimais, por exemplo 12,50.";
  if (integer.replace(/^0+/, "").length > PRICE_MAX_INTEGER_DIGITS)
    return "Valor unitário acima do máximo de 9.999.999.999,99.";
  if (ZEROS.test(integer) && ZEROS.test(fraction)) return "O valor unitário deve ser maior que zero.";
  return null;
}

/** Texto digitado → decimal sinalizado com ponto, como a API recebe ("-1,5" → "-1.5", "+5" → "5"). Só depois de validar. */
export function toApiQuantity(text: string, unit: Unit): string {
  const [sign, integer, fraction] = split(text);
  const whole = integer.replace(/^0+(?=\d)/, "");
  const number = isIntegerUnit(unit) || !fraction ? whole : `${whole}.${fraction}`;
  return sign === "-" ? `-${number}` : number;
}

export function toApiPrice(text: string): string {
  const [, integer, fraction] = split(text);
  return `${integer.replace(/^0+(?=\d)/, "")}.${fraction.padEnd(2, "0")}`;
}

// ---- Totais em centavos (inteiros), para não somar decimal em ponto flutuante. Só conferência visual. ----

const scaled = (integer: string, fraction: string, decimals: number) =>
  BigInt(integer + fraction.padEnd(decimals, "0").slice(0, decimals));

/** Impacto da linha em centavos, com sinal: quantidade × valor (texto digitado ou custo da API com ponto). */
export function impactCents(quantity: string, price: string): bigint {
  const [sign, qInteger, qFraction] = split(quantity);
  const [, pInteger, pFraction] = split(price);
  const product = scaled(qInteger, qFraction, 3) * scaled(pInteger, pFraction, 4); // unidade: 1e-7
  const cents = (product + BigInt(50000)) / BigInt(100000);
  return sign === "-" ? -cents : cents;
}

/** Centavos com sinal → "1.234,50" (o sinal vai à frente quando negativo). */
export function formatCents(cents: bigint): string {
  const negative = cents < BigInt(0);
  const digits = (negative ? -cents : cents).toString().padStart(3, "0");
  const text = `${digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${digits.slice(-2)}`;
  return negative ? `-${text}` : text;
}

/** Custo vindo da API ("8.5000") → texto do campo ("8,50"). */
export function priceToField(cost: string): string {
  const [integer, fraction = ""] = cost.split(".");
  return ZEROS.test(integer) && ZEROS.test(fraction)
    ? ""
    : `${integer}.${fraction.padEnd(2, "0").slice(0, 2)}`.replace(".", ",");
}

/** Remove acentos e caixa, para a busca por código ou descrição. */
export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
