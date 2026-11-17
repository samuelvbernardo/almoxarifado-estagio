"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSetSupplierActive, useSuppliers, type Supplier, type SupplierStatus } from "@/services/suppliers";
import { formatCnpj, normalizeCnpj } from "@/utils/cnpj";

import { SupplierForm } from "./SupplierForm";

const PAGE_SIZE = 20; // mesmo tamanho de página da API

const headClass = "px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#374151]";
const rowButton = "h-7 rounded-md px-2.5 text-xs font-medium";

/** Sem acento e sem maiúsculas, para a busca achar "farmaceutica" em "Farmacêutica". */
const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function SuppliersPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<SupplierStatus>("ativos");
  const [page, setPage] = useState(1);
  // O formulário é montado de novo a cada abertura (key), então nunca sobra texto digitado de antes.
  const [dialog, setDialog] = useState<{ supplier?: Supplier; key: number }>();
  const { data, isPending, isError } = useSuppliers(status);
  const setActive = useSetSupplierActive();

  const filtered = useMemo(() => {
    const text = plain(search);
    const cnpj = normalizeCnpj(search);
    return (data ?? []).filter(
      (supplier) => !text || plain(supplier.razao_social).includes(text) || (cnpj && supplier.cnpj.includes(cnpj)),
    );
  }, [data, search]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const start = (current - 1) * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);

  const open = (supplier?: Supplier) => setDialog({ supplier, key: Date.now() });
  const close = () => setDialog(undefined);

  const toggle = (supplier: Supplier) =>
    setActive.mutate(
      { id: supplier.id, active: !supplier.is_active },
      {
        onSuccess: () => toast.success(supplier.is_active ? "Fornecedor inativado." : "Fornecedor reativado."),
        onError: (error) => toast.error(error.message),
      },
    );

  return (
    <section className="p-6">
      <div className="mb-5 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-[#111827]">Fornecedores</h1>
        <Button size="lg" className="px-4 text-[13px] font-semibold" onClick={() => open()}>
          Cadastrar fornecedor
        </Button>
      </div>

      <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-[#e5e7eb] bg-white p-3">
        <div className="relative w-full max-w-[358px]">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
          <Input
            type="search"
            aria-label="Buscar por razão social ou CNPJ"
            placeholder="Buscar por razão social ou CNPJ"
            className="h-9 border-[#d1d5db] bg-[#f3f4f6]! pl-9 text-sm"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="flex items-center gap-2 text-sm text-[#374151]">
          <label htmlFor="situacao">Situação:</label>
          <div className="relative">
            <select
              id="situacao"
              className="h-9 w-[110px] appearance-none rounded-md border border-[#d1d5db] bg-white pl-3 pr-8 text-sm font-medium text-[#111827] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as SupplierStatus);
                setPage(1);
              }}
            >
              <option value="ativos">Ativos</option>
              <option value="inativos">Inativos</option>
            </select>
            <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
          </div>
        </div>
      </div>

      <Modal
        open={!!dialog}
        onOpenChange={(isOpen) => !isOpen && close()}
        title={dialog?.supplier ? "Editar fornecedor" : "Cadastrar fornecedor"}
        description={
          dialog?.supplier
            ? "Altere os dados do fornecedor."
            : "Informe razão social, CNPJ, telefone e e-mail para cadastrar um fornecedor."
        }
      >
        {dialog && <SupplierForm key={dialog.key} supplier={dialog.supplier} onDone={close} />}
      </Modal>

      <div className="overflow-hidden rounded-lg border border-[#e5e7eb] bg-white">
        <Table>
          <TableCaption className="sr-only">Fornecedores {status === "ativos" ? "ativos" : "inativos"}</TableCaption>
          <TableHeader className="bg-[#f1f5f9]">
            <TableRow>
              <TableHead scope="col" className={`${headClass} text-left`}>CNPJ e contato</TableHead>
              <TableHead scope="col" className={`${headClass} text-left`}>Razão social</TableHead>
              <TableHead scope="col" className={`${headClass} text-left`}>Situação</TableHead>
              <TableHead scope="col" className={`${headClass} text-right`}>Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending && (
              <TableRow>
                <TableCell colSpan={4} className="px-4 py-6 text-center text-sm text-[#6b7280]">
                  Carregando…
                </TableCell>
              </TableRow>
            )}
            {isError && (
              <TableRow>
                <TableCell colSpan={4} role="alert" className="px-4 py-6 text-center text-sm text-destructive">
                  Não foi possível carregar os fornecedores. Tente de novo.
                </TableCell>
              </TableRow>
            )}
            {!isPending && !isError && filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="px-4 py-6 text-center text-sm text-[#6b7280]">
                  Nenhum fornecedor encontrado.
                </TableCell>
              </TableRow>
            )}
            {visible.map((supplier) => (
              <TableRow key={supplier.id} className="hover:bg-[#fafbff]">
                <TableCell className="px-4 py-3 align-top whitespace-normal">
                  <div className="font-mono text-[13px] font-semibold text-[#111827]">{formatCnpj(supplier.cnpj)}</div>
                  <div className="mt-0.5 text-xs leading-4 text-[#6b7280]">
                    {supplier.telefone} •<br />
                    {supplier.email}
                  </div>
                </TableCell>
                <TableCell className="px-4 py-3 text-[13px] font-semibold text-[#111827]">{supplier.razao_social}</TableCell>
                <TableCell className="px-4 py-3">
                  <span
                    className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-semibold ${
                      supplier.is_active
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-slate-300 bg-slate-100 text-slate-700"
                    }`}
                  >
                    {supplier.is_active ? "Ativo" : "Inativo"}
                  </span>
                </TableCell>
                <TableCell className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className={`${rowButton} border-[#d1d5db] text-[#374151]`}
                      aria-label={`Editar ${supplier.razao_social}`}
                      onClick={() => open(supplier)}
                    >
                      Editar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={setActive.isPending}
                      className={`${rowButton} ${
                        supplier.is_active
                          ? "border-red-200 bg-red-50! text-red-600 hover:bg-red-100!"
                          : "border-emerald-200 bg-emerald-50! text-emerald-700 hover:bg-emerald-100!"
                      }`}
                      aria-label={`${supplier.is_active ? "Inativar" : "Reativar"} ${supplier.razao_social}`}
                      onClick={() => toggle(supplier)}
                    >
                      {supplier.is_active ? "Inativar" : "Reativar"}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e7eb] px-4 py-3 text-[13px] text-[#4b5563]">
          <span>
            Mostrando <strong className="font-semibold text-[#111827]">{filtered.length ? `${start + 1} - ${start + visible.length}` : 0}</strong> de{" "}
            <strong className="font-semibold text-[#111827]">{filtered.length}</strong> fornecedores cadastrados
          </span>
          {pages > 1 && (
            <nav aria-label="Paginação" className="flex items-center gap-2">
              <Button variant="outline" size="icon-sm" aria-label="Página anterior" disabled={current === 1} onClick={() => setPage(current - 1)}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span aria-current="page" className="flex h-7 min-w-7 items-center justify-center rounded-md border border-[#dfe5ec] bg-white px-2 text-sm font-medium text-[#374151]">
                {current}
              </span>
              <Button variant="outline" size="icon-sm" aria-label="Próxima página" disabled={current === pages} onClick={() => setPage(current + 1)}>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </nav>
          )}
          <span className="text-xs italic text-[#6b7280]">
            Os registros inativados preservam o histórico em entradas e fichas Kardex (RN05).
          </span>
        </div>
      </div>
    </section>
  );
}
