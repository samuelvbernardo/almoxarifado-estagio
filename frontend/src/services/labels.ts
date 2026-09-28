import { useQuery } from "@tanstack/react-query";

import { api } from "./api";

type Options = { actions?: { POST?: Record<string, { label: string }> } };

/** Nomes dos campos em português, vindos do OPTIONS da API (verbose_name do model). Uso: label("name"). */
export function useLabels(path: string) {
  const { data } = useQuery({
    queryKey: ["labels", path],
    queryFn: () => api<Options>(path, { method: "OPTIONS" }),
    staleTime: Infinity,
  });
  return (field: string) => data?.actions?.POST?.[field]?.label ?? "";
}
