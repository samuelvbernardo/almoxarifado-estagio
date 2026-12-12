"use client";

import { useId, useState } from "react";
import { ChevronLeft, ChevronRight, CircleAlert, Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatMoney } from "@/features/consumption/format";
import { formatCount, formatQuantity } from "@/features/stock/quantity";
import { ApiError } from "@/services/api";
import { POSITION_MOCK, usePosition } from "@/services/position";

import { dateError, matchesSearch, todayIso } from "./format";

const PAGE_SIZE = 10;

const head = "px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#374151]";
const label = "mb-1 block text-xs font-semibold text-[#374151]";
const fieldBase =
  "h-9 w-full rounded-lg border border-[#d1d5db] bg-white px-3 text-sm text-[#374151] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-red-500";

// Ao imprimir (ou salvar em PDF pelo navegador), some o menu lateral e a faixa de cima, e a página vira A4 (RF16).
const PRINT_CSS = `
@page { size: A4; margin: 12mm; }
@media print {
  aside, header { display: none !important; }
  body, main { background: #fff !important; }
  main { padding: 0 !important; }
}`;

/**
 * Posição de estoque (RF15). Tela só de leitura: escolhe-se uma data e a API devolve, para cada material, o saldo, o
 * custo médio e o valor daquele dia, além do valor total do estoque. A posição segue a data e a hora gravadas pelo
 * sistema (RN12) e o valor usa o custo médio da data (RN09). Quem calcula é a API: a tela só mostra.
 */
