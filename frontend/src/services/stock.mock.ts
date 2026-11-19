/**
 * DADOS SIMULADOS da consulta de saldo. Nada aqui chama o backend.
 *
 * Por que existe: a API de consulta de saldo (RF11, `apps/stock/selectors.py` + viewset) ainda não foi entregue.
 * O que já existe é `GET /materials/`, que tem todos os campos mas só pagina de 20 em 20, busca apenas na descrição
 * e não filtra por categoria; para 5.000 materiais seriam 250 requisições. Esta camada simula o que a API de saldo
 * precisa oferecer: busca por descrição OU código, filtro por categoria e paginação, tudo no servidor.
 * O formato (parâmetros `search`, `categoria`, `page` e a linha com `categoria_nome`) é uma SUPOSIÇÃO, não o contrato.
 *
 * Como trocar pela API real (só mexe em `services/stock.ts`, a tela não muda):
 *  - listBalance    → GET da consulta de saldo (rota ainda não existe)
 *  - listCategories → GET /categories/                    (existe, mas pagina de 20 em 20)
 * Quando as duas forem reais, apague este arquivo e o aviso de "modo demonstração".
 *
 * Gancho de teste: o e2e define `window.__STOCK_MOCK__` (antes da tela abrir) para forçar espera, erro ou catálogo
 * vazio, já que não há requisição de rede para interceptar. Com a API real, os testes passam a usar `page.route`.
 */
import { ApiError } from "./api";
import type { BalanceCategory, BalanceFilters, BalancePage, BalanceRow } from "./stock";

export const BALANCE_MOCK = true;
export const PAGE_SIZE = 20; // o mesmo da API (PAGE_SIZE = 20 em settings)

type Seam = { delayMs?: number; error?: "api" | "network"; empty?: boolean };
const seam = (): Seam => (typeof window === "undefined" ? {} : ((window as unknown as { __STOCK_MOCK__?: Seam }).__STOCK_MOCK__ ?? {}));
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const CATEGORIES: BalanceCategory[] = [
  { id: 1, name: "Papelaria" },
  { id: 2, name: "Medicamentos" },
  { id: 3, name: "Limpeza" },
  { id: 4, name: "Alimentos" },
  { id: 5, name: "Peças e Mecânica" },
  { id: 6, name: "Ferramentas" },
  { id: 7, name: "Material Elétrico" },
  { id: 8, name: "EPI" },
];
const categoryName = (id: number) => CATEGORIES.find((category) => category.id === id)?.name ?? "";

type Seed = [codigo: string, descricao: string, categoria: number, unidade: BalanceRow["unidade"], saldo: string, minimo: string, local: string];
// As seis linhas do protótipo (unidades ajustadas às da API: UNID, KG, PCT, CX, LTS).
const SEEDS: Seed[] = [
  ["MAT-01019", "Caneta Esferográfica Azul 1.0mm", 1, "CX", "0.000", "10.000", "Rua 02 - Gaveteiro 08"],
  ["MAT-01042", "Papel Sulfite A4 75g/m² Alcalino", 1, "CX", "42.000", "30.000", "Rua 02 - Prat. B3 - Box 04"],
  ["MAT-02005", "Hipoclorito de Sódio 2,5% Sanitizante", 3, "LTS", "110.000", "50.000", "Rua 04 - Palete 01"],
  ["MAT-03011", "Arroz Agulhinha Tipo 1 Polido", 4, "PCT", "15.000", "20.000", "Estrado 02 - Setor Secos"],
  ["MAT-04018", "Amoxicilina 500mg Cápsulas", 2, "CX", "8.000", "25.000", "Armário F01 - Gav. 02"],
  ["MAT-05088", "Filtro Óleo Diesel Trator Massey 4292", 5, "UNID", "2.000", "4.000", "Box Peças 12 - Prateleira 01"],
];

