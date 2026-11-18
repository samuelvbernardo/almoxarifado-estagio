import { useMutation, useQuery } from "@tanstack/react-query";

import * as source from "./entries.mock";

export { ENTRIES_MOCK } from "./entries.mock";

// ATENÇÃO: ainda não há tipos gerados para a entrada (a API de entrada não existe). Estes tipos são provisórios
// e devem ser trocados por `components["schemas"][...]` quando `npm run types` os trouxer (regra do AGENTS.md).
/** Unidades de medida de `Materials.unidade` (apps/materials/enums.py). */
export type Unit = "UNID" | "KG" | "PCT" | "CX" | "LTS";
export type EntrySupplier = { id: number; razao_social: string; cnpj: string; is_active: boolean };
export type EntryMaterial = { id: number; codigo: string; descricao: string; unidade: Unit; is_active: boolean };
/** Decimais seguem como texto com ponto, como a API do projeto os trata: "1.250", "12.50". */
export type EntryItemInput = { material: number; quantity: string; unit_price: string };
export type EntryInput = {
  supplier: number;
  series: string;
  number: string;
  issue_date: string; // aaaa-mm-dd
  entry_date: string; // aaaa-mm-dd
  items: EntryItemInput[];
};
export type EntryCreated = EntryInput & { id: number };

/** Fornecedores ativos (RN05): só eles podem ser escolhidos. */
export const useEntrySuppliers = () =>
  useQuery({
    queryKey: ["entry", "suppliers"],
    queryFn: async () => (await source.listSuppliers()).filter((supplier) => supplier.is_active),
  });

/** Materiais ativos (RN07): só eles podem ser escolhidos. */
export const useEntryMaterials = () =>
  useQuery({
    queryKey: ["entry", "materials"],
    queryFn: async () => (await source.listMaterials()).filter((material) => material.is_active),
  });

/** Registra a entrada inteira de uma vez; a API grava tudo ou nada (RNF12). */
export const useCreateEntry = () => useMutation({ mutationFn: (data: EntryInput) => source.createEntry(data) });
