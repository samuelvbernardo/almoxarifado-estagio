/**
 * Datas da posição de estoque. Dinheiro e datas são formatados por `features/consumption/format` (mesmo padrão dos
 * relatórios); aqui fica só o que é da posição: a data de hoje e a conferência da data digitada (formato, não regra
 * de negócio: o que existe naquela data quem sabe é a API).
 */

const two = (value: number) => String(value).padStart(2, "0");

/** Hoje, no formato AAAA-MM-DD (data do computador de quem usa). */
export const todayIso = (today = new Date()) =>
  `${today.getFullYear()}-${two(today.getMonth() + 1)}-${two(today.getDate())}`;

/** Mensagem de erro da data digitada, ou `undefined` se ela está boa. */
export function dateError(date: string, today = todayIso()): string | undefined {
  if (!date) return "Informe a data da posição.";
  if (date > today) return "A data não pode ser futura.";
  return undefined;
}

/** "Material" bate com a busca pelo código ou pela descrição, sem diferenciar maiúsculas nem acentos. */
export function matchesSearch(item: { codigo: string; descricao: string }, search: string): boolean {
  const fold = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const term = fold(search.trim());
  return term === "" || fold(item.codigo).includes(term) || fold(item.descricao).includes(term);
}
