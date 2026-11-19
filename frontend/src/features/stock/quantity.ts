/**
 * Exibição dos números da consulta de saldo. O saldo vem pronto da API (RN01): aqui só se formata o texto e se
 * compara o saldo com o estoque mínimo, ambos valores da API. Nenhum saldo é calculado nem alterado no front.
 */

export type Unit = "UNID" | "PCT" | "CX" | "KG" | "LTS";

/** RN13: nestas unidades só existe número inteiro; KG e LTS têm até 3 casas decimais. */
const INTEGER_UNITS: Unit[] = ["UNID", "PCT", "CX"];

function split(value: string): [string, string] {
  const [integer, fraction = ""] = value.trim().split(".");
  return [integer.replace(/^0+(?=\d)/, "") || "0", fraction];
}

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** "8.000" + CX → "08"; "110.000" → "110"; "1250.500" + KG → "1.250,500"; "8.500" + KG → "08,500". */
export function formatQuantity(value: string, unit: Unit): string {
  const [integer, fraction] = split(value);
  const whole = group(integer.padStart(2, "0"));
  if (INTEGER_UNITS.includes(unit)) {
    const extra = fraction.replace(/0+$/, "");
    return extra ? `${whole},${extra}` : whole;
  }
  return `${whole},${fraction.padEnd(3, "0").slice(0, 3)}`;
}

const toMilli = (value: string) => {
  const [integer, fraction] = split(value);
  return BigInt(integer + fraction.padEnd(3, "0").slice(0, 3));
};

/** Aviso "Abaixo do mínimo": só existe se o material tem estoque mínimo e o saldo da API é menor que ele. */
export function isBelowMinimum(balance: string, minimum: string): boolean {
  const min = toMilli(minimum);
  return min > BigInt(0) && toMilli(balance) < min;
}

export const formatCount = (value: number) => new Intl.NumberFormat("pt-BR").format(value);

/** Números da paginação como no protótipo: 1 2 3 … 237. "gap" vira reticências. */
export function pageItems(current: number, total: number): (number | "gap")[] {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const shown = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 2) [2, 3].forEach((page) => shown.add(page));
  if (current >= total - 1) [total - 2, total - 1].forEach((page) => shown.add(page));
  const pages = [...shown].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const items: (number | "gap")[] = [];
  pages.forEach((page, index) => {
    const previous = pages[index - 1];
    if (previous !== undefined && page - previous === 2) items.push(previous + 1); // um só número no buraco: mostra o número
    else if (previous !== undefined && page - previous > 2) items.push("gap");
    items.push(page);
  });
  return items;
}
