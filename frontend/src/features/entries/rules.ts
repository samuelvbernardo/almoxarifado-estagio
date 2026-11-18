/**
 * Regras de formato da entrada de material, sem React e sem Zod (os schemas ficam em schemas.ts).
 * O front só confere o formato; saldo, custo médio e nota duplicada são do backend (RN01, RN09, RN10).
 */

import type { Unit } from "@/services/entries";

/** RN13: nestas unidades a quantidade só pode ser número inteiro; em KG e LTS, até 3 casas decimais. */
const INTEGER_UNITS: Unit[] = ["UNID", "PCT", "CX"];
export const isIntegerUnit = (unit: Unit) => INTEGER_UNITS.includes(unit);

export const QUANTITY_MAX_INTEGER_DIGITS = 9; // numeric(12, 3), como Material.saldo_atual
export const PRICE_MAX_INTEGER_DIGITS = 10; // dinheiro (12, 2), como no AGENTS.md

const ZEROS = /^0*$/;
const DECIMAL = /^\d+([.,]\d+)?$/;

/** "1,250" ou "1.250" → ["1", "250"]. A vírgula é o separador decimal; milhar não é aceito. */
function splitDecimal(text: string): [string, string] {
  const [integer, fraction = ""] = text.trim().replace(",", ".").split(".");
  return [integer, fraction];
}

export const QUANTITY_GREATER_THAN_ZERO = "Campo Quantidade deve ser maior que 0";

export function quantityError(text: string, unit?: Unit): string | null {
  const raw = text.trim();
  if (!raw) return "Informe a quantidade.";
  if (raw.startsWith("-")) return QUANTITY_GREATER_THAN_ZERO;
  if (!DECIMAL.test(raw)) return "Quantidade inválida. Use apenas números e vírgula, por exemplo 1,250.";
  const [integer, fraction] = splitDecimal(raw);
  if (ZEROS.test(integer) && ZEROS.test(fraction)) return QUANTITY_GREATER_THAN_ZERO;
  if (integer.replace(/^0+/, "").length > QUANTITY_MAX_INTEGER_DIGITS) return "Quantidade acima do máximo de 999.999.999,999.";
  if (unit && isIntegerUnit(unit) && !ZEROS.test(fraction)) {
    return `Material em ${unit} aceita só números inteiros. Remova as casas decimais.`;
  }
  if (unit && !isIntegerUnit(unit) && fraction.length > 3) {
    return `Material em ${unit} aceita até 3 casas decimais, por exemplo 1,250.`;
  }
  return null;
}

export function priceError(text: string): string | null {
  const raw = text.trim();
  if (!raw) return "Informe o valor unitário.";
  if (raw.startsWith("-")) return "O valor unitário não pode ser negativo.";
  if (!DECIMAL.test(raw)) return "Valor unitário inválido. Use apenas números e vírgula, por exemplo 12,50.";
  const [integer, fraction] = splitDecimal(raw);
  if (fraction.length > 2) return "O valor unitário aceita até 2 casas decimais, por exemplo 12,50.";
  if (integer.replace(/^0+/, "").length > PRICE_MAX_INTEGER_DIGITS) return "Valor unitário acima do máximo de 9.999.999.999,99.";
  return null;
}

/** Texto digitado → decimal com ponto, como a API recebe ("1,250" → "1.250"). Só use depois de validar. */
export function toApiQuantity(text: string, unit: Unit): string {
  const [integer, fraction] = splitDecimal(text);
  const whole = integer.replace(/^0+(?=\d)/, "");
  return isIntegerUnit(unit) ? whole : fraction ? `${whole}.${fraction}` : whole;
}

export function toApiPrice(text: string): string {
  const [integer, fraction] = splitDecimal(text);
  return `${integer.replace(/^0+(?=\d)/, "")}.${fraction.padEnd(2, "0")}`;
}

// ---- Totais em centavos (inteiros), para não somar decimal em ponto flutuante. Só conferência visual. ----

function scaled(text: string, decimals: number): bigint {
  const [integer, fraction] = splitDecimal(text);
  return BigInt(integer + fraction.padEnd(decimals, "0").slice(0, decimals));
}

/** Total da linha em centavos (quantidade × valor unitário), ou null se algum dos dois não for válido. */
export function lineTotalCents(quantity: string, price: string, unit?: Unit): bigint | null {
  if (quantityError(quantity, unit) || priceError(price)) return null;
  return (scaled(quantity, 3) * scaled(price, 2) + BigInt(500)) / BigInt(1000);
}

export function formatCents(cents: bigint): string {
  const digits = cents.toString().padStart(3, "0");
  return `${digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${digits.slice(-2)}`;
}

// ---- Máscaras e datas ----

export const digitsOf = (text: string) => text.replace(/\D/g, "");

/** 14 caracteres → 00.000.000/0000-00 (a API devolve o CNPJ sem máscara). */
export function maskCnpj(cnpj: string) {
  return cnpj.length === 14 ? `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12)}` : cnpj;
}

/** Número da NF com até 9 dígitos, agrupado como no protótipo: 000.142.981. */
export function maskInvoiceNumber(text: string) {
  return digitsOf(text).slice(0, 9).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export const normalizeSeries = (text: string) => text.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 3);

/** dd/mm/aaaa enquanto a pessoa digita. */
export function maskDate(text: string) {
  const digits = digitsOf(text).slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join("/");
}

/** "17/11/2026" → "2026-11-17"; null se não for uma data real. */
export function parseDate(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real && year >= 1900 ? `${match[3]}-${match[2]}-${match[1]}` : null;
}

/** Data de hoje (ISO) no fuso do almoxarifado, o mesmo do backend (America/Sao_Paulo). */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export const isoToBr = (iso: string) => iso.split("-").reverse().join("/");

// ---- Exibição de valores já validados ----

/** "34,5" → "34,50"; "1234" → "1.234,00". */
export const formatPrice = (text: string) => formatCents(BigInt(toApiPrice(text).replace(".", "")));

/** "1.250" → "1,250"; em UNID, PCT e CX "5,0" → "5". */
export const formatQuantity = (text: string, unit: Unit) => toApiQuantity(text, unit).replace(".", ",");
