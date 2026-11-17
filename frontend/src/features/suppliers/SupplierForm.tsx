"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { useSaveSupplier, type Supplier } from "@/services/suppliers";
import { cnpjError, formatCnpj, normalizeCnpj } from "@/utils/cnpj";
import { applyApiErrors } from "@/utils/form";
import { formatPhone, phoneDigits } from "@/utils/phone";

// O Zod só confere o formato. "CNPJ já cadastrado" (inclusive de inativo) é regra do backend: a mensagem
// da API aparece no campo CNPJ (applyApiErrors). Limites: razao_social 200, telefone 20, e-mail 254, como no model.
const schema = z.object({
  razao_social: z
    .string()
    .trim()
    .min(1, "Informe a razão social.")
    .min(3, "A razão social deve ter pelo menos 3 caracteres.")
    .max(200, "A razão social deve ter no máximo 200 caracteres."),
  cnpj: z
    .string()
    .trim()
    .min(1, "Informe o CNPJ.")
    .superRefine((value, ctx) => {
      const message = value ? cnpjError(value) : null;
      if (message) ctx.addIssue({ code: "custom", message });
    }),
  telefone: z
    .string()
    .trim()
    .min(1, "Informe o telefone.")
    .max(20, "O telefone deve ter no máximo 20 caracteres.")
    .refine((value) => [10, 11].includes(phoneDigits(value).length), "Informe o telefone com DDD: (00) 0000-0000 ou (00) 00000-0000."),
  email: z
    .string()
    .trim()
    .min(1, "Informe o e-mail.")
    .max(254, "O e-mail deve ter no máximo 254 caracteres.")
    .pipe(z.email("Informe um e-mail válido.")),
});

type Values = z.infer<typeof schema>;

const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export function SupplierForm({ supplier, onDone }: { supplier?: Supplier; onDone: () => void }) {
  const save = useSaveSupplier();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      razao_social: supplier?.razao_social ?? "",
      cnpj: supplier ? formatCnpj(supplier.cnpj) : "",
      telefone: supplier?.telefone ?? "",
      email: supplier?.email ?? "",
    },
  });
  const { errors, isSubmitting } = form.formState;

  const cnpj = form.register("cnpj");
  const telefone = form.register("telefone");

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: supplier?.id, ...values, cnpj: normalizeCnpj(values.cnpj) });
      toast.success(supplier ? "Fornecedor alterado." : "Fornecedor cadastrado.");
      onDone();
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <Field id="razao_social" label="Razão social" autoComplete="off" maxLength={200} error={errors.razao_social?.message} {...form.register("razao_social")} />
      <Field
        id="cnpj"
        label="CNPJ"
        placeholder="00.000.000/0000-00"
        autoComplete="off"
        maxLength={18}
        error={errors.cnpj?.message}
        {...cnpj}
        onChange={(event) => {
          event.target.value = formatCnpj(event.target.value);
          return cnpj.onChange(event);
        }}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="telefone"
          label="Telefone"
          type="tel"
          inputMode="tel"
          placeholder="(00) 00000-0000"
          autoComplete="off"
          maxLength={20}
          error={errors.telefone?.message}
          {...telefone}
          onChange={(event) => {
            event.target.value = formatPhone(event.target.value);
            return telefone.onChange(event);
          }}
        />
        <Field id="email" label="E-mail" type="email" autoComplete="off" maxLength={254} error={errors.email?.message} {...form.register("email")} />
      </div>

      {supplier && (
        // Auditoria (RN05): só leitura, exatamente o que a API devolve; o front não altera esses dados.
        <dl className="grid gap-1 rounded-md bg-[#f8fafc] px-3 py-2 text-xs text-[#64748b]">
          <div className="flex gap-1">
            <dt className="font-medium">Criado em:</dt>
            <dd>{dateTime.format(new Date(supplier.created_at))}</dd>
          </div>
          <div className="flex gap-1">
            <dt className="font-medium">Alterado em:</dt>
            <dd>{dateTime.format(new Date(supplier.updated_at))}</dd>
          </div>
        </dl>
      )}

      <div className="flex justify-end gap-2">
        <Button type="submit" size="sm" disabled={isSubmitting}>
          {supplier ? "Salvar" : "Cadastrar"}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
