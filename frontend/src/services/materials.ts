import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "./api";
import { CATEGORIES_URL, type Category } from "./categories";
import type { components } from "@/types/api";

export type Material = components["schemas"]["Materials"];
export type Unit = Material["unidade"];
type MaterialPage = components["schemas"]["PaginatedMaterialsList"];
type CategoryPage = components["schemas"]["PaginatedCategoryList"];
type MaterialInput = components["schemas"]["MaterialsRequest"] & { id?: number };

export const MATERIALS_URL = "/materials/";
/** Tamanho da página da API (PAGE_SIZE do DRF). */
export const PAGE_SIZE = 20;

/** Unidades de medida (RF05). KG e LTS aceitam até 3 casas decimais; as demais, só inteiro (RN13). */
export const UNIT_OPTIONS: { value: Unit; label: string }[] = [
  { value: "UNID", label: "Unidade (UNID)" },
  { value: "PCT", label: "Pacote (PCT)" },
  { value: "CX", label: "Caixa (CX)" },
  { value: "KG", label: "Quilograma (KG)" },
  { value: "LTS", label: "Litros (LTS)" },
];

export function useMaterials(filters: { search: string; is_active: string; page: number }) {
  const query = new URLSearchParams({ ...filters, page: String(filters.page) });
  return useQuery({
    queryKey: ["materials", filters],
    queryFn: () => api<MaterialPage>(`${MATERIALS_URL}?${query}`),
    placeholderData: keepPreviousData, // mantém a lista na tela enquanto a nova busca chega
  });
}

export function useSaveMaterial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: MaterialInput) =>
      api<Material>(id ? `${MATERIALS_URL}${id}/` : MATERIALS_URL, {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["materials"] }),
  });
}

/** Inativar = DELETE (soft delete); reativar = POST .../reactivate/ (RN05). */
export function useSetMaterialActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      active
        ? api(`${MATERIALS_URL}${id}/reactivate/`, { method: "POST" })
        : api(`${MATERIALS_URL}${id}/`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["materials"] }),
  });
}

/** A API de categorias é paginada; aqui percorre todas as páginas, porque a escolha e o nome precisam da lista inteira. */
async function listAllCategories(isActive: boolean) {
  const all: Category[] = [];
  for (let page = 1; ; page++) {
    const data = await api<CategoryPage>(`${CATEGORIES_URL}?is_active=${isActive}&page=${page}`);
    all.push(...data.results);
    if (!data.next) return all;
  }
}

/** Categorias ativas: só elas podem ser escolhidas no cadastro de material (RN05). */
export const useActiveCategories = () =>
  useQuery({ queryKey: ["categories", "all", true], queryFn: () => listAllCategories(true) });

/** Categorias inativas: só servem para mostrar o nome de um material que ficou com categoria inativada. */
export const useInactiveCategories = () =>
  useQuery({ queryKey: ["categories", "all", false], queryFn: () => listAllCategories(false) });
