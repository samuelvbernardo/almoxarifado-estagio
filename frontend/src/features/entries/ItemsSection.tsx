"use client";

import { Clock, Package, Plus, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { EntryMaterial } from "@/services/entries";

import { formatCents, formatPrice, formatQuantity, lineTotalCents } from "./rules";
import type { ItemErrors, ItemField } from "./schemas";

export type ItemDraft = { material: string; quantity: string; unit_price: string };
export type Item = ItemDraft & {
  key: number;
  /** "edit" = linha em preenchimento (ainda não confirmada); "view" = confirmada e pronta para o envio. */
  mode: "view" | "edit";
  /** Valores de antes de "Editar", para o "Cancelar" voltar a eles. */
  saved?: ItemDraft;
  errors: ItemErrors;
};

type Props = {
  items: Item[];
  materials: EntryMaterial[];
  materialsState: "loading" | "error" | "ready";
  error?: string;
  onAdd: () => void;
  onChange: (key: number, field: ItemField, value: string) => void;
  onSave: (key: number) => void;
  onEdit: (key: number) => void;
  onCancel: (key: number) => void;
  onRemove: (key: number) => void;
};

const pad = (value: number) => String(value).padStart(2, "0");
const head = "px-3 py-3 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#374151]";
const cell = "px-3 py-3 align-middle";
const control =
  "h-9 w-full rounded-lg border border-[#d1d5db] bg-white px-2 text-sm text-[#111827] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20";
const unitTag = "inline-flex rounded bg-[#e5e7eb] px-2 py-0.5 text-[10px] font-semibold text-[#374151]";
const rowButton = "h-7 rounded-md px-2.5 text-xs font-medium";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 flex items-start gap-1 text-[11px] font-medium leading-4 text-red-600">
      <TriangleAlert aria-hidden className="mt-px h-3 w-3 shrink-0" />
      {message}
    </p>
  );
}

