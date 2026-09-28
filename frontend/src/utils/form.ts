import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { ApiError } from "@/services/api";

/** Mostra os erros da API no formulário: cada campo no seu input; sem campo, num aviso. */
export function applyApiErrors<T extends FieldValues>(form: UseFormReturn<T>, error: unknown) {
  if (!(error instanceof ApiError)) throw error;
  const fields = Object.entries(error.fields);
  fields.forEach(([field, messages]) => form.setError(field as Path<T>, { message: messages.join(" ") }));
  if (!fields.length) toast.error(error.message);
}
