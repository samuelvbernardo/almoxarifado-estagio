/**
 * DADOS SIMULADOS do relatório de consumo por setor. Nada aqui chama o backend.
 *
 * Por que existe: a API do relatório de consumo (RF14) ainda não foi entregue. Esta camada simula o que ela
 * precisa devolver: dado um período e, se quiser, um setor, o consumo de cada setor com os materiais, as
 * quantidades e o valor. O formato (`inicio`, `fim`, `setor` e a resposta com `setores[].itens[]`) é uma
 * SUPOSIÇÃO, não o contrato.
 *
 * RN09: o valor de cada saída usa o custo daquele momento. Por isso o mesmo material aparece abaixo com custos
 * diferentes em datas diferentes, e o valor do relatório é a soma de quantidade × custo de cada saída (e não a
 * quantidade total × custo de hoje).
 *
 * Como trocar pela API real (só mexe em `services/consumption.ts`, a tela não muda):
 *  - getReport   → GET do relatório de consumo (rota ainda não existe)
 *  - listSectors → GET /sectors/                (existe, mas pagina de 20 em 20)
 * Quando as duas forem reais, apague este arquivo e o aviso de "modo demonstração".
 *
 * Gancho de teste: o e2e define `window.__CONSUMPTION_MOCK__` (antes da tela abrir) para forçar espera ou erro, já
 * que não há requisição de rede para interceptar. Com a API real, os testes passam a usar `page.route`.
 */
import { ApiError } from "./api";
import type {
  ConsumptionFilters,
  ConsumptionItem,
  ConsumptionReport,
  ConsumptionSector,
  ConsumptionSectorOption,
} from "./consumption";

export const CONSUMPTION_MOCK = true;

type Seam = { delayMs?: number; error?: "api" | "network" };
const seam = (): Seam =>
  typeof window === "undefined"
    ? {}
    : ((window as unknown as { __CONSUMPTION_MOCK__?: Seam }).__CONSUMPTION_MOCK__ ?? {});
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const SECTORS: ConsumptionSectorOption[] = [
  { id: 1, name: "Secretaria de Saúde" },
  { id: 2, name: "Secretaria de Educação" },
  { id: 3, name: "Secretaria de Obras" },
  { id: 4, name: "Secretaria de Administração" },
  { id: 5, name: "Assistência Social" },
  { id: 6, name: "Secretaria de Agricultura" },
];

type Material = Pick<ConsumptionItem, "codigo" | "descricao" | "unidade">;
const MATERIALS: Record<number, Material> = {
  1: { codigo: "MAT-00123", descricao: "Papel Sulfite A4 75g", unidade: "PCT" },
  2: { codigo: "MAT-00124", descricao: "Caneta Esferográfica Azul", unidade: "CX" },
  3: { codigo: "MAT-00125", descricao: "Hipoclorito de Sódio 2,5%", unidade: "LTS" },
  4: { codigo: "MAT-00126", descricao: "Arroz Agulhinha Tipo 1", unidade: "KG" },
  5: { codigo: "MAT-00127", descricao: "Amoxicilina 500mg Cápsulas", unidade: "CX" },
  6: { codigo: "MAT-00128", descricao: "Luva Nitrílica Tam. M", unidade: "CX" },
  7: { codigo: "MAT-00129", descricao: "Filtro de Óleo Diesel", unidade: "UNID" },
  8: { codigo: "MAT-00130", descricao: "Óleo Hidráulico ISO VG 68", unidade: "LTS" },
  9: { codigo: "MAT-00131", descricao: "Cimento CP II 50kg", unidade: "UNID" },
  10: { codigo: "MAT-00132", descricao: "Tinta Acrílica Branca 18L", unidade: "UNID" },
};

// [data, setor, material, quantidade, custo unitário no dia da saída]
type Movement = [date: string, sector: number, material: number, quantity: string, cost: string];
const MOVEMENTS: Movement[] = [
  // Outubro
  ["2026-10-05", 2, 1, "20", "27.90"],
  ["2026-10-12", 1, 6, "10", "38.00"],
  ["2026-10-20", 3, 9, "150", "36.50"],
  ["2026-10-28", 4, 1, "8", "27.90"],
  // Novembro
  ["2026-11-03", 1, 5, "12", "45.00"],
  ["2026-11-04", 1, 6, "20", "38.00"],
  ["2026-11-10", 2, 1, "30", "27.90"],
  ["2026-11-10", 2, 2, "15", "22.40"],
  ["2026-11-18", 2, 4, "120.500", "4.20"],
  ["2026-11-19", 3, 9, "80", "36.50"],
  ["2026-11-19", 3, 10, "12", "289.90"],
  ["2026-11-25", 3, 7, "4", "118.00"],
  ["2026-11-25", 3, 8, "20.000", "135.00"],
  ["2026-11-27", 4, 1, "10", "27.90"],
  ["2026-11-27", 4, 2, "6", "22.40"],
  ["2026-11-30", 5, 4, "200.000", "4.20"],
  ["2026-11-30", 5, 3, "40.000", "6.80"],
  // Dezembro (os custos subiram em alguns materiais)
  ["2026-12-02", 1, 3, "60.000", "6.80"],
  ["2026-12-03", 1, 6, "15", "41.50"],
  ["2026-12-04", 2, 1, "25", "29.50"],
  ["2026-12-04", 2, 4, "90.000", "4.60"],
  ["2026-12-08", 3, 8, "12.000", "138.00"],
  ["2026-12-09", 5, 3, "25.000", "6.80"],
  ["2026-12-10", 6, 7, "2", "118.00"],
  ["2026-12-10", 6, 8, "8.000", "138.00"],
];

