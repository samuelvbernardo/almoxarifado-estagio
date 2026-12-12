import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { Unit } from "@/features/stock/quantity";

import * as source from "./position.mock";

export { POSITION_MOCK } from "./position.mock";

// ATENÇÃO: a API da posição de estoque (RF15) ainda não existe, então não há tipo gerado para ela.
// Os tipos abaixo são uma SUPOSIÇÃO do formato, escrita à mão. Troque por `components["schemas"][...]` quando
// `npm run types` trouxer o tipo real. Quantidades e valores chegam como texto decimal, como no resto da API.

export type PositionItem = {
  material: number;
  codigo: string;
  descricao: string;
  unidade: Unit;
  /** Saldo no fim do dia escolhido (ex.: "260.000"). Pode ser "0.000". */
  saldo: string;
  /** Custo médio do material naquela data (RN09). Ex.: "27.64". */
  custo_medio: string;
  /** saldo × custo médio. Ex.: "7186.40". */
  valor: string;
};

export type PositionReport = {
  data: string;
  /** Soma do valor de todos os materiais. */
  valor_total: string;
  materiais: number;
  sem_saldo: number;
  /** Só materiais que já existiam na data (já tinham algum lançamento). Em ordem de código. */
  itens: PositionItem[];
};

/** `data` no formato AAAA-MM-DD; a posição é a do fim desse dia (RN12). */
export type PositionFilters = { data: string };

/** Posição do estoque em uma data. Saldos, custos e valores vêm prontos da API: a tela não recalcula nada. */
export const usePosition = (filters: PositionFilters, enabled: boolean) =>
  useQuery({
    queryKey: ["position", filters],
    queryFn: () => source.getPosition(filters),
    enabled,
    placeholderData: keepPreviousData, // mantém o relatório na tela enquanto o novo chega
  });
