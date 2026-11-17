import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "./api";
import type { components } from "@/types/api";

export type Sector = components["schemas"]["Sector"];
type SectorPage = components["schemas"]["PaginatedSectorList"];
type SectorInput = components["schemas"]["SectorRequest"] & { id?: number };

export const SECTORS_URL = "/sectors/";

export function useSectors(filters: { search: string; is_active: string; page: number }) {
  const query = new URLSearchParams({ ...filters, page: String(filters.page) });
  return useQuery({
    queryKey: ["sectors", filters],
    queryFn: () => api<SectorPage>(`${SECTORS_URL}?${query}`),
  });
}

export function useSaveSector() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: SectorInput) =>
      api<Sector>(id ? `${SECTORS_URL}${id}/` : SECTORS_URL, {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sectors"] }),
  });
}


export function useSetSectorActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      active
        ? api(`${SECTORS_URL}${id}/reactivate/`, { method: "POST" })
        : api(`${SECTORS_URL}${id}/`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sectors"] }),
  });
}
