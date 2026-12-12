import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { Unit } from "@/features/stock/quantity";

import * as source from "./consumption.mock";

export { CONSUMPTION_MOCK } from "./consumption.mock";

// ATENÇÃO: a API do relatório de consumo por setor (RF14) ainda não existe, então não há tipo gerado para ela.
// Os tipos abaixo são uma SUPOSIÇÃO do formato, escrita à mão. Troque por `components["schemas"][...]` quando
// `npm run types` trouxer o tipo real. Quantidades e valores chegam como texto decimal, como no resto da API.

export type ConsumptionItem = {
  material: number;
  codigo: string;
  descricao: string;
  unidade: Unit;
  /** Soma das quantidades retiradas no período (ex.: "55.000"). */
  quantidade: string;
  /** Soma de quantidade × custo de cada saída, no momento em que ela foi registrada (RN09). Ex.: "1574.50". */
  valor: string;
};

export type ConsumptionSector = {
  setor: number;
  setor_nome: string;
  saidas: number;
  valor_total: string;
  /** Parte deste setor no valor total do período, com uma casa decimal (ex.: "68.0"). */
  percentual: string;
  itens: ConsumptionItem[];
};

export type ConsumptionReport = {
  inicio: string;
  fim: string;
  valor_total: string;
  saidas: number;
  materiais: number;
  /** Do maior para o menor valor. Setores sem saída no período não aparecem. */
  setores: ConsumptionSector[];
};

/** `inicio` e `fim` no formato AAAA-MM-DD (inclusive); `setor` vazio = todos. */
export type ConsumptionFilters = { inicio: string; fim: string; setor: string };
export type ConsumptionSectorOption = { id: number; name: string };

/** Consumo do período. Os valores e os percentuais vêm prontos da API: a tela não recalcula nada. */
export const useConsumption = (filters: ConsumptionFilters, enabled: boolean) =>
  useQuery({
    queryKey: ["consumption", filters],
    queryFn: () => source.getReport(filters),
    enabled,
    placeholderData: keepPreviousData, // mantém o relatório na tela enquanto o novo chega
  });

export const useConsumptionSectors = () =>
  useQuery({ queryKey: ["consumption", "sectors"], queryFn: () => source.listSectors() });
