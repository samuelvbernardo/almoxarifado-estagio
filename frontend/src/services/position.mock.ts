/**
 * DADOS SIMULADOS da posição de estoque. Nada aqui chama o backend.
 *
 * Por que existe: a API da posição de estoque (RF15) ainda não foi entregue. Esta camada simula o que ela precisa
 * devolver: dada uma data, o saldo, o custo médio e o valor de cada material naquele dia, mais o valor total do
 * estoque. O formato (`data` e a resposta com `itens[]`) é uma SUPOSIÇÃO, não o contrato.
 *
 * Como a posição é calculada aqui (só para a simulação ficar coerente; na API real quem calcula é o backend):
 *  - RN12: vale a data e a hora dos lançamentos, gravadas pelo sistema. A posição de um dia inclui tudo o que foi
 *    lançado até 23:59 desse dia, e nada do que foi lançado depois.
 *  - RN09: o valor usa o custo médio do material naquela data. O custo médio é móvel: a cada entrada vira
 *    (saldo × custo médio + quantidade × custo da entrada) ÷ novo saldo, arredondado em centavos. A saída não
 *    muda o custo médio.
 *
 * Como trocar pela API real (só mexe em `services/position.ts`, a tela não muda):
 *  - getPosition → GET da posição de estoque (rota ainda não existe)
 * Quando ela for real, apague este arquivo e o aviso de "modo demonstração".
 *
 * Gancho de teste: o e2e define `window.__POSITION_MOCK__` (antes da tela abrir) para forçar espera ou erro, já que
 * não há requisição de rede para interceptar. Com a API real, os testes passam a usar `page.route`.
 */
import { ApiError } from "./api";
import type { PositionFilters, PositionItem, PositionReport } from "./position";

export const POSITION_MOCK = true;

type Seam = { delayMs?: number; error?: "api" | "network" };
const seam = (): Seam =>
  typeof window === "undefined" ? {} : ((window as unknown as { __POSITION_MOCK__?: Seam }).__POSITION_MOCK__ ?? {});
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function failIfAsked() {
  const { delayMs, error } = seam();
  if (delayMs) await wait(delayMs);
  if (error === "network") throw new TypeError("Failed to fetch");
  if (error === "api") throw new ApiError(500, "Erro inesperado. Tente de novo.");
}

type Material = Pick<PositionItem, "codigo" | "descricao" | "unidade">;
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
  11: { codigo: "MAT-00133", descricao: "Álcool 70% 1L", unidade: "LTS" },
  12: { codigo: "MAT-00134", descricao: "Máscara Cirúrgica Descartável", unidade: "CX" },
  13: { codigo: "MAT-00135", descricao: "Feijão Carioca Tipo 1", unidade: "KG" },
  14: { codigo: "MAT-00136", descricao: "Lâmpada LED 9W", unidade: "UNID" },
};

