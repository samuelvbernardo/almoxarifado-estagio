"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { login } from "@/features/auth/api";
import { applyApiErrors } from "@/lib/api";

const schema = z.object({
  email: z.email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe a senha."),
});

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      queryClient.setQueryData(["me"], await login(values));
      router.push("/");
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  return (
    <main className="grid flex-1 place-items-center p-4">
      <form onSubmit={onSubmit} className="grid w-full max-w-sm gap-4 rounded-lg border p-6" noValidate>
        <h1 className="text-xl font-semibold">Almoxarifado</h1>
        <Field id="email" label="E-mail" type="email" autoComplete="username" error={errors.email?.message} {...form.register("email")} />
        <Field id="password" label="Senha" type="password" autoComplete="current-password" error={errors.password?.message} {...form.register("password")} />
        <Button type="submit" disabled={isSubmitting}>
          Entrar
        </Button>
      </form>
    </main>
  );
}
