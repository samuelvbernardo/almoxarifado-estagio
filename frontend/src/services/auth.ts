import { useQuery } from "@tanstack/react-query";

import { api } from "./api";
import type { components } from "@/types/api";

export type Me = components["schemas"]["Me"];
export type Profile = components["schemas"]["ProfileEnum"];

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/auth/me/") });

export const login = (data: components["schemas"]["LoginRequest"]) =>
  api<Me>("/auth/login/", { method: "POST", body: JSON.stringify(data) });

export const logout = () => api<void>("/auth/logout/", { method: "POST" });

/** Troca a própria senha. O backend encerra as outras sessões e mantém esta (RF01). */
export const changePassword = (data: components["schemas"]["PasswordRequest"]) =>
  api<void>("/auth/password/", { method: "POST", body: JSON.stringify(data) });
