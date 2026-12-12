import { ChevronDown } from "lucide-react";

import { Label } from "@/components/ui/label";

type SelectFieldProps = React.ComponentProps<"select"> & {
  id: string;
  label: string;
  error?: string;
  hint?: string;
};

/** Lista de escolha com rótulo e erro, no mesmo padrão do `Field`. Usa o `<select>` nativo, que funciona só com teclado. */
export function SelectField({ id, label, error, hint, children, ...props }: SelectFieldProps) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="font-semibold text-slate-700">
        {label}
      </Label>

      <div className="relative">
        <select
          id={id}
          className="h-11 w-full appearance-none rounded-lg border border-input bg-slate-50 pr-9 pl-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-400"
        />
      </div>

      {hint && <p className="text-sm text-slate-500">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
