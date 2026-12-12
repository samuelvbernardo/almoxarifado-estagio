"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, KeyRound, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { changePassword } from "@/services/auth";
import { applyApiErrors } from "@/utils/form";

// O Zod só confere o formato. A senha atual e a regra da senha forte (RNF14) são do backend,
// que devolve a mensagem de cada campo; só a confirmação, que a API não recebe, é conferida aqui.
const schema = z
  .object({
    current_password: z.string().min(1, "Informe a senha atual."),
    new_password: z.string().min(1, "Informe a nova senha."),
    confirm_password: z.string().min(1, "Repita a nova senha."),
  })
  .refine((values) => values.new_password === values.confirm_password, {
    path: ["confirm_password"],
    message: "A confirmação precisa ser igual à nova senha.",
  });

const RULES = [
  "Mínimo de 8 caracteres",
  "Letra maiúscula e minúscula",
  "Pelo menos 1 número (0-9)",
  "Caractere especial (@, #, $, %, etc.)",
];

export function ChangePasswordPage() {
  const router = useRouter();
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { current_password: "", new_password: "", confirm_password: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ current_password, new_password }) => {
    try {
      // Quem trocou continua logado: o backend encerra as outras sessões e abre uma nova para esta.
      await changePassword({ current_password, new_password });
      toast.success("Senha alterada com sucesso.");
      form.reset();
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  return (
    <section className="p-5">
      <div className="mb-5 flex items-center gap-2 text-[#1f2937]">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#eef2ff] text-[#3156d8]">
          <KeyRound className="h-4 w-4" />
        </div>
        <h1 className="text-2xl font-semibold">Trocar senha</h1>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form onSubmit={onSubmit} className="grid gap-5 rounded-lg border border-[#e5e7eb] p-5" noValidate>
          <p className="text-sm text-[#6b7280]">Todos os campos são obrigatórios.</p>

          <PasswordField
            id="current_password"
            label="Senha atual"
            autoComplete="current-password"
            placeholder="Digite sua senha atual"
            hint="Esqueceu a senha? Procure o administrador."
            error={errors.current_password?.message}
            {...form.register("current_password")}
          />

          <PasswordField
            id="new_password"
            label="Nova senha"
            autoComplete="new-password"
            placeholder="Digite a nova senha"
            error={errors.new_password?.message}
            {...form.register("new_password")}
          />

          <PasswordField
            id="confirm_password"
            label="Confirmar nova senha"
            autoComplete="new-password"
            placeholder="Repita a nova senha"
            error={errors.confirm_password?.message}
            {...form.register("confirm_password")}
          />

          <div className="flex items-center justify-between gap-2">
            <Button type="button" variant="outline" size="sm" className="gap-2" onClick={() => router.push("/")}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Cancelar
            </Button>
            <Button type="submit" size="sm" className="gap-2" disabled={isSubmitting}>
              <Lock className="h-3.5 w-3.5" />
              Salvar
            </Button>
          </div>
        </form>

        <aside aria-labelledby="password-rules" className="rounded-lg border border-[#e5e7eb] bg-[#f9fafb] p-4">
          <h2 id="password-rules" className="mb-2 text-sm font-semibold text-[#1f2937]">
            A senha precisa ter:
          </h2>
          <ul className="grid list-disc gap-1.5 pl-5 text-sm text-[#4b5563]">
            {RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </aside>
      </div>
    </section>
  );
}
