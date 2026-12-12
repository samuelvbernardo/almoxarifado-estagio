"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, CircleAlert, Package, Search } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCount, formatQuantity, pageItems } from "@/features/stock/quantity";
import { useDebouncedValue } from "@/features/stock/useDebouncedValue";
import { ApiError } from "@/services/api";
import {
  MATERIALS_URL,
  PAGE_SIZE,
  useActiveCategories,
  useInactiveCategories,
  useMaterials,
  useSetMaterialActive,
  type Material,
} from "@/services/materials";
import { useLabels } from "@/services/labels";

import { MaterialForm } from "./MaterialForm";

const head = "px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#374151]";
const COLUMNS = 7;

/**
 * Cadastro de materiais (RF05). Código, saldo e custo médio vêm da API e não se editam aqui (RN01, RN06).
 * A busca e a página são enviadas à API; a tela nunca baixa o catálogo inteiro (RNF11).
 */
export function MaterialsPage() {
  const [search, setSearch] = useState("");
  const [isActive, setIsActive] = useState("true");
  const [pageState, setPageState] = useState({ key: "", page: 1 });
  const [editing, setEditing] = useState<Material>();
  const [showCreate, setShowCreate] = useState(false);
  const label = useLabels(MATERIALS_URL);

  // A busca só vai à API 300 ms depois da última tecla. Mudou a busca ou a situação, volta para a página 1.
  const term = useDebouncedValue(search.trim());
  const filtersKey = `${term}|${isActive}`;
  const page = pageState.key === filtersKey ? pageState.page : 1;
  const goTo = (next: number) => setPageState({ key: filtersKey, page: next });

  const { data, error, isPending, isError, isFetching, isPlaceholderData, refetch } = useMaterials({
    search: term,
    is_active: isActive,
    page,
  });
  const activeCategories = useActiveCategories();
  const inactiveCategories = useInactiveCategories();
  const setActive = useSetMaterialActive();

  const categoryName = (id: number) => {
    const found = [...(activeCategories.data ?? []), ...(inactiveCategories.data ?? [])].find((item) => item.id === id);
    return found?.name ?? "—";
  };

  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const first = count ? (page - 1) * PAGE_SIZE + 1 : 0;
  const last = count ? first + rows.length - 1 : 0;

  const closeModal = () => {
    setEditing(undefined);
    setShowCreate(false);
  };

  const toggleActive = (material: Material) =>
    setActive.mutate(
      { id: material.id, active: !material.is_active },
      {
        onSuccess: () => toast.success(material.is_active ? "Material inativado." : "Material reativado."),
        onError: () => toast.error("Não foi possível alterar a situação do material. Tente de novo."),
      },
    );

  return (
    <section className="p-6">
      <div className="mb-4 flex items-center gap-2 text-[#1f2937]">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#eef2ff] text-[#3156d8]">
          <Package aria-hidden className="h-4 w-4" />
        </div>
        <h1 className="text-2xl font-semibold">Materiais</h1>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e5e7eb] bg-[#f9fafb] p-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[240px] max-w-[320px] flex-1">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8a93a2]"
            />
            <Input
              type="search"
              aria-label="Buscar por descrição"
              placeholder="Buscar por descrição"
              autoComplete="off"
              className="h-9 pl-8 text-sm"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select
            aria-label="Situação"
            className="h-9 rounded-lg border border-[#d9dee6] bg-white px-2 text-sm text-[#4b5563] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            value={isActive}
            onChange={(event) => setIsActive(event.target.value)}
          >
            <option value="true">Ativos</option>
            <option value="false">Inativos</option>
          </select>
        </div>

        <Button
          size="sm"
          className="bg-[#171717] text-white hover:bg-[#303030]"
          onClick={() => {
            setEditing(undefined);
            setShowCreate(true);
          }}
        >
          Cadastrar material
        </Button>
      </div>

      <Modal
        open={showCreate || !!editing}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
        title={editing ? "Editar material" : "Cadastrar material"}
        description={
          editing
            ? "Altere os dados do material. O código não muda."
            : "Informe os dados do material. O código é gerado pelo sistema."
        }
      >
        <MaterialForm material={editing} onDone={closeModal} />
      </Modal>

      <div aria-busy={isFetching} className="overflow-hidden rounded-lg border border-[#e5e7eb] bg-white">
        <Table className={isPlaceholderData ? "opacity-60" : undefined}>
          <TableCaption className="sr-only">Materiais cadastrados</TableCaption>
          <TableHeader className="bg-[#f8fafc]">
            <TableRow>
              <TableHead scope="col" className={`${head} w-28 text-left`}>
                Código
              </TableHead>
              <TableHead scope="col" className={`${head} text-left`}>
                {label("descricao")}
              </TableHead>
              <TableHead scope="col" className={`${head} text-left`}>
                {label("categoria")}
              </TableHead>
              <TableHead scope="col" className={`${head} w-36 text-right`}>
                {label("estoque_minimo")}
              </TableHead>
              <TableHead scope="col" className={`${head} text-left`}>
                {label("localizacao")}
              </TableHead>
              <TableHead scope="col" className={`${head} w-28 text-center`}>
                Situação
              </TableHead>
              <TableHead scope="col" className={`${head} w-48 text-right`}>
                Ações
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isError ? (
              <TableRow>
                <TableCell colSpan={COLUMNS} role="alert" className="px-4 py-8 text-center text-sm text-red-700">
                  <p className="flex items-center justify-center gap-2 font-medium">
                    <CircleAlert aria-hidden className="h-4 w-4" />
                    {error instanceof ApiError
                      ? "Não foi possível carregar os materiais. Tente de novo."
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
                  Carregando materiais…
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={COLUMNS} className="px-4 py-8 text-center text-sm text-[#6b7280]">
                  {term
                    ? `Nenhum material encontrado para “${term}”.`
                    : isActive === "true"
                      ? "Nenhum material cadastrado."
                      : "Nenhum material inativo."}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((material) => (
                <TableRow key={material.id} className="hover:bg-[#fafbff]">
                  <TableCell
                    className={`px-4 py-3 font-mono text-[13px] ${material.is_active ? "text-[#111827]" : "text-[#9ca3af]"}`}
                  >
                    {material.codigo}
                  </TableCell>
                  <TableCell
                    className={`px-4 py-3 whitespace-normal text-[13px] font-medium ${material.is_active ? "text-[#111827]" : "text-[#6b7280]"}`}
                  >
                    {material.descricao}
                  </TableCell>
                  <TableCell className="px-4 py-3 whitespace-normal text-[13px] text-[#4b5563]">
                    {categoryName(material.categoria)}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right font-mono text-[13px] text-[#374151]">
                    {formatQuantity(material.estoque_minimo, material.unidade)} {material.unidade}
                  </TableCell>
                  <TableCell className="px-4 py-3 whitespace-normal text-[13px] text-[#4b5563]">
                    {material.localizacao}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-center">
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-1 text-xs font-medium ${
                        material.is_active
                          ? "border-green-200 bg-green-50 text-green-700"
                          : "border-slate-200 bg-slate-50 text-slate-600"
                      }`}
                    >
                      {material.is_active ? "Ativo" : "Inativo"}
                    </span>
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Editar ${material.descricao}`}
                        onClick={() => {
                          setEditing(material);
                          setShowCreate(false);
                        }}
                      >
                        Editar
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className={material.is_active ? "text-red-700" : "text-green-700"}
                        aria-label={`${material.is_active ? "Inativar" : "Reativar"} ${material.descricao}`}
                        disabled={setActive.isPending}
                        onClick={() => toggleActive(material)}
                      >
                        {material.is_active ? "Inativar" : "Reativar"}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e7eb] px-4 py-3 text-[13px] text-[#4b5563]">
          <span>
            {isPlaceholderData ? (
              "Atualizando resultados…"
            ) : (
              <>
                Mostrando{" "}
                <strong className="font-mono font-semibold text-[#111827]">
                  {first ? `${formatCount(first)} - ${formatCount(last)}` : 0}
                </strong>{" "}
                de <strong className="font-mono font-semibold text-[#111827]">{formatCount(count)}</strong> materiais
              </>
            )}
          </span>
          {pages > 1 && (
            <nav aria-label="Paginação" className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 min-w-7 px-2"
                aria-label="Página anterior"
                disabled={page <= 1}
                onClick={() => goTo(page - 1)}
              >
                <ChevronLeft aria-hidden className="h-3.5 w-3.5" />
              </Button>
              {pageItems(page, pages).map((item, index) =>
                item === "gap" ? (
                  <span key={`gap-${index}`} aria-hidden className="px-1 text-[#9ca3af]">
                    …
                  </span>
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
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 min-w-7 px-2"
                aria-label="Próxima página"
                disabled={page >= pages}
                onClick={() => goTo(page + 1)}
              >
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
