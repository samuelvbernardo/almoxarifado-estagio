import type { LucideIcon } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FieldProps = React.ComponentProps<"input"> & {
  id: string;
  label: string;
  error?: string;
  icon?: LucideIcon;
  hint?: string;
  endAdornment?: React.ReactNode;
};

export function Field({ id, label, error, icon: Icon, hint, endAdornment, ...props }: FieldProps) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="font-semibold text-slate-700">
        {label}
      </Label>

      <div className="relative">
        {Icon && <Icon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />}

        <Input
          id={id}
          className={["h-11 bg-slate-50", Icon && "pl-9", endAdornment && "pr-10"].filter(Boolean).join(" ")}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          {...props}
        />

        {endAdornment && <div className="absolute right-3 top-1/2 -translate-y-1/2">{endAdornment}</div>}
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