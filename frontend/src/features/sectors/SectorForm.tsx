"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { SECTORS_URL, useSaveSector, type Sector } from "@/services/sectors";
import { useLabels } from "@/services/labels";
import { applyApiErrors } from "@/utils/form";

const schema = z.object({ name: z.string().trim().min(1, "Informe o nome.") });

export function SectorForm({ sector, onDone }: { sector?: Sector; onDone: () => void }) {
  const label = useLabels(SECTORS_URL);
  const save = useSaveSector();
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    values: { name: sector?.name ?? "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: sector?.id, ...values });
      toast.success(sector ? "Setor alterado." : "Setor cadastrado.");
      form.reset({ name: "" });
      onDone();
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <Field id="name" label={label("name")} error={errors.name?.message} {...form.register("name")} />
      <div className="flex justify-end gap-2">
        <Button type="submit" size="sm" disabled={isSubmitting}>
          {sector ? "Salvar" : "Cadastrar"}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
