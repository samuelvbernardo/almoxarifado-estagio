"use client";

import { LoginCarousel } from "./LoginCarousel";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { AtSign, Eye, EyeOff, LockKeyhole } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const { errors, isSubmitting } = form.formState;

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

  if (isPending || me) return null;

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Painel verde (esquerda) */}
      <aside className="relative hidden items-center justify-center overflow-hidden bg-brand-dark px-16 py-12 lg:flex">
        <div className="flex w-full max-w-lg flex-col gap-8">
          <LoginCarousel />

          <div>
            <h2 className="mt-3 text-4xl font-bold leading-tight tracking-tight text-white">
              Gestão de estoque a serviço de Cacimbas.
            </h2>

            <p className="mt-5 text-lg leading-relaxed text-white/80">
              Controle de estoque, entradas, saídas e relatórios com mais agilidade, transparência e segurança.
            </p>
          </div>
        </div>
      </aside>

      {/* Formulário (direita) */}
      <main className="flex flex-col items-center justify-center gap-10 p-6">
        <div className="flex flex-col items-center gap-8">
          <div className="flex size-44 items-center justify-center rounded-[2rem] bg-brand-dark">
            <Image
              src="/brasao-cacimbas.png"
              alt="Brasão da Prefeitura Municipal de Cacimbas"
              width={176}
              height={176}
              priority
            />
          </div>
          <h1 className="text-3xl font-extrabold uppercase tracking-[0.15em] text-slate-900">Almoxarifado</h1>
        </div>

        <form onSubmit={onSubmit} className="grid w-full max-w-md gap-6" noValidate>
          <Field
            id="email"
            label="E-mail"
            type="email"
            autoComplete="username"
            placeholder="usuario@cacimbas.pb.gov.br"
            icon={AtSign}
            error={errors.email?.message}
            {...form.register("email")}
          />

          <Field
            id="password"
            label="Senha"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Digite sua senha cadastrada"
            icon={LockKeyhole}
            hint="Esqueceu a senha?"
            error={errors.password?.message}
            endAdornment={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            }
            {...form.register("password")}
          />

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-12 w-full bg-brand-dark text-base hover:bg-brand-dark/90"
          >
            Entrar
          </Button>
        </form>
      </main>
    </div>
  );
}
