"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, CircleCheck, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { SelectField } from "@/components/select-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatQuantity } from "@/features/stock/quantity";
import {
  ADJUSTMENTS_MOCK,
  REASON_OPTIONS,
  useAdjustmentMaterials,
  useCreateAdjustment,
  type AdjustmentInput,
  type AdjustmentMaterial,
  type AdjustmentReason,
} from "@/services/adjustments";
import { ApiError } from "@/services/api";

import {
  JUSTIFICATION_MIN,
  formatCents,
  impactCents,
  isNegative,
  normalize,
  priceError,
  priceToField,
  quantityError,
  toApiPrice,
  toApiQuantity,
} from "./rules";

const headerSchema = z.object({
  reason: z.string().min(1, "Selecione o motivo do ajuste."),
  justification: z
    .string()
    .trim()
    .min(JUSTIFICATION_MIN, `A justificativa precisa ter pelo menos ${JUSTIFICATION_MIN} caracteres.`),
});
type HeaderValues = z.infer<typeof headerSchema>;

type LineErrors = { material?: string; quantity?: string; unit_price?: string };
type Line = { key: number; materialId: number; quantity: string; unit_price: string; errors: LineErrors };

const pad = (value: number) => String(value).padStart(2, "0");
const money = (cents: bigint) => `R$ ${formatCents(cents)}`;
const signed = (cents: bigint) => (cents < BigInt(0) ? `- ${money(-cents)}` : `+ ${money(cents)}`);
/** Foco depois de um envio que falhou: o formulário já foi redesenhado, então espera o próximo quadro. */
const focusSoon = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

const inputBase = "h-9 text-sm";

