/**
 * Exibição dos números e das datas do relatório de consumo. Valores e percentuais vêm prontos da API:
 * aqui só se formata o texto e se confere o período digitado (formato, não regra de negócio).
 */

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** "14075.30" → "R$ 14.075,30"; "0" → "R$ 0,00". Sem conta em ponto flutuante. */
export function formatMoney(value: string): string {
  const [integer, fraction = ""] = value.trim().split(".");
  const whole = integer.replace(/^0+(?=\d)/, "") || "0";
  return `R$ ${group(whole)},${fraction.padEnd(2, "0").slice(0, 2)}`;
}

/** "68.0" → "68,0%". */
export const formatPercent = (value: string) => `${value.replace(".", ",")}%`;

/** "2026-11-30" → "30/11/2026". Vazio fica vazio. */
export function formatDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
}

const two = (value: number) => String(value).padStart(2, "0");
const toIso = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** Do dia 1º do mês de hoje até hoje (data do computador de quem usa). */
export function currentMonthRange(today = new Date()): { inicio: string; fim: string } {
  return { inicio: toIso(new Date(today.getFullYear(), today.getMonth(), 1)), fim: toIso(today) };
}

export type PeriodErrors = { inicio?: string; fim?: string };

/** Confere o período digitado. Só formato e ordem; o que existe no período quem sabe é a API. */
export function periodErrors(inicio: string, fim: string): PeriodErrors {
  const errors: PeriodErrors = {};
  if (!inicio) errors.inicio = "Informe a data inicial.";
  if (!fim) errors.fim = "Informe a data final.";
  if (inicio && fim && fim < inicio) errors.fim = "A data final não pode ser anterior à data inicial.";
  return errors;
}