export function ItemsSection({ items, materials, materialsState, error, onAdd, onChange, onSave, onEdit, onCancel, onRemove }: Props) {
  const byId = new Map(materials.map((material) => [String(material.id), material]));
  const sorted = [...materials].sort((a, b) => a.descricao.localeCompare(b.descricao, "pt-BR"));
  const pending = items.flatMap((item, index) => (item.mode === "edit" ? [pad(index + 1)] : []));
  const noMaterials = materialsState === "ready" && materials.length === 0;

  return (
    <section aria-labelledby="items-title" className="mb-4 rounded-lg border border-[#e5e7eb] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[#eef0f3] px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 id="items-title" className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.06em] text-[#1f2937]">
            <Package aria-hidden className="h-4 w-4 text-[#2563eb]" />
            2. Itens da entrada
          </h2>
          <span className="rounded bg-[#e5e7eb] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#374151]">
            {items.length} {items.length === 1 ? "item listado" : "itens listados"}
          </span>
        </div>
        <Button
          id="add-item"
          type="button"
          size="lg"
          disabled={materialsState !== "ready" || noMaterials}
          className="bg-[#2563eb]! px-3 text-[13px] font-semibold text-white hover:bg-[#1d4ed8]!"
          onClick={onAdd}
        >
          <Plus aria-hidden />
          Adicionar item
        </Button>
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-2 border-b border-red-100 bg-red-50 px-4 py-2 text-sm font-medium text-red-700">
          <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />
          {error}
        </p>
      )}
      {materialsState === "error" && (
        <p role="alert" className="border-b border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700">
          Não foi possível carregar os materiais. Atualize a página para tentar de novo.
        </p>
      )}
      {noMaterials && (
        <p className="border-b border-[#eef0f3] px-4 py-2 text-sm text-[#6b7280]">
          Nenhum material ativo cadastrado. Cadastre ou reative um material para registrar entradas.
        </p>
      )}

      <Table>
        <TableHeader className="bg-[#f8fafc]">
          <TableRow>
            <TableHead scope="col" className={`${head} w-14 text-left`}>Item</TableHead>
            <TableHead scope="col" className={`${head} w-28 text-left`}>Código</TableHead>
            <TableHead scope="col" className={`${head} text-left`}>Descrição</TableHead>
            <TableHead scope="col" className={`${head} w-20 text-center`}>Unidade</TableHead>
            <TableHead scope="col" className={`${head} w-40 text-center`}>Quantidade</TableHead>
            <TableHead scope="col" className={`${head} w-32 text-right`}>Valor unitário (R$)</TableHead>
            <TableHead scope="col" className={`${head} w-28 text-right`}>Valor total (R$)</TableHead>
            <TableHead scope="col" className={`${head} w-44 text-right`}>Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} className="px-4 py-6 text-center text-sm text-[#6b7280]">
                Nenhum item adicionado. Use “Adicionar item” para incluir os materiais da nota fiscal.
              </TableCell>
            </TableRow>
          )}
          {items.map((item, index) => {
            const line = pad(index + 1);
            const id = (field: string) => `item-${item.key}-${field}`;
            const material = byId.get(item.material);
            const hasErrors = Object.values(item.errors).some(Boolean);

            if (item.mode === "view") {
              const total = lineTotalCents(item.quantity, item.unit_price, material?.unidade);
              return (
                <TableRow key={item.key} className="hover:bg-[#fafbff]">
                  <TableCell className={`${cell} text-xs text-[#6b7280]`}>{line}</TableCell>
                  <TableCell className={`${cell} text-xs font-semibold text-[#2563eb]`}>{material?.codigo}</TableCell>
                  <TableCell className={`${cell} whitespace-normal text-[13px] text-[#111827]`}>{material?.descricao}</TableCell>
                  <TableCell className={`${cell} text-center`}>{material && <span className={unitTag}>{material.unidade}</span>}</TableCell>
                  <TableCell className={`${cell} text-center text-[13px] font-semibold text-[#111827]`}>
                    {material && formatQuantity(item.quantity, material.unidade)}
                  </TableCell>
                  <TableCell className={`${cell} text-right text-[13px] text-[#4b5563]`}>{formatPrice(item.unit_price)}</TableCell>
                  <TableCell className={`${cell} text-right text-[13px] font-semibold text-[#111827]`}>
                    {total !== null && formatCents(total)}
                  </TableCell>
                  <TableCell className={cell}>
                    <div className="flex justify-end gap-2">
                      <Button id={id("edit")} type="button" variant="outline" size="sm" className={`${rowButton} border-[#d1d5db] text-[#374151]`} aria-label={`Editar linha ${line}`} onClick={() => onEdit(item.key)}>
                        Editar
                      </Button>
                      <Button type="button" variant="outline" size="sm" className={`${rowButton} border-red-200 bg-red-50! text-red-600 hover:bg-red-100!`} aria-label={`Remover linha ${line}`} onClick={() => onRemove(item.key)}>
                        Remover
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            }

            const total = lineTotalCents(item.quantity, item.unit_price, material?.unidade);
            return (
              <TableRow
                key={item.key}
                className="bg-[#f8faff] hover:bg-[#f8faff]"
                onKeyDown={(event) => {
                  // Enter num campo da linha confirma a linha (não envia a nota); Esc cancela a edição.
                  if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
                    event.preventDefault();
                    onSave(item.key);
                  }
                  if (event.key === "Escape") onCancel(item.key);
                }}
              >
                <TableCell className={`${cell} border-l-4 text-xs font-semibold ${hasErrors ? "border-l-red-500 text-red-600" : "border-l-[#2563eb] text-[#2563eb]"}`}>
                  {line}
                </TableCell>
                <TableCell className={cell}>
                  <span className="inline-flex h-9 min-w-[88px] items-center rounded-lg border border-[#d1d5db] bg-white px-2 font-mono text-xs text-[#111827]">
                    {material?.codigo ?? "—"}
                  </span>
                </TableCell>
                <TableCell className={`${cell} align-top`}>
                  <select
                    id={id("material")}
                    aria-label={`Material da linha ${line}`}
                    aria-required="true"
                    aria-invalid={!!item.errors.material}
                    aria-describedby={item.errors.material ? id("material-error") : undefined}
                    className={control}
                    value={item.material}
                    onChange={(event) => onChange(item.key, "material", event.target.value)}
                  >
                    <option value="">{materialsState === "loading" ? "Carregando materiais…" : "Selecione o material"}</option>
                    {sorted.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.codigo} - {option.descricao}
                      </option>
                    ))}
                  </select>
                  <FieldError id={id("material-error")} message={item.errors.material} />
                </TableCell>
                <TableCell className={`${cell} text-center`}>{material ? <span className={unitTag}>{material.unidade}</span> : "—"}</TableCell>
                <TableCell className={`${cell} align-top`}>
                  <Input
                    id={id("quantity")}
                    aria-label={`Quantidade da linha ${line}`}
                    aria-required="true"
                    aria-invalid={!!item.errors.quantity}
                    aria-describedby={item.errors.quantity ? id("quantity-error") : undefined}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={material && material.unidade !== "KG" && material.unidade !== "LTS" ? "0" : "0,000"}
                    className="h-9 text-center text-sm font-semibold"
                    value={item.quantity}
                    onChange={(event) => onChange(item.key, "quantity", event.target.value)}
                  />
                  <FieldError id={id("quantity-error")} message={item.errors.quantity} />
                </TableCell>
                <TableCell className={`${cell} align-top`}>
                  <Input
                    id={id("unit_price")}
                    aria-label={`Valor unitário da linha ${line}`}
                    aria-required="true"
                    aria-invalid={!!item.errors.unit_price}
                    aria-describedby={item.errors.unit_price ? id("unit_price-error") : undefined}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0,00"
                    className="h-9 text-right text-sm"
                    value={item.unit_price}
                    onChange={(event) => onChange(item.key, "unit_price", event.target.value)}
                  />
                  <FieldError id={id("unit_price-error")} message={item.errors.unit_price} />
                </TableCell>
                <TableCell className={`${cell} text-right text-[13px] font-semibold ${total === null ? "text-red-600" : "text-[#111827]"}`}>
                  {formatCents(total ?? BigInt(0))}
                </TableCell>
                <TableCell className={cell}>
                  <div className="flex justify-end gap-2">
                    <Button type="button" size="sm" className={`${rowButton} bg-[#2563eb]! text-white hover:bg-[#1d4ed8]!`} aria-label={`Salvar linha ${line}`} onClick={() => onSave(item.key)}>
                      Salvar
                    </Button>
                    <Button type="button" size="sm" className={`${rowButton} bg-[#e5e7eb]! text-[#374151] hover:bg-[#d1d5db]!`} aria-label={`Cancelar edição da linha ${line}`} onClick={() => onCancel(item.key)}>
                      Cancelar
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eef0f3] px-4 py-2.5 text-[11px] text-[#6b7280]">
        <span>
          Mostrando {items.length} de {items.length} registros vinculados
        </span>
        <span aria-live="polite" className="flex items-center gap-1.5 font-medium text-red-600">
          {pending.length > 0 && (
            <>
              <Clock aria-hidden className="h-3.5 w-3.5" />
              {pending.length} {pending.length === 1 ? "item contém" : "itens contêm"} pendência de preenchimento ({pending.length === 1 ? "Linha" : "Linhas"} {pending.join(", ")})
            </>
          )}
        </span>
      </div>
    </section>
  );
}
