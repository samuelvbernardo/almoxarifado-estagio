import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { components } from "@/types/api";

import * as source from "./adjustments.mock";

export { ADJUSTMENTS_MOCK } from "./adjustments.mock";

// ATENÇÃO: ainda não há endpoint de ajuste (a API do RF10 não foi entregue), então estes tipos são provisórios.
// O motivo já vem gerado (`AdjustmentReasonEnum`). Troque o resto por `components["schemas"][...]` quando
// `npm run types` os trouxer (regra do AGENTS.md).
export type AdjustmentReason = components["schemas"]["AdjustmentReasonEnum"];
/** Unidades de medida de `Materials.unidade` (apps/materials/enums.py). */
export type Unit = "UNID" | "KG" | "PCT" | "CX" | "LTS";

/** RN08: os seis motivos, na ordem do protótipo. */
export const REASON_OPTIONS: { value: AdjustmentReason; label: string }[] = [
  { value: "COUNT_DIFFERENCE", label: "Diferença de contagem" },
  { value: "INITIAL_BALANCE", label: "Saldo inicial" },
  { value: "LOSS", label: "Perda" },
  { value: "DAMAGE", label: "Avaria" },
  { value: "DONATION", label: "Doação" },
  { value: "OTHER", label: "Outro" },
];

/** Decimais seguem como texto com ponto, como a API do projeto os trata: "1.250", "12.50". */
export type AdjustmentMaterial = {
  id: number;
  codigo: string;
  descricao: string;
  localizacao: string;
  unidade: Unit;
  saldo_atual: string;
  custo_medio: string;
  is_active: boolean;
};
/** `quantity` é sinalizada: "5" é sobra (ajuste positivo) e "-3" é perda (ajuste negativo). */
export type AdjustmentItemInput = { material: number; quantity: string; unit_price?: string };
export type AdjustmentInput = { reason: AdjustmentReason; justification: string; items: AdjustmentItemInput[] };
export type AdjustmentCreated = { id: number };

/** Materiais ativos (RN07): só eles podem ser ajustados. */
export const useAdjustmentMaterials = () =>
  useQuery({
    queryKey: ["adjustment", "materials"],
    queryFn: async () => (await source.listMaterials()).filter((material) => material.is_active),
  });

/** Registra o ajuste inteiro de uma vez; a API grava tudo ou nada (RNF12). Depois, o saldo mostrado é recarregado. */
export function useCreateAdjustment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: AdjustmentInput) => source.createAdjustment(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["adjustment", "materials"] }),
  });
}
