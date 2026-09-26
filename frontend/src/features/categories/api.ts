import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import type { components } from "@/types/api";

export type Category = components["schemas"]["Category"];
type CategoryPage = components["schemas"]["PaginatedCategoryList"];
type CategoryInput = components["schemas"]["CategoryRequest"] & { id?: number };

export const CATEGORIES_URL = "/categories/";

export function useCategories(filters: { search: string; is_active: string; page: number }) {
  const query = new URLSearchParams({ ...filters, page: String(filters.page) });
  return useQuery({
    queryKey: ["categories", filters],
    queryFn: () => api<CategoryPage>(`${CATEGORIES_URL}?${query}`),
  });
}

export function useSaveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: CategoryInput) =>
      api<Category>(id ? `${CATEGORIES_URL}${id}/` : CATEGORIES_URL, {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["categories"] }),
  });
}

/** Inativar = DELETE (soft delete); reativar = POST .../reactivate/ (RN05). */
export function useSetCategoryActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      active
        ? api(`${CATEGORIES_URL}${id}/reactivate/`, { method: "POST" })
        : api(`${CATEGORIES_URL}${id}/`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["categories"] }),
  });
}