export function PositionPage() {
  const [today] = useState(() => todayIso());
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const error = dateError(date, today);

  const {
    data,
    error: requestError,
    isError,
    isFetching,
    isPlaceholderData,
    refetch,
  } = usePosition({ data: date }, !error);

  const dateId = useId();
  const searchId = useId();

  const report = error ? undefined : data;
  const rows = report ? report.itens.filter((item) => matchesSearch(item, search)) : [];
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const first = (current - 1) * PAGE_SIZE;
  const searching = search.trim() !== "";

  return (
    <section className="report p-6">
      <style>{PRINT_CSS}</style>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold text-[#111827]">Posição de estoque</h1>
        <Button
          type="button"
          variant="outline"
          className="print:hidden"
          disabled={!report || report.itens.length === 0}
          onClick={() => window.print()}
        >
          <Printer aria-hidden />
          Imprimir
        </Button>
      </div>

      {report && (
        <p className="mb-3 hidden text-sm text-[#374151] print:block">
          Almoxarifado Municipal · Posição em {formatDate(report.data)}
          {searching ? ` · Busca: “${search.trim()}”` : ""}
        </p>
      )}

      {POSITION_MOCK && (
        <p
          role="note"
          className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 print:hidden"
        >
          Modo demonstração: os saldos e valores desta tela são simulados, porque a API da posição de estoque ainda não
          foi entregue.
        </p>
      )}

      <form
        aria-label="Filtros do relatório"
        className="mb-4 flex flex-wrap items-start gap-3 rounded-lg border border-[#e5e7eb] bg-white p-3 print:hidden"
        onSubmit={(event) => event.preventDefault()}
        noValidate
      >
        <div className="w-[200px]">
          <label htmlFor={dateId} className={label}>
            Data da posição
          </label>
          <Input
            id={dateId}
            type="date"
            required
            max={today}
            className={fieldBase}
            aria-invalid={!!error}
            aria-describedby={error ? `${dateId}-error` : `${dateId}-hint`}
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setPage(1);
            }}
          />
          {error ? (
            <p id={`${dateId}-error`} className="mt-1 text-xs text-red-600">
              {error}
            </p>
          ) : (
            <p id={`${dateId}-hint`} className="mt-1 text-xs text-[#6b7280]">
              Posição ao fim do dia.
            </p>
          )}
        </div>
        <div className="w-[300px]">
          <label htmlFor={searchId} className={label}>
            Buscar material
          </label>
          <Input
            id={searchId}
            type="search"
            placeholder="Código ou descrição"
            className={fieldBase}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
      </form>

      <div aria-live="polite" aria-busy={isFetching} className={isPlaceholderData ? "opacity-60" : undefined}>
        {error ? (
          <p className="rounded-lg border border-[#e5e7eb] bg-white px-4 py-8 text-center text-sm text-[#6b7280]">
            Corrija a data para ver a posição.
          </p>
        ) : isError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-white px-4 py-8 text-center text-sm text-red-700"
          >
            <p className="flex items-center justify-center gap-2 font-medium">
              <CircleAlert aria-hidden className="h-4 w-4" />
              {requestError instanceof ApiError
                ? "Não foi possível carregar a posição de estoque. Tente de novo."
                : "Falha de conexão: não foi possível falar com o servidor. Verifique sua conexão e tente de novo."}
            </p>
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : !report ? (
          <p className="rounded-lg border border-[#e5e7eb] bg-white px-4 py-8 text-center text-sm text-[#6b7280]">
            Carregando posição…
          </p>
        ) : report.itens.length === 0 ? (
          <div className="rounded-lg border border-[#e5e7eb] bg-white px-4 py-8 text-center text-sm text-[#6b7280]">
            <p>Nenhum material tinha lançamento até {formatDate(report.data)}.</p>
            <p className="mt-1">Escolha uma data mais recente.</p>
          </div>
        ) : (
          <>
            <dl aria-label="Indicadores da posição" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-lg border border-[#e5e7eb] bg-white p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b7280]">
                  Valor total do estoque
                </dt>
                <dd className="mt-1 text-xl font-bold text-[#111827]">{formatMoney(report.valor_total)}</dd>
                <dd className="text-xs text-[#6b7280]">em {formatDate(report.data)}</dd>
              </div>
              <div className="rounded-lg border border-[#e5e7eb] bg-white p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b7280]">Materiais</dt>
                <dd className="mt-1 text-xl font-bold text-[#111827]">{formatCount(report.materiais)}</dd>
              </div>
              <div className="rounded-lg border border-[#e5e7eb] bg-white p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b7280]">Com saldo</dt>
                <dd className="mt-1 text-xl font-bold text-[#111827]">
                  {formatCount(report.materiais - report.sem_saldo)}
                </dd>
              </div>
              <div className="rounded-lg border border-[#e5e7eb] bg-white p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b7280]">Sem saldo</dt>
                <dd className="mt-1 text-xl font-bold text-[#111827]">{formatCount(report.sem_saldo)}</dd>
              </div>
            </dl>

            {rows.length === 0 ? (
              <p className="rounded-lg border border-[#e5e7eb] bg-white px-4 py-8 text-center text-sm text-[#6b7280]">
                Nenhum material encontrado para “{search.trim()}”.
              </p>
            ) : (
              <div className="overflow-hidden rounded-lg border border-[#e5e7eb] bg-white">
                <Table>
                  <TableCaption className="sr-only">Posição de estoque em {formatDate(report.data)}</TableCaption>
                  <TableHeader className="bg-[#f1f5f9]">
                    <TableRow>
                      <TableHead scope="col" className={`${head} w-32 text-left`}>
                        Código
                      </TableHead>
                      <TableHead scope="col" className={`${head} text-left`}>
                        Material
                      </TableHead>
                      <TableHead scope="col" className={`${head} w-40 text-right`}>
                        Saldo
                      </TableHead>
                      <TableHead scope="col" className={`${head} w-36 text-right`}>
                        Custo médio
                      </TableHead>
                      <TableHead scope="col" className={`${head} w-40 text-right`}>
                        Valor
                      </TableHead>
                      <TableHead scope="col" className={`${head} w-32 text-left`}>
                        Situação
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {/* Na tela só a página atual; ao imprimir, todas as linhas (a versão impressa é o relatório inteiro). */}
                    {rows.map((item, index) => {
                      const onPage = index >= first && index < first + PAGE_SIZE;
                      const empty = /^0+\.0+$/.test(item.saldo);
                      return (
                        <TableRow key={item.material} className={onPage ? undefined : "hidden print:table-row"}>
                          <TableCell className="px-4 py-3 font-mono text-[13px] font-bold text-[#111827]">
                            {item.codigo}
                          </TableCell>
                          <TableCell className="px-4 py-3 whitespace-normal text-[13px] text-[#111827]">
                            {item.descricao}
                          </TableCell>
                          <TableCell className="px-4 py-3 text-right font-mono text-[13px]">
                            {formatQuantity(item.saldo, item.unidade)} {item.unidade}
                          </TableCell>
                          <TableCell className="px-4 py-3 text-right font-mono text-[13px]">
                            {formatMoney(item.custo_medio)}
                          </TableCell>
                          <TableCell className="px-4 py-3 text-right font-mono text-[13px] font-bold">
                            {formatMoney(item.valor)}
                          </TableCell>
                          <TableCell className="px-4 py-3 text-[13px] text-[#374151]">
                            {empty ? "Sem saldo" : "Com saldo"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    <TableRow className="bg-[#f8fafc]">
                      <TableCell colSpan={4} className="px-4 py-3 text-[13px] font-bold text-[#111827]">
                        Total do estoque em {formatDate(report.data)}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right font-mono text-[13px] font-bold">
                        {formatMoney(report.valor_total)}
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  </TableBody>
                </Table>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e7eb] px-4 py-3 text-xs text-[#4b5563] print:hidden">
                  <p>
                    Mostrando {formatCount(first + 1)}–{formatCount(Math.min(first + PAGE_SIZE, rows.length))} de{" "}
                    {formatCount(rows.length)} {rows.length === 1 ? "material" : "materiais"}
                  </p>
                  <nav aria-label="Paginação" className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={current <= 1}
                      onClick={() => setPage(current - 1)}
                    >
                      <ChevronLeft aria-hidden />
                      Anterior
                    </Button>
                    <span aria-current="page">
                      Página {current} de {pages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={current >= pages}
                      onClick={() => setPage(current + 1)}
                    >
                      Próxima
                      <ChevronRight aria-hidden />
                    </Button>
                  </nav>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
