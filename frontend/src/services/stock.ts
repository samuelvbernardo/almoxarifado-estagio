import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { Unit } from "@/features/stock/quantity";

import * as source from "./stock.mock";

export { BALANCE_MOCK, PAGE_SIZE } from "./stock.mock";

// ATENÇÃO: a API de consulta de saldo (RF11) ainda não existe, então não há tipo gerado para ela. A linha abaixo
// reaproveita os campos que o tipo gerado `Materials` já tem e acrescenta só o que a tela precisa a mais
// (`categoria_nome`). Troque por `components["schemas"][...]` quando `npm run types` trouxer o tipo real.

type Material = {
  id: number;
  codigo: string;
  descricao: string;
  categoria: number;
  unidade: Unit;
  saldo_atual: string;
  estoque_minimo: string;
  localizacao: string;
};

export type BalanceRow = Pick<Material, "id" | "codigo" | "descricao" | "categoria" | "unidade" | "saldo_atual" | "estoque_minimo" | "localizacao"> & {
  categoria_nome: string;
};
/** Mesmo formato de página do DRF (`count`, `next`, `previous`, `results`). */
export type BalancePage = { count: number; next: string | null; previous: string | null; results: BalanceRow[] };
export type BalanceCategory = { id: number; name: string };
export type BalanceFilters = { search: string; categoria: string; page: number };

/** Saldo atual por material. O saldo vem pronto da API (RN01): a tela não recalcula nada. */
export const useBalance = (filters: BalanceFilters) =>
  useQuery({
    queryKey: ["stock-balance", filters],
    queryFn: () => source.listBalance(filters),
    placeholderData: keepPreviousData, // mantém a lista na tela enquanto a nova busca chega
  });

export const useBalanceCategories = () =>
  useQuery({ queryKey: ["stock-balance", "categories"], queryFn: () => source.listCategories() });
