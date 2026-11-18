/**
 * DADOS SIMULADOS da entrada de material. Nada aqui chama o backend.
 *
 * Por que existe: a API de entrada (RF07, `apps/stock/`) ainda não foi entregue, então não há endpoint nem tipo
 * gerado para ela. Esta camada devolve o que a API real devolveria, no mesmo formato de `ApiError`, para a tela
 * poder ser construída e testada. O formato dos campos abaixo é uma SUPOSIÇÃO, não o contrato da API.
 *
 * Como trocar pela API real (só mexe em `services/entries.ts`, a tela não muda):
 *  - listSuppliers → GET /Suppliers/?status=ativos            (existe; tipo `Supplier` já gerado)
 *  - listMaterials → GET /materials/                          (existe e só lista ativos; falta rodar `npm run types`)
 *  - createEntry   → POST na rota de entrada                   (NÃO existe ainda)
 * Quando as três estiverem reais, apague este arquivo e o aviso de "modo demonstração".
 */
import { ApiError } from "./api";
import type { EntryCreated, EntryInput, EntryMaterial, EntrySupplier } from "./entries";

export const ENTRIES_MOCK = true;

const SUPPLIERS: EntrySupplier[] = [
  { id: 1, razao_social: "Papelaria & Distribuidora Brasiliense Ltda", cnpj: "11222333000181", is_active: true },
  { id: 2, razao_social: "Farmacêutica Nordeste Medicamentos Eireli", cnpj: "11444777000161", is_active: true },
  { id: 3, razao_social: "Indústria Metalúrgica Vortex Ltda", cnpj: "09182734000192", is_active: true },
  { id: 4, razao_social: "Auto Peças e Mecânica São Cristóvão Ltda", cnpj: "05774221000150", is_active: true },
  { id: 5, razao_social: "Distribuidora Antiga de Embalagens Ltda", cnpj: "11222333000262", is_active: false },
];

const MATERIALS: EntryMaterial[] = [
  { id: 1, codigo: "MAT-00123", descricao: "Rolamento Blindado 6204-2RS DDU", unidade: "UNID", is_active: true },
  { id: 2, codigo: "MAT-00124", descricao: "Parafuso Sextavado M12×45 Grau 8.8", unidade: "CX", is_active: true },
  { id: 3, codigo: "MAT-00125", descricao: "Luva de Proteção", unidade: "UNID", is_active: true },
  { id: 4, codigo: "MAT-00126", descricao: "Óleo Lubrificante Mineral Hidráulico ISO VG 68", unidade: "LTS", is_active: true },
  { id: 5, codigo: "MAT-00127", descricao: "Farinha de Trigo Tipo 1", unidade: "KG", is_active: true },
  { id: 6, codigo: "MAT-00128", descricao: "Papel Sulfite A4 75g", unidade: "PCT", is_active: true },
  { id: 7, codigo: "MAT-00129", descricao: "Fita Isolante 20m (descontinuada)", unidade: "UNID", is_active: false },
];

// Entradas já "gravadas" nesta sessão do navegador (some ao recarregar). A primeira existe para exercitar a RN10.
const entries: EntryInput[] = [
  { supplier: 1, series: "001", number: "1234", issue_date: "2026-01-10", entry_date: "2026-01-12", items: [] },
];

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const sameNumber = (a: string, b: string) => a.replace(/^0+/, "") === b.replace(/^0+/, "");

/** Como a API real: só fornecedores ativos. */
export async function listSuppliers(): Promise<EntrySupplier[]> {
  await delay(200);
  return SUPPLIERS.filter((supplier) => supplier.is_active);
}

/** Como a API real: material inativo não é listado (RN07). */
export async function listMaterials(): Promise<EntryMaterial[]> {
  await delay(200);
  return MATERIALS.filter((material) => material.is_active);
}

/** Tudo ou nada (RNF12): se qualquer campo ou item falhar, nada é gravado. Erros no formato `{ campo: [mensagens] }`. */
export async function createEntry(input: EntryInput): Promise<EntryCreated> {
  await delay();
  const fields: Record<string, string[]> = {};
  const fail = (field: string, message: string) => (fields[field] = [...(fields[field] ?? []), message]);

  const supplier = SUPPLIERS.find((item) => item.id === input.supplier);
  if (!supplier?.is_active) fail("supplier", "Selecione um fornecedor ativo.");
  if (input.issue_date > input.entry_date) fail("issue_date", "A data de emissão não pode ser posterior à data de entrada.");
  if (input.entry_date > today()) fail("entry_date", "A data de entrada não pode ser posterior a hoje.");

  const duplicated = entries.some(
    (entry) => entry.supplier === input.supplier && entry.series === input.series && sameNumber(entry.number, input.number),
  );
  if (duplicated) fail("number", `Esta nota fiscal (série ${input.series}, nº ${input.number}) já foi lançada para este fornecedor.`);

  input.items.forEach((item, index) => {
    const material = MATERIALS.find((candidate) => candidate.id === item.material);
    if (!material?.is_active) fail(`items.${index}.material`, "Este material está inativo. Selecione outro material.");
    // Regra INVENTADA só para exercitar o erro por item (no lugar dela virá o que a API real validar).
    else if (Number(item.quantity) > 9999) fail(`items.${index}.quantity`, "Quantidade acima do limite de 9.999 por item.");
  });

  if (Object.keys(fields).length) throw new ApiError(400, "Verifique os campos destacados.", fields);

  entries.push(input);
  return { id: entries.length, ...input };
}
