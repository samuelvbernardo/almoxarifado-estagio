"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { login, useMe } from "@/services/auth";
import { applyApiErrors } from "@/utils/form";

const schema = z.object({
  email: z.email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe a senha."),
});

export function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: me, isPending } = useMe();
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const { errors, isSubmitting } = form.formState;

  // Quem já está logado vai para o início; replace para o "voltar" do navegador não trazer de volta ao login.
  // Vale também logo depois de entrar, quando o onSubmit guarda o usuário em ["me"].
  useEffect(() => {
    if (me) router.replace("/");
  }, [me, router]);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      queryClient.setQueryData(["me"], await login(values));
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  if (isPending || me) return null; // ainda conferindo a sessão, ou já saindo daqui

  return (
    <form onSubmit={onSubmit} className="grid w-full max-w-sm gap-4 rounded-lg border p-6" noValidate>
      <h1 className="text-xl font-semibold">Almoxarifado</h1>
      <Field id="email" label="E-mail" type="email" autoComplete="username" error={errors.email?.message} {...form.register("email")} />
      <Field id="password" label="Senha" type="password" autoComplete="current-password" error={errors.password?.message} {...form.register("password")} />
      <Button type="submit" disabled={isSubmitting}>
        Entrar
      </Button>
    </form>
  );
}
