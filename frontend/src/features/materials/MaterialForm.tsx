"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Field } from "@/components/field";
import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import { formatQuantity } from "@/features/stock/quantity";
import {
  MATERIALS_URL,
  UNIT_OPTIONS,
  useActiveCategories,
  useInactiveCategories,
  useSaveMaterial,
  type Material,
} from "@/services/materials";
import { useLabels } from "@/services/labels";
import { applyApiErrors } from "@/utils/form";

// O Zod só confere o formato; regra de negócio (unidade inteira, categoria ativa) fica no backend.
const schema = z.object({
  descricao: z.string().trim().min(1, "Informe a descrição."),
  categoria: z.string().min(1, "Selecione a categoria."),
  unidade: z.string().min(1, "Selecione a unidade."),
  estoque_minimo: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{1,3})?$/, "Informe o estoque mínimo, só com números (até 3 casas decimais)."),
  localizacao: z.string().trim().min(1, "Informe a localização."),
});

type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = { descricao: "", categoria: "", unidade: "", estoque_minimo: "", localizacao: "" };

/** "30.000" → "30"; "2.500" → "2,5". Só para mostrar o valor no campo. */
const toInput = (value: string) =>
  (value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value).replace(".", ",");

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 4 });

export function MaterialForm({ material, onDone }: { material?: Material; onDone: () => void }) {
  const label = useLabels(MATERIALS_URL);
  const save = useSaveMaterial();
  const categories = useActiveCategories();
  const inactiveCategories = useInactiveCategories();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: material
      ? {
          descricao: material.descricao,
          categoria: String(material.categoria),
          unidade: material.unidade,
          estoque_minimo: toInput(material.estoque_minimo),
          localizacao: material.localizacao,
        }
      : EMPTY,
  });
  const { errors, isSubmitting } = form.formState;

  const close = () => {
    form.reset(EMPTY);
    onDone();
  };

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync({
        id: material?.id,
        descricao: values.descricao,
        categoria: Number(values.categoria),
        unidade: values.unidade as Material["unidade"],
        estoque_minimo: values.estoque_minimo.replace(",", "."),
        localizacao: values.localizacao,
      });
      toast.success(material ? "Material alterado." : "Material cadastrado.");
      close();
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  // A lista de categorias precisa estar pronta antes dos campos, para o campo já abrir com a categoria certa.
  if (categories.isPending) return <p className="text-sm text-[#6b7280]">Carregando categorias…</p>;
  if (categories.isError) {
    return (
      <div role="alert" className="grid gap-3 text-sm text-red-700">
        <p>Não foi possível carregar as categorias. Tente de novo.</p>
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => categories.refetch()}>
            Tentar de novo
          </Button>
        </div>
      </div>
    );
  }

  // Material cuja categoria foi inativada depois: mostra o nome dela, mas ela não pode ser escolhida de novo (RN05).
  const currentIsInactive = !!material && !categories.data.some((item) => item.id === material.categoria);
  const inactiveName = inactiveCategories.data?.find((item) => item.id === material?.categoria)?.name;

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <Field
        id="descricao"
        label={label("descricao")}
        error={errors.descricao?.message}
        {...form.register("descricao")}
      />

      <SelectField
        id="categoria"
        label={label("categoria")}
        error={errors.categoria?.message}
        {...form.register("categoria")}
      >
        <option value="">Selecione a categoria</option>
        {currentIsInactive && material && (
          <option value={material.categoria}>{inactiveName ?? "Categoria atual"} (inativa)</option>
        )}
        {categories.data.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </SelectField>

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          id="unidade"
          label={label("unidade")}
          error={errors.unidade?.message}
          {...form.register("unidade")}
        >
          <option value="">Selecione a unidade</option>
          {UNIT_OPTIONS.map((unit) => (
            <option key={unit.value} value={unit.value}>
              {unit.label}
            </option>
          ))}
        </SelectField>

        <Field
          id="estoque_minimo"
          label={label("estoque_minimo")}
          inputMode="decimal"
          autoComplete="off"
          error={errors.estoque_minimo?.message}
          {...form.register("estoque_minimo")}
        />
      </div>
      <p className="-mt-3 text-sm text-slate-500">
        Em KG e LTS, até 3 casas decimais. Em UNID, PCT e CX, só número inteiro.
      </p>

      <Field
        id="localizacao"
        label={label("localizacao")}
        error={errors.localizacao?.message}
        {...form.register("localizacao")}
      />

      {material && (
        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-[#e5e7eb] bg-[#f9fafb] p-3 text-sm">
          <div>
            <dt className="text-[#6b7280]">{label("saldo_atual")}</dt>
            <dd className="font-mono font-semibold text-[#111827]">
              {formatQuantity(material.saldo_atual, material.unidade)} {material.unidade}
            </dd>
          </div>
          <div>
            <dt className="text-[#6b7280]">{label("custo_medio")}</dt>
            <dd className="font-mono font-semibold text-[#111827]">{money.format(Number(material.custo_medio))}</dd>
          </div>
          <p className="col-span-2 text-xs text-[#6b7280]">
            Saldo e custo médio não se editam aqui: só mudam pelas movimentações de estoque.
          </p>
        </dl>
      )}

      <div className="flex justify-end gap-2">
        <Button type="submit" size="sm" disabled={isSubmitting}>
          {material ? "Salvar" : "Cadastrar"}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={close}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
