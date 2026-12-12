/**
 * DADOS SIMULADOS do ajuste de estoque. Nada aqui chama o backend.
 *
 * Por que existe: a API de ajuste (RF10, `apps/stock/`) ainda não foi entregue. Hoje só existe o núcleo
 * `register_movement` em `services.py` e a rota somente leitura `stock-movements/`; não há endpoint para registrar
 * o ajuste nem tipo gerado para ele. Esta camada devolve o que a API real devolveria, no mesmo formato de `ApiError`,
 * para a tela poder ser construída e testada. O formato dos campos é uma SUPOSIÇÃO, não o contrato da API.
 *
 * Como trocar pela API real (só mexe em `services/adjustments.ts`, a tela não muda):
 *  - listMaterials    → GET /materials/                 (existe e só lista ativos; o saldo e o custo já vêm nele)
 *  - createAdjustment → POST na rota de ajuste           (NÃO existe ainda)
 * Quando as duas estiverem reais, apague este arquivo e o aviso de "modo demonstração".
 */
import { ApiError } from "./api";
import type { AdjustmentCreated, AdjustmentInput, AdjustmentMaterial, Unit } from "./adjustments";

export const ADJUSTMENTS_MOCK = true;

/** Quantidades em milésimos e custo em décimos de milésimo, como inteiros, para não somar decimal em ponto flutuante. */
type Row = Omit<AdjustmentMaterial, "saldo_atual" | "custo_medio"> & { saldo: bigint; custo: bigint };