const NOUNS = ["Parafuso Sextavado", "Arruela Lisa", "Porca Travante", "Cabo Flexível", "Fita Isolante", "Luva Nitrílica", "Tinta Acrílica", "Lixa d'Água", "Pilha Alcalina", "Lâmpada LED", "Disco de Corte", "Broca de Aço", "Cola Instantânea", "Rolo de Pintura"];
const LINES = ["Linha Pro", "Uso Geral", "Tipo A", "Tipo B"];
const UNITS: BalanceRow["unidade"][] = ["UNID", "CX", "PCT", "KG", "LTS"];

/** 6 materiais do protótipo + 4.994 gerados = 5.000 (cenário do RNF11). Códigos gerados começam em MAT-10001. */
function build(): { row: BalanceRow; haystack: string }[] {
  const rows: BalanceRow[] = SEEDS.map(([codigo, descricao, categoria, unidade, saldo, minimo, localizacao], index) => ({
    id: index + 1, codigo, descricao, categoria, categoria_nome: categoryName(categoria), unidade, saldo_atual: saldo, estoque_minimo: minimo, localizacao,
  }));
  for (let n = 1; n <= 4994; n++) {
    const unidade = UNITS[n % UNITS.length];
    const decimal = unidade === "KG" || unidade === "LTS";
    const categoria = (n % CATEGORIES.length) + 1;
    rows.push({
      id: 100 + n,
      codigo: `MAT-${10000 + n}`,
      descricao: `${NOUNS[n % NOUNS.length]} ${LINES[n % LINES.length]} ${String(n).padStart(4, "0")}`,
      categoria,
      categoria_nome: categoryName(categoria),
      unidade,
      saldo_atual: decimal ? `${(n * 37) % 500}.${(n * 7) % 10}00` : `${(n * 37) % 500}.000`,
      estoque_minimo: `${(n * 13) % 200}.000`,
      localizacao: `Rua 0${(n % 9) + 1} - Prat. ${"ABCDE"[n % 5]}${(n % 5) + 1}`,
    });
  }
  rows.sort((a, b) => a.codigo.localeCompare(b.codigo)); // ordem do servidor: por código
  return rows.map((row) => ({ row, haystack: plain(`${row.codigo} ${row.descricao}`) }));
}
const CATALOG = build();

/** Falhas e espera pedidas pelo teste, ou a espera normal de uma consulta. */
async function before() {
  const { delayMs, error } = seam();
  await wait(delayMs ?? 250);
  if (error === "api") throw new ApiError(500, "Erro inesperado. Tente de novo.");
  if (error === "network") throw new TypeError("Failed to fetch");
}

/** Conta as consultas de saldo feitas (o e2e lê `window.__STOCK_MOCK_CALLS__` para provar que o debounce funciona). */
function countCall() {
  if (typeof window === "undefined") return;
  const counter = window as unknown as { __STOCK_MOCK_CALLS__?: number };
  counter.__STOCK_MOCK_CALLS__ = (counter.__STOCK_MOCK_CALLS__ ?? 0) + 1;
}

/** Como a API faria: busca (descrição ou código), categoria e página, no servidor. */
export async function listBalance({ search, categoria, page }: BalanceFilters): Promise<BalancePage> {
  countCall();
  await before();
  const term = plain(search.trim());
  const category = categoria ? Number(categoria) : undefined;
  const matches = seam().empty
    ? []
    : CATALOG.filter((item) => (!category || item.row.categoria === category) && (!term || item.haystack.includes(term)));
  const start = (page - 1) * PAGE_SIZE;
  return {
    count: matches.length,
    next: start + PAGE_SIZE < matches.length ? `?page=${page + 1}` : null,
    previous: page > 1 ? `?page=${page - 1}` : null,
    results: matches.slice(start, start + PAGE_SIZE).map((item) => item.row),
  };
}

export async function listCategories(): Promise<BalanceCategory[]> {
  await before();
  return CATEGORIES;
}
