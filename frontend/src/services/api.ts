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
    // Quem já está no /login não recarrega: voltaria para a mesma página sem parar.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (window.location.pathname !== "/login") window.location.href = "/login";
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(response.status, body.message ?? "Erro inesperado. Tente de novo.", body.fields);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}