const toScaled = (text: string, decimals: number) => {
  const negative = text.trim().startsWith("-");
  const [integer, fraction = ""] = text.trim().replace(/^[+-]/, "").replace(",", ".").split(".");
  const value = BigInt(integer + fraction.padEnd(decimals, "0").slice(0, decimals));
  return negative ? -value : value;
};
const fromScaled = (value: bigint, decimals: number) => {
  const negative = value < BigInt(0);
  const digits = (negative ? -value : value).toString().padStart(decimals + 1, "0");
  return `${negative ? "-" : ""}${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
};

const ROWS: Row[] = [
  {
    id: 1,
    codigo: "MAT-00123",
    descricao: 'Disco de Corte Inox 4.1/2" 115x1mm',
    localizacao: "RUA-03 / PRAT-128",
    unidade: "UNID",
    saldo: toScaled("45", 3),
    custo: toScaled("8.50", 4),
    is_active: true,
  },
  {
    id: 2,
    codigo: "MAT-00124",
    descricao: "Óleo Hidráulico ISO VG 68 Balde 20L",
    localizacao: "RUA-01 / PALLET-04",
    unidade: "LTS",
    saldo: toScaled("12", 3),
    custo: toScaled("135.00", 4),
    is_active: true,
  },
  {
    id: 3,
    codigo: "MAT-00125",
    descricao: "Parafuso Sextavado M10x50mm Zincado",
    localizacao: "RUA-07 / GAV-44",
    unidade: "UNID",
    saldo: toScaled("850", 3),
    custo: toScaled("1.00", 4),
    is_active: true,
  },
  {
    id: 4,
    codigo: "MAT-00126",
    descricao: "Farinha de Trigo Tipo 1",
    localizacao: "RUA-02 / PRAT-010",
    unidade: "KG",
    saldo: toScaled("120.500", 3),
    custo: toScaled("4.20", 4),
    is_active: true,
  },
  {
    id: 5,
    codigo: "MAT-00127",
    descricao: "Papel Sulfite A4 75g",
    localizacao: "RUA-05 / PRAT-022",
    unidade: "PCT",
    saldo: toScaled("30", 3),
    custo: toScaled("27.90", 4),
    is_active: true,
  },
  // Ainda sem custo (RN09): o ajuste positivo precisa informar o valor unitário.
  {
    id: 6,
    codigo: "MAT-00128",
    descricao: "Luva Nitrílica Tam. M (sem custo)",
    localizacao: "RUA-04 / CX-007",
    unidade: "CX",
    saldo: toScaled("0", 3),
    custo: toScaled("0", 4),
    is_active: true,
  },
  {
    id: 7,
    codigo: "MAT-00129",
    descricao: "Fita Isolante 20m (descontinuada)",
    localizacao: "RUA-06 / GAV-01",
    unidade: "UNID",
    saldo: toScaled("9", 3),
    custo: toScaled("3.00", 4),
    is_active: false,
  },
];

let nextId = 1;
const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

const snapshot = (row: Row): AdjustmentMaterial => ({
  id: row.id,
  codigo: row.codigo,
  descricao: row.descricao,
  localizacao: row.localizacao,
  unidade: row.unidade,
  is_active: row.is_active,
  saldo_atual: fromScaled(row.saldo, 3),
  custo_medio: fromScaled(row.custo, 4),
});

const isIntegerUnit = (unit: Unit) => unit === "UNID" || unit === "PCT" || unit === "CX";
const show = (value: bigint) =>
  fromScaled(value, 3)
    .replace(/\.?0+$/, "")
    .replace(".", ",");

/** Como a API real: devolve o saldo e o custo médio atuais de cada material (RN01). */
export async function listMaterials(): Promise<AdjustmentMaterial[]> {
  await delay(200);
  return ROWS.map(snapshot);
}

/** Tudo ou nada (RNF12): se qualquer campo ou item falhar, nada é gravado. Erros no formato `{ campo: [mensagens] }`. */
export async function createAdjustment(input: AdjustmentInput): Promise<AdjustmentCreated> {
  await delay();
  const fields: Record<string, string[]> = {};
  const fail = (field: string, message: string) => (fields[field] = [...(fields[field] ?? []), message]);

  // RN08: motivo obrigatório e justificativa de pelo menos 10 caracteres.
  if (!input.reason) fail("reason", "Selecione o motivo do ajuste.");
  if (input.justification.trim().length < 10)
    fail("justification", "A justificativa precisa ter pelo menos 10 caracteres.");
  if (input.items.length === 0) fail("items", "Adicione pelo menos um item ao ajuste.");

  const applied: { row: Row; saldo: bigint; custo: bigint }[] = [];
  input.items.forEach((item, index) => {
    const row = ROWS.find((candidate) => candidate.id === item.material);
    if (!row?.is_active)
      return fail(`items.${index}.material`, "Este material está inativo. Selecione outro material.");
    if (applied.some((done) => done.row.id === row.id))
      return fail(`items.${index}.material`, "Este material já está no ajuste.");

    const decimals = (item.quantity.split(".")[1] ?? "").length;
    const quantity = toScaled(item.quantity, 3);
    if (quantity === BigInt(0)) return fail(`items.${index}.quantity`, "A quantidade do ajuste não pode ser zero.");
    // RN13: a unidade manda no número de casas decimais.
    if (isIntegerUnit(row.unidade) && decimals > 0)
      return fail(`items.${index}.quantity`, `A unidade ${row.unidade} aceita apenas números inteiros.`);
    if (decimals > 3) return fail(`items.${index}.quantity`, `A unidade ${row.unidade} aceita até 3 casas decimais.`);

    const saldo = row.saldo + quantity;
    // RN02: o ajuste negativo não pode deixar o saldo negativo.
    if (saldo < BigInt(0)) {
      return fail(
        `items.${index}.quantity`,
        `Saldo insuficiente: o saldo atual é ${show(row.saldo)} ${row.unidade}. O ajuste não pode deixar o saldo negativo.`,
      );
    }

    let custo = row.custo;
    if (quantity > BigInt(0)) {
      // RN09: o valor unitário vem do custo atual; só é obrigatório quando o material ainda não tem custo.
      const price = item.unit_price ? toScaled(item.unit_price, 4) : row.custo;
      if (price <= BigInt(0)) {
        return fail(
          `items.${index}.unit_price`,
          item.unit_price
            ? "O valor unitário deve ser maior que zero."
            : "Informe o valor unitário: este material ainda não tem custo.",
        );
      }
      // Custo médio ponderado: (saldo × custo + entrada × valor) ÷ novo saldo, arredondado.
      custo = (row.saldo * row.custo + quantity * price + saldo / BigInt(2)) / saldo;
    }
    applied.push({ row, saldo, custo });
  });

  if (Object.keys(fields).length) throw new ApiError(400, "Verifique os campos destacados.", fields);

  for (const { row, saldo, custo } of applied) {
    row.saldo = saldo;
    row.custo = custo;
  }
  return { id: nextId++ };
}
