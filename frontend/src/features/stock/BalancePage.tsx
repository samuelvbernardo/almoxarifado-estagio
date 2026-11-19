"use client";

import { useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/services/api";
import { BALANCE_MOCK, PAGE_SIZE, useBalance, useBalanceCategories } from "@/services/stock";

import { formatCount, formatQuantity, isBelowMinimum, pageItems } from "./quantity";
import { useDebouncedValue } from "./useDebouncedValue";

const head = "px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#374151]";
const COLUMNS = 6;

/**
 * Consulta de saldo (RF11). Tela só de leitura: não há campo, botão nem ação que altere saldo (RN01).
 * Busca (descrição ou código), categoria e página são enviadas à API; a tela nunca baixa o catálogo inteiro (RNF11).
 */
export function BalancePage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [pageState, setPageState] = useState({ key: "", page: 1 });
  const searchRef = useRef<HTMLInputElement>(null);

  // A busca só vai à API 300 ms depois da última tecla. Mudou a busca ou a categoria, volta para a página 1.
  const term = useDebouncedValue(search.trim());
  const filtersKey = `${term}|${category}`;
  const page = pageState.key === filtersKey ? pageState.page : 1;
  const goTo = (next: number) => setPageState({ key: filtersKey, page: next });

  const { data, error, isPending, isError, isFetching, isPlaceholderData, refetch } = useBalance({ search: term, categoria: category, page });
  const categories = useBalanceCategories();

  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const first = count ? (page - 1) * PAGE_SIZE + 1 : 0;
  const last = count ? first + rows.length - 1 : 0;

  const filtered = term !== "" || category !== "";
  const categoryName = categories.data?.find((item) => String(item.id) === category)?.name ?? "selecionada";
  const emptyMessage = !filtered
    ? "Nenhum material cadastrado."
    : term && category
      ? `Nenhum material encontrado para “${term}” na categoria ${categoryName}.`
      : term
        ? `Nenhum material encontrado para “${term}”.`
        : `Nenhum material na categoria ${categoryName}.`;

  const clearFilters = () => {
    setSearch("");
    setCategory("");
    searchRef.current?.focus();
  };

  return (
    <section className="p-6">
      <h1 className="mb-4 text-[22px] font-bold text-[#111827]">Consulta de saldo</h1>

      {BALANCE_MOCK && (
        <p role="note" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Modo demonstração: os saldos desta tela são simulados, porque a API de consulta de saldo ainda não foi entregue.
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-[#e5e7eb] bg-white p-3">
        <div className="relative min-w-[260px] flex-1">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
          <Input
            ref={searchRef}
            type="search"
            aria-label="Buscar por descrição ou código"
            placeholder="Buscar por descrição ou código"
            autoComplete="off"
            className="h-9 border-[#d1d5db] pl-9 text-sm"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="relative w-[240px]">
          <select
            aria-label="Categoria"
            className="h-9 w-full appearance-none rounded-lg border border-[#d1d5db] bg-white pl-3 pr-8 text-sm text-[#374151] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">Todas as categorias</option>
            {categories.data?.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
            {categories.isError && <option disabled>Não foi possível carregar as categorias</option>}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b7280]" />
        </div>
      </div>

      <div aria-busy={isFetching} className="overflow-hidden rounded-lg border border-[#e5e7eb] bg-white">
        <Table className={isPlaceholderData ? "opacity-60" : undefined}>
          <TableCaption className="sr-only">Saldo atual dos materiais</TableCaption>
          <TableHeader className="bg-[#f1f5f9]">
            <TableRow>
              <TableHead scope="col" className={`${head} w-32 text-left`}>Código</TableHead>
              <TableHead scope="col" className={`${head} text-left`}>Descrição</TableHead>
              <TableHead scope="col" className={`${head} w-60 text-left`}>Localização</TableHead>
              <TableHead scope="col" className={`${head} w-28 text-right`}>Saldo</TableHead>
              <TableHead scope="col" className={`${head} w-32 text-right`}>Est. mínimo</TableHead>
              <TableHead scope="col" className={`${head} w-40 text-center`}>Aviso</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isError ? (
              <TableRow>
                <TableCell colSpan={COLUMNS} role="alert" className="px-4 py-8 text-center text-sm text-red-700">
                  <p className="flex items-center justify-center gap-2 font-medium">
                    <CircleAlert aria-hidden className="h-4 w-4" />
                    {error instanceof ApiError
                      ? "Não foi possível carregar o saldo dos materiais. Tente de novo."
                      : "Falha de conexão: não foi possível falar com o servidor. Verifique sua conexão e tente de novo."}
                  </p>
                  <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
                    Tentar de novo
                  </Button>
                </TableCell>
              </TableRow>
            ) : isPending ? (
              <TableRow>
                <TableCell colSpan={COLUMNS} className="px-4 py-8 text-center text-sm text-[#6b7280]">
                  Carregando saldos…
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={COLUMNS} className="px-4 py-8 text-center text-sm text-[#6b7280]">
                  <p>{emptyMessage}</p>
                  {filtered && (
                    <Button type="button" variant="outline" size="sm" className="mt-3" onClick={clearFilters}>
                      Limpar busca e filtros
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const below = isBelowMinimum(row.saldo_atual, row.estoque_minimo);
                return (
                  <TableRow key={row.id} className={below ? "bg-[#fff8f8] hover:bg-[#fff1f1]" : "hover:bg-[#fafbff]"}>
                    <TableCell className={`px-4 py-3 font-mono text-[13px] font-bold ${below ? "text-red-600" : "text-[#111827]"}`}>{row.codigo}</TableCell>
                    <TableCell className="px-4 py-3 whitespace-normal">
                      <div className="text-[13px] font-medium text-[#111827]">{row.descricao}</div>
                      <div className="mt-0.5 text-xs text-[#6b7280]">{row.categoria_nome}</div>
                    </TableCell>
                    <TableCell className="px-4 py-3 whitespace-normal text-[13px] text-[#4b5563]">{row.localizacao}</TableCell>
                    <TableCell className={`px-4 py-3 text-right font-mono text-[13px] font-bold ${below ? "text-red-600" : "text-[#111827]"}`}>
                      {formatQuantity(row.saldo_atual, row.unidade)} {row.unidade}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right font-mono text-[13px] text-[#6b7280]">
                      {formatQuantity(row.estoque_minimo, row.unidade)} {row.unidade}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-center">
                      {below ? (
                        <span className="inline-flex rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">Abaixo do mínimo</span>
                      ) : (
                        <>
                          <span aria-hidden className="text-[#9ca3af]">—</span>
                          <span className="sr-only">Sem aviso</span>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e7eb] px-4 py-3 text-[13px] text-[#4b5563]">
          <span>
            {isPlaceholderData ? (
              "Atualizando resultados…"
            ) : (
              <>
                Mostrando <strong className="font-mono font-semibold text-[#111827]">{first ? `${formatCount(first)} - ${formatCount(last)}` : 0}</strong> de{" "}
                <strong className="font-mono font-semibold text-[#111827]">{formatCount(count)}</strong> materiais
              </>
            )}
          </span>
          {pages > 1 && (
            <nav aria-label="Paginação" className="flex items-center gap-1.5">
              <Button type="button" variant="outline" size="sm" className="h-7 min-w-7 px-2" aria-label="Página anterior" disabled={page <= 1} onClick={() => goTo(page - 1)}>
                <ChevronLeft aria-hidden className="h-3.5 w-3.5" />
              </Button>
              {pageItems(page, pages).map((item, index) =>
                item === "gap" ? (
                  <span key={`gap-${index}`} aria-hidden className="px-1 text-[#9ca3af]">…</span>
                ) : (
                  <Button
                    key={item}
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Página ${item}`}
                    aria-current={item === page ? "page" : undefined}
                    className={`h-7 min-w-7 px-2 text-xs font-medium ${item === page ? "border-[#2563eb]! bg-[#2563eb]! text-white" : "text-[#374151]"}`}
                    onClick={() => goTo(item)}
                  >
                    {item}
                  </Button>
                ),
              )}
              <Button type="button" variant="outline" size="sm" className="h-7 min-w-7 px-2" aria-label="Próxima página" disabled={page >= pages} onClick={() => goTo(page + 1)}>
                <ChevronRight aria-hidden className="h-3.5 w-3.5" />
              </Button>
            </nav>
          )}
        </div>
      </div>

      <p role="status" className="sr-only">
        {isPending || isError || isPlaceholderData ? "" : `${formatCount(count)} materiais encontrados.`}
      </p>
    </section>
  );
}
