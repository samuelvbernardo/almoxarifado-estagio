"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CATEGORIES_URL, useCategories, useSetCategoryActive, type Category } from "@/services/categories";
import { useLabels } from "@/services/labels";

import { CategoryForm } from "./CategoryForm";

export function CategoriesPage() {
  const [search, setSearch] = useState("");
  const [isActive, setIsActive] = useState("true");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Category>();
  const label = useLabels(CATEGORIES_URL);
  const { data, isPending } = useCategories({ search, is_active: isActive, page });
  const setActive = useSetCategoryActive();

  return (
    <section className="grid max-w-3xl gap-6">
      <h1 className="text-xl font-semibold">Categorias</h1>
      <CategoryForm category={editing} onDone={() => setEditing(undefined)} />

      <div className="flex gap-2">
        <Input
          aria-label="Buscar por nome"
          placeholder="Buscar por nome"
          className="max-w-xs"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Situação"
          className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
          value={isActive}
          onChange={(event) => {
            setIsActive(event.target.value);
            setPage(1);
          }}
        >
          <option value="true">Ativas</option>
          <option value="false">Inativas</option>
          <option value="">Todas</option>
        </select>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{label("name")}</TableHead>
            <TableHead>{label("is_active")}</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isPending && (
            <TableRow>
              <TableCell colSpan={3}>Carregando…</TableCell>
            </TableRow>
          )}
          {data?.results.length === 0 && (
            <TableRow>
              <TableCell colSpan={3}>Nenhuma categoria encontrada.</TableCell>
            </TableRow>
          )}
          {data?.results.map((category) => (
            <TableRow key={category.id}>
              <TableCell>{category.name}</TableCell>
              {/* Situação sempre em texto, não só cor (RNF02) */}
              <TableCell>{category.is_active ? "Sim" : "Não"}</TableCell>
              <TableCell className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(category)}>
                  Editar
                </Button>
                <Button
                  variant={category.is_active ? "destructive" : "secondary"}
                  size="sm"
                  onClick={() => setActive.mutate({ id: category.id, active: !category.is_active })}
                >
                  {category.is_active ? "Inativar" : "Reativar"}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="flex items-center gap-2 text-sm">
        <Button variant="outline" size="sm" disabled={!data?.previous} onClick={() => setPage(page - 1)}>
          Anterior
        </Button>
        <span>Página {page}</span>
        <Button variant="outline" size="sm" disabled={!data?.next} onClick={() => setPage(page + 1)}>
          Próxima
        </Button>
      </div>
    </section>
  );
}
