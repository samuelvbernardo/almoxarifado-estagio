"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, ChevronDown, CircleAlert, CircleCheck, FileText, Save, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/services/api";
import {
  ENTRIES_MOCK,
  useCreateEntry,
  useEntryMaterials,
  useEntrySuppliers,
  type EntryInput,
} from "@/services/entries";

import { ItemsSection, type Item } from "./ItemsSection";
import {
  digitsOf,
  formatCents,
  lineTotalCents,
  maskCnpj,
  maskDate,
  maskInvoiceNumber,
  normalizeSeries,
  parseDate,
  toApiPrice,
  toApiQuantity,
} from "./rules";
import { EMPTY_HEADER, HEADER_FIELDS, headerSchema, validateItem, type HeaderValues, type ItemErrors, type ItemField } from "./schemas";

const pad = (value: number) => String(value).padStart(2, "0");
const ITEM_FIELDS: ItemField[] = ["material", "quantity", "unit_price"];
const inputBase = "h-9 text-sm";
const selectBase =
  "h-9 w-full appearance-none rounded-lg border border-input bg-white pl-9 pr-8 text-sm text-[#111827] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 disabled:opacity-60";

function FieldShell({ id, label, error, tag, className, children }: { id: string; label: string; error?: string; tag?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`grid content-start gap-1.5 ${className ?? ""}`}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className={`text-xs font-semibold ${error ? "text-red-600" : "text-[#374151]"}`}>
          {label} <span aria-hidden>*</span>
        </Label>
        {tag && <span aria-hidden className="rounded bg-red-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-red-600 ring-1 ring-red-200">{tag}</span>}
      </div>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-[11px] font-medium leading-4 text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

export function EntryPage() {
  const suppliers = useEntrySuppliers();
  const materials = useEntryMaterials();
  const create = useCreateEntry();

  const [items, setItems] = useState<Item[]>([]);
  const [itemsError, setItemsError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [success, setSuccess] = useState<string>();
  const [announcement, setAnnouncement] = useState("");
  const nextKey = useRef(1);
  const focusId = useRef<string | null>(null);

  const form = useForm<HeaderValues>({ resolver: zodResolver(headerSchema), defaultValues: EMPTY_HEADER });
  const { errors, isSubmitting } = form.formState;

  // Depois de uma ação por teclado (adicionar, salvar, remover), o foco vai para o próximo lugar útil.
  useEffect(() => {
    if (focusId.current) {
      document.getElementById(focusId.current)?.focus();
      focusId.current = null;
    }
  });

  const supplierOptions = useMemo(
    () => [...(suppliers.data ?? [])].sort((a, b) => a.razao_social.localeCompare(b.razao_social, "pt-BR")),
    [suppliers.data],
  );
  const materialList = useMemo(() => materials.data ?? [], [materials.data]);
  const materialById = useMemo(() => new Map(materialList.map((material) => [String(material.id), material])), [materialList]);
  const materialsState = materials.isPending ? "loading" : materials.isError ? "error" : "ready";

  const total = items
    .filter((item) => item.mode === "view")
    .reduce((sum, item) => sum + (lineTotalCents(item.quantity, item.unit_price, materialById.get(item.material)?.unidade) ?? BigInt(0)), BigInt(0));

  // ---- itens ----
  const patchItem = (key: number, changes: Partial<Item>) =>
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...changes } : item)));

  const addItem = () => {
    const key = nextKey.current++;
    setItems((list) => [...list, { key, material: "", quantity: "", unit_price: "", mode: "edit", errors: {} }]);
    setItemsError(undefined);
    setSuccess(undefined);
    focusId.current = `item-${key}-material`;
  };

  const changeItem = (key: number, field: ItemField, value: string) =>
    setItems((list) =>
      list.map((item): Item => {
        if (item.key !== key) return item;
        const draft = { material: item.material, quantity: item.quantity, unit_price: item.unit_price };
        draft[field] = value;
        const errors: ItemErrors = { ...item.errors };
        errors[field] = undefined;
        // Trocar o material muda a unidade, então o erro de quantidade deixa de valer.
        if (field === "material") errors.quantity = undefined;
        return { ...item, ...draft, errors };
      }),
    );

  const saveItem = (key: number) => {
    const item = items.find((candidate) => candidate.key === key);
    if (!item) return;
    const itemErrors = validateItem(item, materialById.get(item.material)?.unidade);
    const first = ITEM_FIELDS.find((field) => itemErrors[field]);
    if (first) {
      patchItem(key, { errors: itemErrors });
      focusId.current = `item-${key}-${first}`;
      return;
    }
    patchItem(key, { mode: "view", saved: undefined, errors: {} });
    setItemsError(undefined);
    focusId.current = `item-${key}-edit`;
  };

  const editItem = (key: number) => {
    const item = items.find((candidate) => candidate.key === key);
    if (!item) return;
    patchItem(key, { mode: "edit", saved: { material: item.material, quantity: item.quantity, unit_price: item.unit_price }, errors: {} });
    focusId.current = `item-${key}-material`;
  };

  const cancelItem = (key: number) => {
    const item = items.find((candidate) => candidate.key === key);
    if (!item) return;
    if (item.saved) {
      patchItem(key, { ...item.saved, mode: "view", saved: undefined, errors: {} });
      focusId.current = `item-${key}-edit`;
    } else {
      setItems((list) => list.filter((candidate) => candidate.key !== key));
      focusId.current = "add-item";
    }
  };

  const removeItem = (key: number) => {
    const index = items.findIndex((candidate) => candidate.key === key);
    setItems((list) => list.filter((candidate) => candidate.key !== key));
    setAnnouncement(`Linha ${pad(index + 1)} removida.`);
    focusId.current = "add-item";
  };

  /** A entrada precisa de pelo menos um item, e nenhuma linha pode estar ainda em edição. */
  const itemsProblem = (): string | undefined => {
    if (items.length === 0) return "Adicione pelo menos um item à entrada. Use o botão “Adicionar item”.";
    const pending = items.flatMap((item, index) => (item.mode === "edit" ? [pad(index + 1)] : []));
    if (pending.length) {
      return `Conclua ou cancele ${pending.length > 1 ? "as linhas" : "a linha"} ${pending.join(", ")} antes de registrar a entrada.`;
    }
    return undefined;
  };

  // ---- envio ----
  const showApiError = (error: unknown) => {
    if (!(error instanceof ApiError)) {
      setFormError("Entrada não registrada: não foi possível falar com o servidor. Confira a conexão e tente de novo. Os dados preenchidos foram mantidos.");
      return;
    }
    const byItem = new Map<number, ItemErrors>();
    const headerFields: (keyof HeaderValues)[] = [];
    const others: string[] = [];
    for (const [field, messages] of Object.entries(error.fields ?? {})) {
      const text = messages.join(" ");
      const itemField = /^items\.(\d+)\.(material|quantity|unit_price)$/.exec(field);
      if (itemField) {
        const index = Number(itemField[1]);
        const itemErrors: ItemErrors = byItem.get(index) ?? {};
        itemErrors[itemField[2] as ItemField] = text;
        byItem.set(index, itemErrors);
      } else if ((HEADER_FIELDS as readonly string[]).includes(field)) {
        form.setError(field as keyof HeaderValues, { message: text });
        headerFields.push(field as keyof HeaderValues);
      } else {
        others.push(text);
      }
    }

    // A linha com erro volta para edição, com os valores digitados, para a pessoa corrigir.
    if (byItem.size) {
      setItems((list) =>
        list.map((item, index): Item => {
          const itemErrors = byItem.get(index);
          if (!itemErrors) return item;
          const saved = item.mode === "view" ? { material: item.material, quantity: item.quantity, unit_price: item.unit_price } : item.saved;
          return { ...item, mode: "edit", saved, errors: itemErrors };
        }),
      );
    }
    const firstItem = [...byItem.entries()].sort((a, b) => a[0] - b[0])[0];
    if (headerFields.length) form.setFocus(headerFields[0]);
    else if (firstItem) {
      const field = ITEM_FIELDS.find((name) => firstItem[1][name]);
      if (field) focusId.current = `item-${items[firstItem[0]]?.key}-${field}`;
    }

    setFormError(["Entrada não registrada.", error.message, ...others, "Os dados preenchidos foram mantidos; corrija e tente de novo."].join(" "));
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    void form.handleSubmit(
    async (values) => {
      if (create.isPending) return;
      setSuccess(undefined);
      setFormError(undefined);
      const problem = itemsProblem();
      setItemsError(problem);
      if (problem) {
        document.getElementById("add-item")?.focus();
        return;
      }

      const payloadItems: EntryInput["items"] = [];
      for (const item of items) {
        const material = materialById.get(item.material);
        if (!material) {
          setFormError("Entrada não registrada: um dos materiais não está mais disponível. Atualize a página e escolha o material de novo.");
          return;
        }
        payloadItems.push({ material: material.id, quantity: toApiQuantity(item.quantity, material.unidade), unit_price: toApiPrice(item.unit_price) });
      }
      const payload: EntryInput = {
        supplier: Number(values.supplier),
        series: values.series.trim(),
        number: digitsOf(values.number),
        issue_date: parseDate(values.issue_date) ?? "",
        entry_date: parseDate(values.entry_date) ?? "",
        items: payloadItems,
      };

      try {
        await create.mutateAsync(payload);
      } catch (error) {
        showApiError(error); // não limpa nada: a pessoa corrige o que a API apontou
        return;
      }
      const supplier = suppliers.data?.find((candidate) => candidate.id === payload.supplier);
      toast.success("Entrada registrada.");
      setSuccess(
        `NF ${payload.series}/${values.number} de ${supplier?.razao_social ?? "fornecedor"}: ${items.length} ${items.length === 1 ? "item" : "itens"}, total R$ ${formatCents(total)}.` +
          (ENTRIES_MOCK ? " Simulação: o estoque não foi alterado." : ""),
      );
      form.reset(EMPTY_HEADER);
      setItems([]);
      setItemsError(undefined);
    },
    () => {
      setSuccess(undefined);
      setFormError(undefined);
      setItemsError(itemsProblem());
    },
  )(event);
  };
  
  const onCancel = () => {
    form.reset(EMPTY_HEADER);
    setItems([]);
    setItemsError(undefined);
    setFormError(undefined);
    setSuccess(undefined);
    setAnnouncement("Formulário limpo.");
    form.setFocus("supplier");
  };

  const mask = (name: "series" | "number" | "issue_date" | "entry_date", apply: (value: string) => string) => {
    const field = form.register(name);
    return {
      ...field,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        event.target.value = apply(event.target.value);
        return field.onChange(event);
      },
    };
  };
  const describe = (name: keyof HeaderValues) => ({ "aria-invalid": !!errors[name], "aria-describedby": errors[name] ? `${name}-error` : undefined });
  const required = errors.number?.message?.startsWith("Informe") ? "Obrigatório" : undefined;
  const busy = isSubmitting || create.isPending;

  return (
    <section className="p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#111827]">Entrada de material</h1>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="lg" className="px-3 text-[13px] font-medium text-[#374151]" onClick={onCancel}>
            <X aria-hidden />
            Cancelar
          </Button>
          {/* O RF07 não prevê rascunho e a API não tem endpoint para isso: o botão do protótipo fica desabilitado. */}
          <Button type="button" variant="outline" size="lg" disabled className="px-3 text-[13px] font-medium text-[#374151]">
            <Save aria-hidden />
            Salvar Rascunho
          </Button>
          <Button type="submit" form="entry-form" size="lg" disabled={busy} className="px-3 text-[13px] font-semibold">
            <CircleCheck aria-hidden />
            Registrar entrada
          </Button>
        </div>
      </div>

      {ENTRIES_MOCK && (
        <p role="note" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Modo demonstração: fornecedores, materiais e o registro da entrada usam dados simulados, porque a API de entrada ainda não
          foi entregue. Nada é gravado e o estoque não muda.
        </p>
      )}
      {formError && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
          <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {formError}
        </p>
      )}
      {success && (
        <p role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          <CircleCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong className="font-semibold">Entrada registrada com sucesso.</strong> {success}
          </span>
        </p>
      )}

      <form id="entry-form" aria-labelledby="invoice-title" noValidate onSubmit={onSubmit} className="mb-4 rounded-lg border border-[#e5e7eb] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef0f3] px-4 py-3">
          <h2 id="invoice-title" className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.06em] text-[#1f2937]">
            <FileText aria-hidden className="h-4 w-4 text-[#2563eb]" />
            1. Dados da nota fiscal
          </h2>
          <p className="text-[11px] text-[#6b7280]">Campos com asterisco (*) são de preenchimento obrigatório</p>
        </div>
        <div className="flex flex-wrap items-start gap-4 p-4">
          <FieldShell id="supplier" label="Fornecedor (CNPJ / Razão Social)" error={errors.supplier?.message} className="min-w-[300px] flex-[2]">
            <div className="relative">
              <Building2 aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
              <select id="supplier" aria-required="true" disabled={suppliers.isPending} className={selectBase} {...describe("supplier")} {...form.register("supplier")}>
                <option value="">{suppliers.isPending ? "Carregando fornecedores…" : "Selecione o fornecedor"}</option>
                {supplierOptions.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {maskCnpj(supplier.cnpj)} - {supplier.razao_social}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
            </div>
            {suppliers.isError && <p role="alert" className="text-[11px] font-medium text-red-600">Não foi possível carregar os fornecedores. Atualize a página para tentar de novo.</p>}
            {suppliers.isSuccess && supplierOptions.length === 0 && (
              <p className="text-[11px] text-[#6b7280]">Nenhum fornecedor ativo cadastrado. Cadastre ou reative um fornecedor para registrar entradas.</p>
            )}
          </FieldShell>

          <FieldShell id="number" label="Número da NF" error={errors.number?.message} tag={required} className="min-w-[200px] flex-1">
            <div className="relative">
              <Input id="number" aria-required="true" inputMode="numeric" autoComplete="off" placeholder="Ex: 000.142.981" maxLength={11} className={`${inputBase} font-mono`} {...describe("number")} {...mask("number", maskInvoiceNumber)} />
              {errors.number && <CircleAlert aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-red-600" />}
            </div>
          </FieldShell>

          <FieldShell id="series" label="Série" error={errors.series?.message} className="w-[96px]">
            <Input
              id="series"
              aria-required="true"
              autoComplete="off"
              placeholder="001"
              maxLength={20}
              className={`${inputBase} font-mono`}
              {...describe("series")}
              {...mask("series", normalizeSeries)}
            />
          </FieldShell>

          <FieldShell id="issue_date" label="Data de emissão" error={errors.issue_date?.message} className="w-[132px]">
            <Input id="issue_date" aria-required="true" inputMode="numeric" autoComplete="off" placeholder="dd/mm/aaaa" maxLength={10} className={inputBase} {...describe("issue_date")} {...mask("issue_date", maskDate)} />
          </FieldShell>

          <FieldShell id="entry_date" label="Data de entrada" error={errors.entry_date?.message} className="w-[132px]">
            <Input id="entry_date" aria-required="true" inputMode="numeric" autoComplete="off" placeholder="dd/mm/aaaa" maxLength={10} className={inputBase} {...describe("entry_date")} {...mask("entry_date", maskDate)} />
          </FieldShell>
        </div>
      </form>

      <ItemsSection
        items={items}
        materials={materialList}
        materialsState={materialsState}
        error={itemsError}
        onAdd={addItem}
        onChange={changeItem}
        onSave={saveItem}
        onEdit={editItem}
        onCancel={cancelItem}
        onRemove={removeItem}
      />

      <section aria-labelledby="summary-title" className="ml-auto w-full max-w-[330px] rounded-lg border border-[#e5e7eb] bg-white p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="summary-title" className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.06em] text-[#1f2937]">
            <FileText aria-hidden className="h-4 w-4 text-[#2563eb]" />
            Resumo da entrada
          </h2>
          <p className="text-xs text-[#4b5563]">
            Total de itens: <span className="rounded bg-[#eef2f7] px-1.5 py-0.5 font-mono font-semibold text-[#111827]">{pad(items.length)}</span>
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-md bg-[#0f172a] px-4 py-3 text-white">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Valor total</p>
            <p className="text-[10px] text-[#94a3b8]">Soma dos itens da entrada</p>
          </div>
          <output aria-label="Valor total da entrada" className="text-2xl font-bold">
            R$ {formatCents(total)}
          </output>
        </div>
      </section>

      <p role="status" className="sr-only">
        {announcement}
      </p>
    </section>
  );
}
