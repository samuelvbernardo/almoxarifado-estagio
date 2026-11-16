import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "./api";
import type { components, operations } from "@/types/api";

export type Supplier = components["schemas"]["Supplier"];
type SupplierPage = components["schemas"]["PaginatedSupplierList"];
type SupplierInput = components["schemas"]["SupplierRequest"] & { id?: number };
export type SupplierStatus = NonNullable<NonNullable<operations["v1_Suppliers_list"]["parameters"]["query"]>["status"]>;

// A rota do backend é registrada com S maiúsculo (apps/suppliers/api/v1/router.py).
export const SUPPLIERS_URL = "/Suppliers/";

/**
 * Lista os fornecedores da situação escolhida (`?status=ativos|inativos`).
 * A API não tem busca, então a tela busca todas as páginas (`?page=`, 20 por vez) e filtra o texto no navegador.
 */
export function useSuppliers(status: SupplierStatus) {
  return useQuery({
    queryKey: ["suppliers", status],
    queryFn: async () => {
      const suppliers: Supplier[] = [];
      for (let page = 1; ; page++) {
        const data = await api<SupplierPage>(`${SUPPLIERS_URL}?${new URLSearchParams({ status, page: String(page) })}`);
        suppliers.push(...data.results);
        if (!data.next) return suppliers;
      }
    },
  });
}

export function useSaveSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: SupplierInput) =>
      api<Supplier>(id ? `${SUPPLIERS_URL}${id}/` : SUPPLIERS_URL, {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
  });
}

/** Inativar = POST .../inativar/; reativar = POST .../reativar/. Fornecedor nunca é excluído (RN05). */
export function useSetSupplierActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      api<Supplier>(`${SUPPLIERS_URL}${id}/${active ? "reativar" : "inativar"}/`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
  });
}