// [data e hora do lançamento, material, E = entrada / S = saída, quantidade, custo da entrada]
type Movement = [at: string, material: number, kind: "E" | "S", quantity: string, cost?: string];
const MOVEMENTS: Movement[] = [
  // Papel Sulfite (PCT): custo médio 27,00 → 27,64 (entrada de 05/11) → 28,20 (entrada de 09/12)
  ["2026-09-10T09:00", 1, "E", "200", "27.00"],
  ["2026-10-05T10:00", 1, "S", "20"],
  ["2026-10-28T11:00", 1, "S", "8"],
  ["2026-11-05T09:30", 1, "E", "128", "28.50"],
  ["2026-11-10T10:15", 1, "S", "30"],
  ["2026-11-27T14:00", 1, "S", "10"],
  ["2026-12-04T09:40", 1, "S", "25"],
  ["2026-12-09T08:50", 1, "E", "100", "29.50"],
  // Caneta (CX)
  ["2026-09-12T09:00", 2, "E", "120", "22.00"],
  ["2026-11-10T10:15", 2, "S", "15"],
  ["2026-11-27T14:00", 2, "S", "6"],
  // Hipoclorito (LTS): uma entrada às 16:20 de 30/11 já conta na posição de 30/11, e não na de 29/11 (RN12)
  ["2026-09-15T10:00", 3, "E", "300.000", "6.50"],
  ["2026-11-30T09:00", 3, "S", "40.000"],
  ["2026-11-30T16:20", 3, "E", "200.000", "7.10"],
  ["2026-12-02T09:00", 3, "S", "60.000"],
  ["2026-12-09T10:00", 3, "S", "25.000"],
  // Arroz (KG)
  ["2026-09-20T08:30", 4, "E", "1000.000", "4.00"],
  ["2026-11-18T09:00", 4, "S", "120.500"],
  ["2026-11-30T10:00", 4, "S", "200.000"],
  ["2026-12-04T10:30", 4, "S", "90.000"],
  ["2026-12-10T08:00", 4, "E", "500.000", "4.50"],
  // Amoxicilina (CX)
  ["2026-09-18T09:00", 5, "E", "60", "45.00"],
  ["2026-11-03T09:00", 5, "S", "12"],
  // Luva (CX): custo médio 38,00 → 39,67 (entrada de 08/12)
  ["2026-09-18T09:00", 6, "E", "100", "38.00"],
  ["2026-10-12T10:00", 6, "S", "10"],
  ["2026-11-04T10:00", 6, "S", "20"],
  ["2026-12-03T10:00", 6, "S", "15"],
  ["2026-12-08T09:00", 6, "E", "50", "41.50"],
  // Filtro de óleo (UNID)
  ["2026-10-01T09:00", 7, "E", "20", "118.00"],
  ["2026-11-25T10:00", 7, "S", "4"],
  ["2026-12-10T10:00", 7, "S", "2"],
  // Óleo hidráulico (LTS)
  ["2026-10-01T09:00", 8, "E", "200.000", "135.00"],
  ["2026-11-25T10:00", 8, "S", "20.000"],
  ["2026-12-08T10:00", 8, "S", "12.000"],
  ["2026-12-10T10:00", 8, "S", "8.000"],
  // Cimento (UNID)
  ["2026-10-01T09:00", 9, "E", "500", "36.50"],
  ["2026-10-20T10:00", 9, "S", "150"],
  ["2026-11-19T10:00", 9, "S", "80"],
  // Tinta (UNID)
  ["2026-10-01T09:00", 10, "E", "40", "289.90"],
  ["2026-11-19T10:00", 10, "S", "12"],
  // Álcool (LTS): sem saídas
  ["2026-10-15T09:00", 11, "E", "150.000", "9.80"],
  // Máscara (CX): acabou em 04/11 (fica "Sem saldo" depois disso)
  ["2026-10-15T09:00", 12, "E", "80", "31.00"],
  ["2026-11-04T10:00", 12, "S", "80"],
  // Feijão (KG): só passa a existir em 05/12
  ["2026-12-05T09:00", 13, "E", "300.000", "8.20"],
  ["2026-12-11T09:00", 13, "S", "50.500"],
  // Lâmpada (UNID)
  ["2026-10-10T09:00", 14, "E", "50", "8.90"],
  ["2026-11-20T10:00", 14, "S", "30"],
];

/** "120.500" → 120500 (milésimos); "4.20" → 420 (centavos). Trabalha com inteiros para não perder centavo. */
function toScaled(text: string, decimals: number): bigint {
  const [integer, fraction = ""] = text.trim().split(".");
  return BigInt(integer + fraction.padEnd(decimals, "0").slice(0, decimals));
}

/** Divisão que arredonda a metade para cima. */
const divRound = (numerator: bigint, denominator: bigint) =>
  (numerator * BigInt(2) + denominator) / (denominator * BigInt(2));

const cents = (value: bigint) => `${value / BigInt(100)}.${String(value % BigInt(100)).padStart(2, "0")}`;
const milli = (value: bigint) => `${value / BigInt(1000)}.${String(value % BigInt(1000)).padStart(3, "0")}`;

export async function getPosition(filters: PositionFilters): Promise<PositionReport> {
  await failIfAsked();

  // RN12: tudo o que foi lançado até 23:59 do dia escolhido, na ordem em que foi gravado.
  const until = `${filters.data}T23:59`;
  const launched = MOVEMENTS.filter(([at]) => at <= until).sort((a, b) => a[0].localeCompare(b[0]));

  type State = { balance: bigint; average: bigint }; // saldo em milésimos, custo médio em centavos
  const states = new Map<number, State>();
  for (const [, material, kind, quantity, cost] of launched) {
    const state = states.get(material) ?? { balance: BigInt(0), average: BigInt(0) };
    const quantityMilli = toScaled(quantity, 3);
    if (kind === "E") {
      const costCents = toScaled(cost ?? "0", 2);
      const balance = state.balance + quantityMilli;
      // RN09: custo médio móvel, em centavos.
      state.average = divRound(state.balance * state.average + quantityMilli * costCents, balance);
      state.balance = balance;
    } else {
      state.balance -= quantityMilli;
    }
    states.set(material, state);
  }

  let total = BigInt(0);
  let withoutBalance = 0;
  const items = [...states.entries()]
    .sort(([a], [b]) => MATERIALS[a].codigo.localeCompare(MATERIALS[b].codigo))
    .map(([id, state]): PositionItem => {
      const value = divRound(state.balance * state.average, BigInt(1000));
      total += value;
      if (state.balance === BigInt(0)) withoutBalance += 1;
      return {
        material: id,
        ...MATERIALS[id],
        saldo: milli(state.balance),
        custo_medio: cents(state.average),
        valor: cents(value),
      };
    });

  return {
    data: filters.data,
    valor_total: cents(total),
    materiais: items.length,
    sem_saldo: withoutBalance,
    itens: items,
  };
}