/** "120.500" → 120500 (milésimos); "4.20" → 420 (centavos). Trabalha com inteiros para não perder centavo. */
function toScaled(text: string, decimals: number): bigint {
  const [integer, fraction = ""] = text.trim().split(".");
  return BigInt(integer + fraction.padEnd(decimals, "0").slice(0, decimals));
}

/** Valor da saída em centavos: quantidade (milésimos) × custo (centavos) ÷ 1000, arredondado para cima na metade. */
const valueCents = (quantity: string, cost: string) =>
  (toScaled(quantity, 3) * toScaled(cost, 2) + BigInt(500)) / BigInt(1000);

const cents = (value: bigint) => `${value / BigInt(100)}.${String(value % BigInt(100)).padStart(2, "0")}`;
const milli = (value: bigint) => `${value / BigInt(1000)}.${String(value % BigInt(1000)).padStart(3, "0")}`;
/** Percentual com uma casa: parte × 1000 ÷ total, arredondado (ex.: 9570,80 de 14075,30 → "68.0"). */
const percent = (part: bigint, total: bigint) => {
  const tenths = (part * BigInt(1000) * BigInt(2) + total) / (total * BigInt(2));
  return `${tenths / BigInt(10)}.${tenths % BigInt(10)}`;
};

export async function listSectors(): Promise<ConsumptionSectorOption[]> {
  await failIfAsked();
  return SECTORS;
}

async function failIfAsked() {
  const { delayMs, error } = seam();
  if (delayMs) await wait(delayMs);
  if (error === "network") throw new TypeError("Failed to fetch");
  if (error === "api") throw new ApiError(500, "Erro inesperado. Tente de novo.");
}

export async function getReport(filters: ConsumptionFilters): Promise<ConsumptionReport> {
  await failIfAsked();

  const inPeriod = MOVEMENTS.filter(
    ([date, sector]) =>
      date >= filters.inicio && date <= filters.fim && (filters.setor === "" || String(sector) === filters.setor),
  );

  type Row = { quantity: bigint; value: bigint };
  const bySector = new Map<number, { exits: number; materials: Map<number, Row> }>();
  for (const [, sector, material, quantity, cost] of inPeriod) {
    const group = bySector.get(sector) ?? { exits: 0, materials: new Map<number, Row>() };
    const row = group.materials.get(material) ?? { quantity: BigInt(0), value: BigInt(0) };
    row.quantity += toScaled(quantity, 3);
    row.value += valueCents(quantity, cost);
    group.materials.set(material, row);
    group.exits += 1;
    bySector.set(sector, group);
  }

  const total = [...bySector.values()].reduce(
    (sum, group) => sum + [...group.materials.values()].reduce((inner, row) => inner + row.value, BigInt(0)),
    BigInt(0),
  );

  const byValueThenName = <T extends { value: bigint; name: string }>(a: T, b: T) =>
    a.value === b.value ? a.name.localeCompare(b.name) : a.value > b.value ? -1 : 1;

  const sectors: ConsumptionSector[] = [...bySector.entries()]
    .map(([id, group]) => {
      const items = [...group.materials.entries()]
        .map(([materialId, row]) => ({
          value: row.value,
          name: MATERIALS[materialId].descricao,
          item: {
            material: materialId,
            ...MATERIALS[materialId],
            quantidade: milli(row.quantity),
            valor: cents(row.value),
          },
        }))
        .sort(byValueThenName)
        .map(({ item }): ConsumptionItem => item);
      const value = [...group.materials.values()].reduce((sum, row) => sum + row.value, BigInt(0));
      const name = SECTORS.find((sector) => sector.id === id)?.name ?? `Setor ${id}`;
      return {
        value,
        name,
        sector: {
          setor: id,
          setor_nome: name,
          saidas: group.exits,
          valor_total: cents(value),
          percentual: percent(value, total),
          itens: items,
        },
      };
    })
    .sort(byValueThenName)
    .map(({ sector }): ConsumptionSector => sector);

  const distinctMaterials = new Set(inPeriod.map(([, , material]) => material));
  return {
    inicio: filters.inicio,
    fim: filters.fim,
    valor_total: cents(total),
    saidas: inPeriod.length,
    materiais: distinctMaterials.size,
    setores: sectors,
  };
}