export function AdjustmentPage() {
  const materials = useAdjustmentMaterials();
  const create = useCreateAdjustment();

  const [lines, setLines] = useState<Line[]>([]);
  const [query, setQuery] = useState("");
  const [itemsError, setItemsError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [success, setSuccess] = useState<string>();
  const [announcement, setAnnouncement] = useState("");
  const nextKey = useRef(1);
  const focusId = useRef<string | null>(null);

  const form = useForm<HeaderValues>({
    resolver: zodResolver(headerSchema),
    defaultValues: { reason: "", justification: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const justification = useWatch({ control: form.control, name: "justification" }) ?? "";

  // Depois de uma ação por teclado (adicionar, remover, enviar com erro), o foco vai para o próximo lugar útil.
  useEffect(() => {
    if (focusId.current) {
      document.getElementById(focusId.current)?.focus();
      focusId.current = null;
    }
  });

  const materialList = useMemo(() => materials.data ?? [], [materials.data]);
  const byId = useMemo(() => new Map(materialList.map((material) => [material.id, material])), [materialList]);

  const matches = useMemo(() => {
    const term = normalize(query.trim());
    if (!term) return [];
    const added = new Set(lines.map((line) => line.materialId));
    return materialList
      .filter(
        (material) => !added.has(material.id) && normalize(`${material.codigo} ${material.descricao}`).includes(term),
      )
      .slice(0, 6);
  }, [query, materialList, lines]);

  // ---- linhas ----
  const addLine = (material: AdjustmentMaterial) => {
    const key = nextKey.current++;
    setLines((list) => [
      ...list,
      { key, materialId: material.id, quantity: "", unit_price: priceToField(material.custo_medio), errors: {} },
    ]);
    setQuery("");
    setItemsError(undefined);
    setSuccess(undefined);
    setAnnouncement(`${material.descricao} adicionado à linha ${pad(lines.length + 1)}.`);
    focusId.current = `line-${key}-quantity`;
  };

  const patchLine = (key: number, field: "quantity" | "unit_price", value: string) =>
    setLines((list) =>
      list.map((line) =>
        line.key === key ? { ...line, [field]: value, errors: { ...line.errors, [field]: undefined } } : line,
      ),
    );

  const removeLine = (key: number) => {
    const index = lines.findIndex((line) => line.key === key);
    setLines((list) => list.filter((line) => line.key !== key));
    setAnnouncement(`Linha ${pad(index + 1)} removida.`);
    focusId.current = "material-search";
  };

  const cancelOperation = () => {
    setLines([]);
    setQuery("");
    setItemsError(undefined);
    setFormError(undefined);
    setSuccess(undefined);
    form.reset({ reason: "", justification: "" });
    setAnnouncement("Operação cancelada. O formulário foi limpo.");
    focusId.current = "reason";
  };

  /** Confere o formato de cada linha e devolve o primeiro campo com problema (para o foco). */
  const validateLines = (): string | undefined => {
    if (lines.length === 0) {
      setItemsError("Adicione pelo menos um item ao ajuste. Busque o material e use o botão “Adicionar”.");
      return "material-search";
    }
    let first: string | undefined;
    // Calcula tudo aqui, fora da função do setLines: o React pode chamá-la depois, e o foco precisa do resultado agora.
    const checked = lines.map((line) => {
      const material = byId.get(line.materialId);
      if (!material) return line;
      const lineErrors: LineErrors = {};
      const quantity = quantityError(line.quantity, material.unidade);
      if (quantity) lineErrors.quantity = quantity;
      else if (!isNegative(line.quantity)) {
        const price = priceError(line.unit_price);
        if (price) {
          lineErrors.unit_price =
            line.unit_price.trim() === "" && Number(material.custo_medio) === 0
              ? "Informe o valor unitário: este material ainda não tem custo."
              : price;
        }
      }
      if (!first && lineErrors.quantity) first = `line-${line.key}-quantity`;
      else if (!first && lineErrors.unit_price) first = `line-${line.key}-unit_price`;
      return { ...line, errors: lineErrors };
    });
    setLines(checked);
    return first;
  };

  // ---- envio ----
  const showApiError = (error: unknown) => {
    if (!(error instanceof ApiError)) {
      setFormError(
        "Ajuste não registrado: não foi possível falar com o servidor. Confira a conexão e tente de novo. Os dados preenchidos foram mantidos.",
      );
      return;
    }
    const byIndex = new Map<number, LineErrors>();
    const others: string[] = [];
    for (const [field, messages] of Object.entries(error.fields ?? {})) {
      const text = messages.join(" ");
      const item = /^items\.(\d+)\.(material|quantity|unit_price)$/.exec(field);
      if (item) {
        const index = Number(item[1]);
        byIndex.set(index, { ...byIndex.get(index), [item[2]]: text });
      } else if (field === "reason" || field === "justification") {
        form.setError(field, { message: text });
      } else if (field === "items") {
        setItemsError(text);
      } else {
        others.push(text);
      }
    }
    if (byIndex.size) {
      // A linha com erro mantém o que foi digitado, para a pessoa corrigir.
      setLines((list) =>
        list.map((line, index) => (byIndex.has(index) ? { ...line, errors: byIndex.get(index) ?? {} } : line)),
      );
      const [index, lineErrors] = [...byIndex.entries()][0];
      const key = lines[index]?.key;
      if (key) focusSoon(`line-${key}-${lineErrors.unit_price && !lineErrors.quantity ? "unit_price" : "quantity"}`);
    }
    const hasFields = Object.keys(error.fields ?? {}).length > 0;
    if (others.length) setFormError(others.join(" "));
    else
      setFormError(
        hasFields ? "Ajuste não registrado. Corrija os campos destacados e registre de novo." : error.message,
      );
  };

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(undefined);
    setSuccess(undefined);

    const firstLineProblem = validateLines();
    const headerOk = await form.trigger();
    if (firstLineProblem || !headerOk) {
      if (!headerOk) focusSoon(form.getValues("reason") ? "justification" : "reason");
      else if (firstLineProblem) focusSoon(firstLineProblem);
      return;
    }

    const values = form.getValues();
    const payload: AdjustmentInput = {
      reason: values.reason as AdjustmentReason,
      justification: values.justification.trim(),
      items: lines.flatMap((line) => {
        const material = byId.get(line.materialId);
        if (!material) return [];
        const quantity = toApiQuantity(line.quantity, material.unidade);
        return [
          isNegative(line.quantity)
            ? { material: material.id, quantity }
            : { material: material.id, quantity, unit_price: toApiPrice(line.unit_price) },
        ];
      }),
    };

    try {
      await create.mutateAsync(payload);
      setSuccess(`${pad(lines.length)} ${lines.length === 1 ? "item teve" : "itens tiveram"} o saldo atualizado.`);
      toast.success("Ajuste registrado.");
      setLines([]);
      setQuery("");
      form.reset({ reason: "", justification: "" });
      setAnnouncement("Ajuste registrado com sucesso.");
    } catch (error) {
      showApiError(error);
    }
  };

  // ---- totais (só conferência visual; quem calcula é a API) ----
  const impacts = lines.map((line) => {
    const material = byId.get(line.materialId);
    if (!material || quantityError(line.quantity, material.unidade)) return null;
    if (isNegative(line.quantity)) return impactCents(line.quantity, material.custo_medio);
    return priceError(line.unit_price) ? null : impactCents(line.quantity, line.unit_price);
  });
  const positive = impacts.reduce<bigint>(
    (sum, value) => (value !== null && value > BigInt(0) ? sum + value : sum),
    BigInt(0),
  );
  const negative = impacts.reduce<bigint>(
    (sum, value) => (value !== null && value < BigInt(0) ? sum + value : sum),
    BigInt(0),
  );
  const busy = isSubmitting || create.isPending;
  const reasonError = errors.reason?.message;
  const justificationError = errors.justification?.message;

  return (
    <section className="p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-xl font-bold text-[#111827]">
          <SlidersHorizontal aria-hidden className="h-5 w-5 text-[#2563eb]" />
          Ajuste de estoque
        </h1>
        {/* O RF10 não prevê rascunho e a API não tem endpoint para isso, então o botão "Salvar Rascunho" do protótipo não existe. */}
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="px-3 text-[13px] font-medium text-[#374151]"
          onClick={cancelOperation}
        >
          <X aria-hidden />
          Cancelar operação
        </Button>
      </div>

      {ADJUSTMENTS_MOCK && (
        <p role="note" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Modo demonstração: os materiais, os saldos e o registro do ajuste usam dados simulados, porque a API de ajuste
          ainda não foi entregue. Nada é gravado no banco, e os saldos voltam ao normal quando a página é recarregada.
        </p>
      )}
      {formError && (
        <p
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
        >
          <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {formError}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          <CircleCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong className="font-semibold">Ajuste registrado com sucesso.</strong> {success}
          </span>
        </p>
      )}

      <form aria-label="Ajuste de estoque" noValidate onSubmit={onSubmit} className="grid gap-4">
        <section aria-labelledby="params-title" className="rounded-lg border border-[#e5e7eb] bg-white">
          <div className="border-b border-[#eef0f3] px-4 py-3">
            <h2 id="params-title" className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#1f2937]">
              1. Parâmetros do ajuste
            </h2>
          </div>
          <div className="max-w-md p-4">
            <SelectField
              id="reason"
              label="Motivo *"
              aria-required="true"
              error={reasonError}
              {...form.register("reason")}
            >
              <option value="">Selecione o motivo</option>
              {REASON_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectField>
          </div>
        </section>

        <section aria-labelledby="items-title" className="rounded-lg border border-[#e5e7eb] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef0f3] px-4 py-3">
            <h2 id="items-title" className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#1f2937]">
              2. Materiais ajustados
            </h2>
            <p className="text-xs text-[#4b5563]">
              Itens:{" "}
              <span className="rounded bg-[#eef2f7] px-1.5 py-0.5 font-mono font-semibold text-[#111827]">
                {pad(lines.length)}
              </span>
            </p>
          </div>

          <div className="border-b border-[#eef0f3] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[280px] max-w-[520px] flex-1">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8a93a2]"
                />
                <Input
                  id="material-search"
                  type="search"
                  aria-label="Buscar material por código ou descrição"
                  placeholder={
                    materials.isPending ? "Carregando materiais…" : "Buscar material por código ou descrição"
                  }
                  autoComplete="off"
                  disabled={!materials.isSuccess}
                  className={`${inputBase} pl-8`}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault(); // Enter aqui adiciona o material, não envia o ajuste.
                      if (matches[0]) addLine(matches[0]);
                    }
                    if (event.key === "Escape") setQuery("");
                  }}
                />
              </div>
              <Button
                id="add-line"
                type="button"
                size="lg"
                className="px-3 text-[13px] font-semibold"
                disabled={!matches.length}
                onClick={() => matches[0] && addLine(matches[0])}
              >
                <Plus aria-hidden />
                Adicionar
              </Button>
            </div>

            {materials.isError && (
              <p role="alert" className="mt-2 text-[11px] font-medium text-red-600">
                Não foi possível carregar os materiais. Atualize a página para tentar de novo.
              </p>
            )}
            {query.trim() !== "" &&
              (matches.length > 0 ? (
                <ul aria-label="Materiais encontrados" className="mt-2 grid max-w-[520px] gap-1">
                  {matches.map((material) => (
                    <li key={material.id}>
                      <button
                        type="button"
                        onClick={() => addLine(material)}
                        className="flex w-full items-center justify-between gap-3 rounded-md border border-[#e5e7eb] bg-white px-3 py-2 text-left text-[13px] hover:bg-[#f5f8ff] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        <span>
                          <span className="font-mono text-[#2563eb]">{material.codigo}</span> {material.descricao}
                        </span>
                        <span className="shrink-0 text-xs text-[#6b7280]">
                          Saldo {formatQuantity(material.saldo_atual, material.unidade)} {material.unidade}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[11px] text-[#6b7280]">
                  Nenhum material ativo encontrado para “{query.trim()}”, ou ele já está no ajuste.
                </p>
              ))}
            {itemsError && (
              <p role="alert" className="mt-2 text-[11px] font-medium text-red-600">
                {itemsError}
              </p>
            )}
          </div>

          <Table>
            <TableCaption className="sr-only">
              Materiais do ajuste, com quantidade sinalizada e impacto financeiro
            </TableCaption>
            <TableHeader className="bg-[#f8fafc]">
              <TableRow>
                {["Código", "Descrição do item", "Localização"].map((title) => (
                  <TableHead
                    key={title}
                    scope="col"
                    className="px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-[#374151]"
                  >
                    {title}
                  </TableHead>
                ))}
                {["Saldo anterior", "Quantidade", "Valor unitário", "Impacto total"].map((title) => (
                  <TableHead
                    key={title}
                    scope="col"
                    className="px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-[#374151]"
                  >
                    {title}
                  </TableHead>
                ))}
                <TableHead
                  scope="col"
                  className="px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-[#374151]"
                >
                  Ações
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="px-4 py-8 text-center text-sm text-[#6b7280]">
                    Nenhum material no ajuste. Busque pelo código ou pela descrição e use “Adicionar”.
                  </TableCell>
                </TableRow>
              ) : (
                lines.map((line, index) => {
                  const material = byId.get(line.materialId);
                  if (!material) return null;
                  const impact = impacts[index];
                  const quantityState = quantityError(line.quantity, material.unidade)
                    ? null
                    : isNegative(line.quantity)
                      ? "negative"
                      : "positive";
                  return (
                    <TableRow key={line.key}>
                      <TableCell className="px-3 py-3 font-mono text-[13px] text-[#2563eb]">
                        {material.codigo}
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-normal text-[13px] font-medium text-[#111827]">
                        {material.descricao}
                      </TableCell>
                      <TableCell className="px-3 py-3 font-mono text-xs whitespace-normal text-[#4b5563]">
                        {material.localizacao}
                      </TableCell>
                      <TableCell className="px-3 py-3 text-right font-mono text-[13px] text-[#374151]">
                        {formatQuantity(material.saldo_atual, material.unidade)} {material.unidade}
                      </TableCell>
                      <TableCell className="px-3 py-3 align-top">
                        <div className="ml-auto grid w-[150px] gap-1">
                          <div className="flex items-center gap-1.5">
                            <Input
                              id={`line-${line.key}-quantity`}
                              aria-label={`Quantidade de ${material.descricao}`}
                              aria-invalid={!!line.errors.quantity}
                              aria-describedby={line.errors.quantity ? `line-${line.key}-quantity-error` : undefined}
                              inputMode="text"
                              autoComplete="off"
                              placeholder="+5 ou -3"
                              className={`${inputBase} text-right font-mono`}
                              value={line.quantity}
                              onChange={(event) => patchLine(line.key, "quantity", event.target.value)}
                            />
                            <span className="text-xs text-[#6b7280]">{material.unidade}</span>
                          </div>
                          {quantityState && (
                            <span
                              className={`text-right text-[11px] font-semibold ${quantityState === "positive" ? "text-emerald-700" : "text-red-700"}`}
                            >
                              {quantityState === "positive" ? "Sobra (ajuste positivo)" : "Perda (ajuste negativo)"}
                            </span>
                          )}
                          {line.errors.quantity && (
                            <p
                              id={`line-${line.key}-quantity-error`}
                              className="text-[11px] font-medium leading-4 text-red-600"
                            >
                              {line.errors.quantity}
                            </p>
                          )}
                          {line.errors.material && (
                            <p className="text-[11px] font-medium leading-4 text-red-600">{line.errors.material}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-3 align-top text-right">
                        {quantityState === "positive" ? (
                          <div className="ml-auto grid w-[120px] gap-1">
                            <Input
                              id={`line-${line.key}-unit_price`}
                              aria-label={`Valor unitário de ${material.descricao}`}
                              aria-invalid={!!line.errors.unit_price}
                              aria-describedby={
                                line.errors.unit_price ? `line-${line.key}-unit_price-error` : undefined
                              }
                              inputMode="decimal"
                              autoComplete="off"
                              placeholder="0,00"
                              className={`${inputBase} text-right font-mono`}
                              value={line.unit_price}
                              onChange={(event) => patchLine(line.key, "unit_price", event.target.value)}
                            />
                            {line.errors.unit_price && (
                              <p
                                id={`line-${line.key}-unit_price-error`}
                                className="text-left text-[11px] font-medium leading-4 text-red-600"
                              >
                                {line.errors.unit_price}
                              </p>
                            )}
                          </div>
                        ) : quantityState === "negative" ? (
                          <span className="font-mono text-[13px] text-[#374151]" title="Custo médio atual">
                            {money(impactCents("1", material.custo_medio))}
                          </span>
                        ) : (
                          <span aria-hidden className="text-[#9ca3af]">
                            —
                          </span>
                        )}
                      </TableCell>
                      <TableCell
                        className={`px-3 py-3 text-right font-mono text-[13px] font-semibold ${
                          impact === null ? "text-[#9ca3af]" : impact < BigInt(0) ? "text-red-700" : "text-emerald-700"
                        }`}
                      >
                        {impact === null ? "—" : signed(impact)}
                      </TableCell>
                      <TableCell className="px-3 py-3 text-right align-top">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="text-red-700"
                          aria-label={`Remover ${material.descricao}`}
                          onClick={() => removeLine(line.key)}
                        >
                          Remover
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </section>

        <section aria-labelledby="justification-title" className="rounded-lg border border-[#e5e7eb] bg-white p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <Label htmlFor="justification" id="justification-title" className="text-xs font-semibold text-[#374151]">
              Justificativa <span aria-hidden>*</span>
            </Label>
            <span className="text-[11px] text-[#6b7280]">
              Mínimo: {JUSTIFICATION_MIN} caracteres ({justification.trim().length}/{JUSTIFICATION_MIN})
            </span>
          </div>
          <textarea
            id="justification"
            rows={3}
            aria-required="true"
            aria-invalid={!!justificationError}
            aria-describedby={justificationError ? "justification-error" : undefined}
            placeholder="Descreva o motivo do ajuste, por exemplo a divergência apurada na contagem física."
            className="w-full resize-y rounded-lg border border-input bg-white px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
            {...form.register("justification")}
          />
          {justificationError && (
            <p id="justification-error" className="mt-1 text-[11px] font-medium text-red-600">
              {justificationError}
            </p>
          )}
        </section>

        <section
          aria-labelledby="summary-title"
          className="ml-auto w-full max-w-[560px] rounded-lg border border-[#e5e7eb] bg-white p-4"
        >
          <h2 id="summary-title" className="mb-3 text-[11px] font-bold uppercase tracking-[0.06em] text-[#1f2937]">
            Resumo do ajuste
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-[10px] font-semibold uppercase text-[#6b7280]">Linhas ajustadas</dt>
              <dd className="font-mono font-semibold text-[#111827]">{pad(lines.length)}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase text-[#6b7280]">Impacto positivo (+)</dt>
              <dd className="font-mono font-semibold text-emerald-700" aria-label="Impacto positivo">
                {signed(positive)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase text-[#6b7280]">Impacto negativo (-)</dt>
              <dd className="font-mono font-semibold text-red-700" aria-label="Impacto negativo">
                {signed(negative)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase text-[#6b7280]">Saldo financeiro líquido</dt>
              <dd className="font-mono font-semibold text-[#111827]" aria-label="Saldo financeiro líquido">
                {signed(positive + negative)}
              </dd>
            </div>
          </dl>
          <div className="mt-4 flex justify-end">
            <Button type="submit" size="lg" disabled={busy} className="px-4 text-[13px] font-semibold">
              <CircleCheck aria-hidden />
              Registrar ajuste
            </Button>
          </div>
        </section>
      </form>

      <p role="status" className="sr-only">
        {announcement}
      </p>
    </section>
  );
}
