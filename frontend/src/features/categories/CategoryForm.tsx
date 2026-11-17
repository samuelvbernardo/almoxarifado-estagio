"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { CATEGORIES_URL, useSaveCategory, type Category } from "@/services/categories";
import { useLabels } from "@/services/labels";
import { applyApiErrors } from "@/utils/form";

// O Zod só confere o formato; regra de negócio fica no backend.
const schema = z.object({ name: z.string().trim().min(1, "Informe o nome.") });

export function CategoryForm({ category, onDone }: { category?: Category; onDone: () => void }) {
  const label = useLabels(CATEGORIES_URL);
  const save = useSaveCategory();
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    values: { name: category?.name ?? "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: category?.id, ...values });
      toast.success(category ? "Categoria alterada." : "Categoria cadastrada.");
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
          {category ? "Salvar" : "Cadastrar"}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
