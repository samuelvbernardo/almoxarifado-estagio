"use client";

import { useId, useState } from "react";
import { ChevronDown, CircleAlert, Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/services/api";
import { CONSUMPTION_MOCK, useConsumption, useConsumptionSectors } from "@/services/consumption";
import { formatQuantity } from "@/features/stock/quantity";

import { currentMonthRange, formatDate, formatMoney, formatPercent, periodErrors } from "./format";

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
  .report-bar { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}`;

/**
 * Relatório de consumo por setor (RF14). Tela só de leitura: escolhe-se o período (e, se quiser, um setor) e a API
 * devolve o consumo de cada setor, com materiais, quantidades e valor. O valor de cada saída usa o custo do dia em
 * que ela foi registrada (RN09), e quem calcula é a API: a tela só mostra.
 */
export function ConsumptionPage() {
  const [period, setPeriod] = useState(currentMonthRange);
  const [sector, setSector] = useState("");
  const errors = periodErrors(period.inicio, period.fim);
  const valid = !errors.inicio && !errors.fim;

  const sectors = useConsumptionSectors();
  const { data, error, isError, isFetching, isPlaceholderData, refetch } = useConsumption(
    { ...period, setor: sector },
    valid,
  );

  const startId = useId();
  const endId = useId();
  const sectorId = useId();

  const sectorName = sectors.data?.find((item) => String(item.id) === sector)?.name ?? "Todos os setores";
  const report = valid ? data : undefined;
  const hasData = !!report && report.setores.length > 0;
  const top = report?.setores[0];

  return (
    <section className="report p-6">
      <style>{PRINT_CSS}</style>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold text-[#111827]">Consumo por setor</h1>
        <Button
          type="button"
          variant="outline"
          className="print:hidden"
          disabled={!hasData}
          onClick={() => window.print()}
        >
          <Printer aria-hidden />
          Imprimir
        </Button>
      </div>

      {report && (
        <p className="mb-3 hidden text-sm text-[#374151] print:block">
          Almoxarifado Municipal · Período: {formatDate(report.inicio)} a {formatDate(report.fim)} · Setor: {sectorName}
        </p>
      )}

      {CONSUMPTION_MOCK && (
        <p
          role="note"
          className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 print:hidden"
        >
          Modo demonstração: os consumos desta tela são simulados, porque a API do relatório de consumo ainda não foi
          entregue.
        </p>
      )}

      <form
        aria-label="Filtros do relatório"
        className="mb-4 flex flex-wrap items-start gap-3 rounded-lg border border-[#e5e7eb] bg-white p-3 print:hidden"
        onSubmit={(event) => event.preventDefault()}
        noValidate
      >
        <div className="w-[180px]">
          <label htmlFor={startId} className={label}>
            Data inicial
          </label>
          <Input
            id={startId}
            type="date"
            required
            className={fieldBase}
            aria-invalid={!!errors.inicio}
            aria-describedby={errors.inicio ? `${startId}-error` : undefined}
            value={period.inicio}
            onChange={(event) => setPeriod((current) => ({ ...current, inicio: event.target.value }))}
          />
          {errors.inicio && (
            <p id={`${startId}-error`} className="mt-1 text-xs text-red-600">
              {errors.inicio}
            </p>
          )}
        </div>
        <div className="w-[180px]">
          <label htmlFor={endId} className={label}>
            Data final
          </label>
          <Input
            id={endId}
            type="date"
            required
            className={fieldBase}
            aria-invalid={!!errors.fim}
            aria-describedby={errors.fim ? `${endId}-error` : undefined}
            value={period.fim}
            onChange={(event) => setPeriod((current) => ({ ...current, fim: event.target.value }))}
          />
          {errors.fim && (
            <p id={`${endId}-error`} className="mt-1 text-xs text-red-600">
              {errors.fim}
            </p>
          )}
        </div>
        <div className="w-[260px]">
          <label htmlFor={sectorId} className={label}>
            Setor
          </label>
          <div className="relative">
            <select
              id={sectorId}
              className={`${fieldBase} appearance-none pr-8`}
              value={sector}
              onChange={(event) => setSector(event.target.value)}
            >
              <option value="">Todos os setores</option>
              {sectors.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
              {sectors.isError && <option disabled>Não foi possível carregar os setores</option>}
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b7280]"
            />
          </div>
        </div>
      </form>

      <div aria-live="polite" aria-busy={isFetching} className={isPlaceholderData ? "opacity-60" : undefined}>
        {!valid ? (
          <p className="rounded-lg border border-[#e5e7eb] bg-white px-4 py-8 text-center text-sm text-[#6b7280]">
            Corrija o período para ver o relatório.
          </p>
        ) : isError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-white px-4 py-8 text-center text-sm text-red-700"
          >
            <p className="flex items-center justify-center gap-2 font-medium">
              <CircleAlert aria-hidden className="h-4 w-4" />
              {error instanceof ApiError
                ? "Não foi possível carregar o relatório de consumo. Tente de novo."
                : "Falha de conexão: não foi possível falar com o servidor. Verifique sua conexão e tente de novo."}
            </p>
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : !report ? (
          <p className="rounded-lg border border-[#e5e7eb] bg-white px-4 py-8 text-center text-sm text-[#6b7280]">
            Carregando relatório…
          </p>
        ) : !hasData ? (
          <div className="rounded-lg border border-[#e5e7eb] bg-white px-4 py-8 text-center text-sm text-[#6b7280]">
            <p>
              Nenhuma saída registrada de {formatDate(report.inicio)} a {formatDate(report.fim)}
              {sector ? ` para ${sectorName}` : ""}.
            </p>
            <p className="mt-1">Escolha outro período ou outro setor.</p>
          </div>
        ) : (
          <>
            <dl aria-label="Indicadores do período" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-lg border border-[#e5e7eb] bg-white p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b7280]">
                  Valor total consumido
                </dt>
                <dd className="mt-1 text-xl font-bold text-[#111827]">{formatMoney(report.valor_total)}</dd>
              </div>
              <div className="rounded-lg border border-[#e5e7eb] bg-white p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b7280]">Maior consumo</dt>
                <dd className="mt-1 text-xl font-bold text-[#111827]">{top?.setor_nome}</dd>
                <dd className="text-xs text-[#6b7280]">
                  {top && `${formatMoney(top.valor_total)} (${formatPercent(top.percentual)} do total)`}
                </dd>
              </div>
              <div className="rounded-lg border border-[#e5e7eb] bg-white p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b7280]">
                  Saídas registradas
                </dt>
                <dd className="mt-1 text-xl font-bold text-[#111827]">{report.saidas}</dd>
              </div>
              <div className="rounded-lg border border-[#e5e7eb] bg-white p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b7280]">
                  Materiais diferentes
                </dt>
                <dd className="mt-1 text-xl font-bold text-[#111827]">{report.materiais}</dd>
              </div>
            </dl>

            <h2 className="mb-2 text-base font-bold text-[#111827]">Resumo por setor</h2>
            <div className="mb-6 overflow-hidden rounded-lg border border-[#e5e7eb] bg-white">
              <Table>
                <TableCaption className="sr-only">Resumo do consumo por setor</TableCaption>
                <TableHeader className="bg-[#f1f5f9]">
                  <TableRow>
                    <TableHead scope="col" className={`${head} text-left`}>
                      Setor
                    </TableHead>
                    <TableHead scope="col" className={`${head} w-28 text-right`}>
                      Saídas
                    </TableHead>
                    <TableHead scope="col" className={`${head} w-44 text-right`}>
                      Valor consumido
                    </TableHead>
                    <TableHead scope="col" className={`${head} w-64 text-left`}>
                      % do total
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.setores.map((item) => (
                    <TableRow key={item.setor}>
                      <TableCell className="px-4 py-3 text-[13px] font-medium text-[#111827]">
                        {item.setor_nome}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right font-mono text-[13px]">{item.saidas}</TableCell>
                      <TableCell className="px-4 py-3 text-right font-mono text-[13px] font-bold">
                        {formatMoney(item.valor_total)}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div aria-hidden className="h-2 w-32 overflow-hidden rounded bg-[#e5e7eb]">
                            <div
                              className="report-bar h-2 rounded bg-[#2563eb]"
                              style={{ width: `${item.percentual}%` }}
                            />
                          </div>
                          <span className="font-mono text-[13px] text-[#374151]">{formatPercent(item.percentual)}</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-[#f8fafc]">
                    <TableCell className="px-4 py-3 text-[13px] font-bold text-[#111827]">Total do período</TableCell>
                    <TableCell className="px-4 py-3 text-right font-mono text-[13px] font-bold">
                      {report.saidas}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right font-mono text-[13px] font-bold">
                      {formatMoney(report.valor_total)}
                    </TableCell>
                    <TableCell className="px-4 py-3 font-mono text-[13px] text-[#374151]">100,0%</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            <h2 className="mb-2 text-base font-bold text-[#111827]">Materiais retirados por setor</h2>
            <div className="space-y-4">
              {report.setores.map((item) => (
                <section
                  key={item.setor}
                  aria-labelledby={`sector-${item.setor}`}
                  className="break-inside-avoid overflow-hidden rounded-lg border border-[#e5e7eb] bg-white"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#e5e7eb] bg-[#f8fafc] px-4 py-3">
                    <h3 id={`sector-${item.setor}`} className="text-sm font-bold text-[#111827]">
                      {item.setor_nome}
                    </h3>
                    <p className="text-xs text-[#4b5563]">
                      {item.saidas} {item.saidas === 1 ? "saída" : "saídas"} · {formatMoney(item.valor_total)} (
                      {formatPercent(item.percentual)} do total)
                    </p>
                  </div>
                  <Table>
                    <TableCaption className="sr-only">Materiais retirados por {item.setor_nome}</TableCaption>
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col" className={`${head} w-32 text-left`}>
                          Código
                        </TableHead>
                        <TableHead scope="col" className={`${head} text-left`}>
                          Material
                        </TableHead>
                        <TableHead scope="col" className={`${head} w-40 text-right`}>
                          Quantidade
                        </TableHead>
                        <TableHead scope="col" className={`${head} w-44 text-right`}>
                          Valor
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {item.itens.map((row) => (
                        <TableRow key={row.material}>
                          <TableCell className="px-4 py-3 font-mono text-[13px] font-bold text-[#111827]">
                            {row.codigo}
                          </TableCell>
                          <TableCell className="px-4 py-3 whitespace-normal text-[13px] text-[#111827]">
                            {row.descricao}
                          </TableCell>
                          <TableCell className="px-4 py-3 text-right font-mono text-[13px]">
                            {formatQuantity(row.quantidade, row.unidade)} {row.unidade}
                          </TableCell>
                          <TableCell className="px-4 py-3 text-right font-mono text-[13px] font-bold">
                            {formatMoney(row.valor)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
