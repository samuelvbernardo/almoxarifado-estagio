"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, FileDown, Pencil, Search, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SECTORS_URL, useSectors, useSetSectorActive, type Sector } from "@/services/sectors";
import { useLabels } from "@/services/labels";

import { SectorForm } from "./SectorForm";

export function SectorsPage() {
  const [search, setSearch] = useState("");
  const [isActive, setIsActive] = useState("true");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Sector>();
  const [showCreate, setShowCreate] = useState(false);
  const label = useLabels(SECTORS_URL);
  const { data, isPending } = useSectors({ search, is_active: isActive, page });
  const setActive = useSetSectorActive();

  return (
    <section className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-[#1f2937]">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#eef2ff] text-[#3156d8]">
            <FileDown className="h-4 w-4" />
          </div>
          <h1 className="text-2xl font-semibold">Setores</h1>
        </div>
      </div>

      <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-[#e5e7eb] bg-[#f9fafb] p-3">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-[220px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a93a2]" />
            <Input
              aria-label="Buscar por nome"
              placeholder="Buscar por nome"
              className="h-9 pl-8 text-sm"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            aria-label="Situação"
            className="h-9 rounded-lg border border-[#d9dee6] bg-white px-2 text-sm text-[#4b5563] outline-none"
            value={isActive}
            onChange={(event) => {
              setIsActive(event.target.value);
              setPage(1);
            }}
          >
            <option value="true">Ativos</option>
            <option value="false">Inativos</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="gap-2 text-[#475569]">
            <FileDown className="h-4 w-4" />
            Exportar Lista (CSV/PDF)
          </Button>
          <Button
            size="sm"
            className="bg-[#171717] text-white hover:bg-[#303030]"
            onClick={() => {
              setEditing(undefined);
              setShowCreate(true);
            }}
          >
            Cadastrar setor
          </Button>
        </div>
      </div>

      <Modal
        open={showCreate || !!editing}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(undefined);
            setShowCreate(false);
          }
        }}
        title={editing ? "Editar setor" : "Cadastrar setor"}
        description={editing ? "Altere o nome do setor." : "Informe o nome para cadastrar um setor."}
      >
        <SectorForm
          sector={editing}
          onDone={() => {
            setEditing(undefined);
            setShowCreate(false);
          }}
        />
      </Modal>

      <div className="overflow-hidden rounded-lg border border-[#e5e7eb] bg-white">
        <Table>
          <TableHeader className="bg-[#f8fafc]">
            <TableRow>
              <TableHead className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6b7280]">
                {label("name")}
              </TableHead>
              <TableHead className="px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6b7280]">
                {label("is_active")}
              </TableHead>
              <TableHead className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6b7280]">
                Ações
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending && (
              <TableRow>
                <TableCell colSpan={3} className="px-4 py-6 text-center text-sm text-[#6b7280]">
                  Carregando…
                </TableCell>
              </TableRow>
            )}
            {!isPending && data?.results.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="px-4 py-6 text-center text-sm text-[#6b7280]">
                  Nenhum setor encontrado.
                </TableCell>
              </TableRow>
            )}
            {data?.results.map((sector) => (
              <TableRow key={sector.id} className="hover:bg-[#fafbff]">
                <TableCell className="px-4 py-3 text-sm text-[#1f2937]">{sector.name}</TableCell>
                <TableCell className="px-4 py-3 text-center">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-1 text-xs font-medium ${
                      sector.is_active
                        ? "border-green-200 bg-green-50 text-green-700"
                        : "border-red-200 bg-red-50 text-red-700"
                    }`}
                  >
                    {sector.is_active ? "Ativo" : "Inativo"}
                  </span>
                </TableCell>
                <TableCell className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Editar ${sector.name}`}
                      onClick={() => {
                        setEditing(sector);
                        setShowCreate(false);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label={sector.is_active ? `Inativar ${sector.name}` : `Reativar ${sector.name}`}
                      onClick={() => setActive.mutate({ id: sector.id, active: !sector.is_active })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm text-[#6b7280]">
        <span>
          Mostrando {data ? data.results.length : 0} de {data?.count ?? 0} registros
        </span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" disabled={!data?.previous} onClick={() => setPage((value) => Math.max(1, value - 1))}>
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <div className="flex h-8 min-w-8 items-center justify-center rounded-md border border-[#dfe5ec] bg-white px-2 text-sm font-medium text-[#374151]">
            {page}
          </div>
          <Button variant="outline" size="icon-sm" disabled={!data?.next} onClick={() => setPage((value) => value + 1)}>
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </section>
  );
}
