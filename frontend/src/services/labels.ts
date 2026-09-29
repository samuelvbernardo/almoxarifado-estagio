import { useQuery } from "@tanstack/react-query";

import { api } from "./api";

type Options = { labels?: Record<string, string> };

/**
 * Nomes dos campos em português, vindos do OPTIONS da API (verbose_name do model; LabelsMetadata no backend).
 * Funciona também em telas só de leitura. Uso: label("name").
 */
export function useLabels(path: string) {
  const { data } = useQuery({
    queryKey: ["labels", path],
    queryFn: () => api<Options>(path, { method: "OPTIONS" }),
    staleTime: Infinity,
  });
  return (field: string) => data?.labels?.[field] ?? "";
}
