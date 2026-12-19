"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { Field } from "@/components/field";

type PasswordFieldProps = Omit<React.ComponentProps<typeof Field>, "type" | "endAdornment">;

/** Campo de senha com botão para mostrar ou ocultar o que foi digitado (funciona só com teclado, RNF01). */
export function PasswordField({ label, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <Field
      {...props}
      label={label}
      type={visible ? "text" : "password"}
      endAdornment={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={`${visible ? "Ocultar" : "Mostrar"} ${label.toLowerCase()}`}
          className="rounded text-slate-400 outline-none hover:text-slate-600 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      }
    />
  );
}
