"use client";

import { useQuery } from "@tanstack/react-query";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

/** Erro no formato único da API: {"message": "...", "fields": {"campo": ["..."]}}. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

function csrfToken() {
  return document.cookie.match(/(?:^|; )csrftoken=([^;]+)/)?.[1] ?? "";
}

/** Chama /api/v1{path}. Se o acesso expirou, renova uma vez; se não conseguir, volta para o login. */
export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken(), ...init.headers },
  });
  if (response.status === 401 && retry) {
    const refreshed = await fetch("/api/v1/auth/refresh/", { method: "POST" });
    if (refreshed.ok) return api<T>(path, init, false);
    // Recarrega de propósito: sair da sessão limpa todo o estado da tela.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login";
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(response.status, body.message ?? "Erro inesperado. Tente de novo.", body.fields);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** Mostra os erros da API no formulário: cada campo no seu input; sem campo, num aviso. */
export function applyApiErrors<T extends FieldValues>(form: UseFormReturn<T>, error: unknown) {
  if (!(error instanceof ApiError)) throw error;
  const fields = Object.entries(error.fields);
  fields.forEach(([field, messages]) => form.setError(field as Path<T>, { message: messages.join(" ") }));
  if (!fields.length) toast.error(error.message);
}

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
