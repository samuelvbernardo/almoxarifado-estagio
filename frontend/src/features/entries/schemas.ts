import { z } from "zod";

import type { Unit } from "@/services/entries";

import { digitsOf, parseDate, priceError, quantityError, todayIso } from "./rules";

/**
 * Cabeçalho da nota fiscal. Todas as regras ficam num só `superRefine`, cada mensagem no seu campo, porque a
 * RN12 compara campos entre si (emissão ≤ entrada ≤ hoje). "Hoje" é lido a cada validação, não na carga da tela.
 * O Zod só confere o formato: nota repetida (RN10) e a garantia de datas no banco continuam sendo da API.
 */
export const headerSchema = z
  .object({ supplier: z.string(), series: z.string(), number: z.string(), issue_date: z.string(), entry_date: z.string() })
  .superRefine((values, ctx) => {
    const add = (path: keyof typeof values, message: string) => ctx.addIssue({ code: "custom", message, path: [path] });

    if (!values.supplier) add("supplier", "Selecione um fornecedor ativo da lista.");

    const series = values.series.trim();
    if (!series) add("series", "Informe a série da nota fiscal.");
    else if (!/^[0-9A-Z]{1,3}$/.test(series)) add("series", "Série inválida. Use de 1 a 3 letras ou números, por exemplo 001.");

    const number = values.number.trim();
    if (!number) add("number", "Informe o número da nota fiscal.");
    else if (!/^[\d.]+$/.test(number) || digitsOf(number).length > 9 || /^0+$/.test(digitsOf(number))) {
      add("number", "Número da NF inválido. Use de 1 a 9 números, por exemplo 000.142.981.");
    }

    const issue = parseDate(values.issue_date);
    const entry = parseDate(values.entry_date);
    if (!values.issue_date.trim()) add("issue_date", "Informe a data de emissão.");
    else if (!issue) add("issue_date", "Data de emissão inválida. Use o formato dd/mm/aaaa, por exemplo 24/03/2026.");
    if (!values.entry_date.trim()) add("entry_date", "Informe a data de entrada.");
    else if (!entry) add("entry_date", "Data de entrada inválida. Use o formato dd/mm/aaaa, por exemplo 26/03/2026.");

    const today = todayIso();
    if (issue && entry && issue > entry) {
      add("issue_date", "A data de emissão não pode ser posterior à data de entrada. Corrija a emissão ou a entrada.");
    }
    if (entry && entry > today) add("entry_date", "A data de entrada não pode ser posterior a hoje. Informe hoje ou uma data anterior.");
    if (issue && !entry && issue > today) add("issue_date", "A data de emissão não pode ser posterior a hoje.");
  });

export type HeaderValues = z.infer<typeof headerSchema>;
export const HEADER_FIELDS = ["supplier", "series", "number", "issue_date", "entry_date"] as const;
export const EMPTY_HEADER: HeaderValues = { supplier: "", series: "", number: "", issue_date: "", entry_date: "" };

/** Um item da entrada. A quantidade depende da unidade do material escolhido (RN13), por isso o schema recebe a unidade. */
const itemSchema = (unit?: Unit) =>
  z.object({ material: z.string(), quantity: z.string(), unit_price: z.string() }).superRefine((item, ctx) => {
    if (!item.material) ctx.addIssue({ code: "custom", message: "Selecione um material ativo da lista.", path: ["material"] });
    const quantity = quantityError(item.quantity, unit);
    if (quantity) ctx.addIssue({ code: "custom", message: quantity, path: ["quantity"] });
    const price = priceError(item.unit_price);
    if (price) ctx.addIssue({ code: "custom", message: price, path: ["unit_price"] });
  });

export type ItemField = "material" | "quantity" | "unit_price";
export type ItemErrors = Partial<Record<ItemField, string>>;

/** Erros de um item, por campo (vazio = item válido). */
export function validateItem(item: { material: string; quantity: string; unit_price: string }, unit?: Unit): ItemErrors {
  const result = itemSchema(unit).safeParse(item);
  const errors: ItemErrors = {};
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0] as ItemField;
      if (!errors[field]) errors[field] = issue.message;
    }
  }
  return errors;
}
