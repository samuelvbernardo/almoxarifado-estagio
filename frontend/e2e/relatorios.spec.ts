import { expect, test, type Page } from "@playwright/test";

import { ADMIN, STOREKEEPER } from "./users";

// ATENÇÃO: a API do relatório de consumo (RF14) ainda não existe. Estes testes exercitam a TELA contra a camada
// simulada (frontend/src/services/consumption.mock.ts). O login é real. Quando a API real chegar, os números abaixo
// precisam ser ajustados ao que ela devolver, e o gancho (window.__CONSUMPTION_MOCK__) dá lugar a page.route.
//
// Dados simulados usados aqui (saídas de 2026):
//   Novembro: Obras R$ 9.570,80 · Educação R$ 1.679,10 · Saúde R$ 1.300,00 · Assistência R$ 1.112,00 · Adm R$ 413,40
//             total R$ 14.075,30 · 13 saídas · 10 materiais diferentes
//   Educação, de 01/11 a 31/12: Papel Sulfite 30 PCT a 27,90 + 25 PCT a 29,50 (o custo mudou) = 55 PCT, R$ 1.574,50

const NOVEMBER = { inicio: "2026-11-01", fim: "2026-11-30" };

const seam = (page: Page, config: { delayMs?: number; error?: "api" | "network" }) =>
  page.addInitScript((value) => {
    (window as unknown as { __CONSUMPTION_MOCK__?: unknown }).__CONSUMPTION_MOCK__ = value;
  }, config);

// O Next também usa role="alert" (anúncio de troca de página): por isso o filtro pelo texto.
const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
const startField = (page: Page) => page.getByLabel("Data inicial");
const endField = (page: Page) => page.getByLabel("Data final");
const sectorField = (page: Page) => page.getByLabel("Setor", { exact: true });
const indicators = (page: Page) => page.getByLabel("Indicadores do período");
const summary = (page: Page) => page.getByRole("table", { name: "Resumo do consumo por setor" });

async function open(page: Page, period = NOVEMBER) {
  await page.goto("/relatorios");
  await expect(page.getByRole("heading", { name: "Consumo por setor", level: 1 })).toBeVisible();
  await startField(page).fill(period.inicio);
  await endField(page).fill(period.fim);
}

test.describe("Almoxarife", () => {
  test.use({ storageState: STOREKEEPER.session });

  test("abre pelo menu e começa no mês atual", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Consumo por Setor", exact: true }).click();
    await expect(page).toHaveURL(/\/relatorios$/);
    await expect(page.getByRole("heading", { name: "Consumo por setor", level: 1 })).toBeVisible();
    await expect(startField(page)).toHaveValue(/^\d{4}-\d{2}-01$/);
    await expect(endField(page)).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    await expect(page.getByRole("note")).toContainText("Modo demonstração");
  });

  test("mostra o consumo de cada setor no período, com materiais, quantidades e valor", async ({ page }) => {
    await open(page);

    await expect(indicators(page)).toContainText("R$ 14.075,30");
    await expect(indicators(page)).toContainText("Secretaria de Obras");
    await expect(indicators(page)).toContainText("(68,0% do total)");
    await expect(indicators(page).getByText("Saídas registradas").locator("..")).toContainText("13");
    await expect(indicators(page).getByText("Materiais diferentes").locator("..")).toContainText("10");

    // Resumo: do maior para o menor valor, com o total do período.
    const rows = summary(page).getByRole("row");
    await expect(rows.nth(1)).toContainText("Secretaria de Obras");
    await expect(rows.nth(1)).toContainText("R$ 9.570,80");
    await expect(rows.nth(2)).toContainText("Secretaria de Educação");
    await expect(summary(page).getByRole("row").filter({ hasText: "Total do período" })).toContainText("R$ 14.075,30");

    // Detalhe: materiais, quantidades (com a unidade) e valor de um setor.
    const obras = page.getByRole("table", { name: "Materiais retirados por Secretaria de Obras" });
    await expect(obras.getByRole("row").filter({ hasText: "Cimento CP II 50kg" })).toContainText("80 UNID");
    await expect(obras.getByRole("row").filter({ hasText: "Cimento CP II 50kg" })).toContainText("R$ 2.920,00");
    await expect(obras.getByRole("row").filter({ hasText: "Óleo Hidráulico" })).toContainText("20,000 LTS");
    // Setor sem saída no período não aparece.
    await expect(page.getByRole("table", { name: "Materiais retirados por Secretaria de Agricultura" })).toHaveCount(0);
  });

  test("o valor usa o custo de cada saída, não o custo de hoje (RN09)", async ({ page }) => {
    await open(page, { inicio: "2026-11-01", fim: "2026-12-31" });
    await sectorField(page).selectOption({ label: "Secretaria de Educação" });

    const detail = page.getByRole("table", { name: "Materiais retirados por Secretaria de Educação" });
    // 30 × 27,90 + 25 × 29,50 = 1.574,50 (e não 55 × 29,50 = 1.622,50).
    const paper = detail.getByRole("row").filter({ hasText: "Papel Sulfite A4 75g" });
    await expect(paper).toContainText("55 PCT");
    await expect(paper).toContainText("R$ 1.574,50");
    // 120,5 × 4,20 + 90 × 4,60 = 920,10
    const rice = detail.getByRole("row").filter({ hasText: "Arroz Agulhinha" });
    await expect(rice).toContainText("210,500 KG");
    await expect(rice).toContainText("R$ 920,10");
    await expect(indicators(page)).toContainText("R$ 2.830,60");
  });

  test("filtra por setor", async ({ page }) => {
    await open(page);
    await sectorField(page).selectOption({ label: "Secretaria de Obras" });

    await expect(summary(page).getByRole("row").filter({ hasText: "Secretaria de Obras" })).toBeVisible();
    await expect(summary(page).getByRole("row").filter({ hasText: "Secretaria de Educação" })).toHaveCount(0);
    await expect(indicators(page)).toContainText("R$ 9.570,80");
    await expect(indicators(page)).toContainText("(100,0% do total)");

    await sectorField(page).selectOption({ label: "Todos os setores" });
    await expect(indicators(page)).toContainText("R$ 14.075,30");
  });

  test("período sem saídas diz isso e desliga o botão de imprimir", async ({ page }) => {
    await open(page, { inicio: "2026-01-01", fim: "2026-01-31" });
    await expect(page.getByText("Nenhuma saída registrada de 01/01/2026 a 31/01/2026.")).toBeVisible();
    await expect(page.getByText("Escolha outro período ou outro setor.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Imprimir", exact: true })).toBeDisabled();
  });

  test("período inválido mostra o que corrigir e não pede o relatório", async ({ page }) => {
    await open(page);
    await endField(page).fill("");
    await expect(page.getByText("Informe a data final.", { exact: true })).toBeVisible();
    await expect(page.getByText("Corrija o período para ver o relatório.")).toBeVisible();
    await expect(indicators(page)).toHaveCount(0);

    await endField(page).fill("2026-10-15");
    await expect(page.getByText("A data final não pode ser anterior à data inicial.", { exact: true })).toBeVisible();

    await startField(page).fill("");
    await expect(page.getByText("Informe a data inicial.", { exact: true })).toBeVisible();

    await startField(page).fill("2026-10-01");
    await expect(indicators(page)).toContainText("R$ 938,00"); // 1º a 15 de outubro: 20 × 27,90 + 10 × 38,00
  });

  test("falha do servidor mostra mensagem e deixa tentar de novo", async ({ page }) => {
    await seam(page, { error: "api" });
    await open(page);
    await expect(alert(page, "Não foi possível carregar o relatório de consumo. Tente de novo.")).toBeVisible();
    await expect(indicators(page)).toHaveCount(0); // nada inventado

    await page.evaluate(() => {
      (window as unknown as { __CONSUMPTION_MOCK__?: unknown }).__CONSUMPTION_MOCK__ = {};
    });
    await page.getByRole("button", { name: "Tentar de novo", exact: true }).click();
    await expect(indicators(page)).toContainText("R$ 14.075,30");
  });

  test("falha de conexão tem mensagem própria", async ({ page }) => {
    await seam(page, { error: "network" });
    await open(page);
    await expect(alert(page, "Falha de conexão: não foi possível falar com o servidor.")).toBeVisible();
  });

  test("imprimir chama a impressão do navegador, e a versão impressa esconde menu e filtros (RF16)", async ({
    page,
  }) => {
    await open(page);
    await expect(indicators(page)).toBeVisible();

    await page.evaluate(() => {
      (window as unknown as { __printed?: boolean }).__printed = false;
      window.print = () => {
        (window as unknown as { __printed?: boolean }).__printed = true;
      };
    });
    await page.getByRole("button", { name: "Imprimir", exact: true }).click();
    expect(await page.evaluate(() => (window as unknown as { __printed?: boolean }).__printed)).toBe(true);

    await page.emulateMedia({ media: "print" });
    await expect(page.locator("aside")).toBeHidden();
    await expect(page.getByRole("form", { name: "Filtros do relatório" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Imprimir", exact: true })).toBeHidden();
    await expect(page.getByRole("heading", { name: "Consumo por setor", level: 1 })).toBeVisible();
    await expect(page.getByText("Período: 01/11/2026 a 30/11/2026 · Setor: Todos os setores")).toBeVisible();
    await expect(summary(page)).toBeVisible();
  });

  test("funciona só com o teclado (RNF01)", async ({ page }) => {
    await open(page);
    await expect(indicators(page)).toBeVisible();

    // Ordem de foco: Imprimir → data inicial (e as seguintes). A lista de setores muda com as setas.
    await page.getByRole("button", { name: "Imprimir", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(startField(page)).toBeFocused();

    await sectorField(page).focus();
    await page.keyboard.press("ArrowDown");
    await expect(sectorField(page)).toHaveValue("1");
    await expect(indicators(page)).toContainText("R$ 1.300,00"); // Secretaria de Saúde em novembro

    // Enter no botão Imprimir abre a impressão do navegador.
    await page.evaluate(() => {
      (window as unknown as { __printed?: boolean }).__printed = false;
      window.print = () => {
        (window as unknown as { __printed?: boolean }).__printed = true;
      };
    });
    await page.getByRole("button", { name: "Imprimir", exact: true }).focus();
    await page.keyboard.press("Enter");
    expect(await page.evaluate(() => (window as unknown as { __printed?: boolean }).__printed)).toBe(true);
  });
});

test.describe("Administrador", () => {
  test.use({ storageState: ADMIN.session });

  test("também acessa o relatório", async ({ page }) => {
    await open(page);
    await expect(indicators(page)).toContainText("R$ 14.075,30");
    await expect(page.getByRole("link", { name: "Consumo por Setor", exact: true })).toBeVisible();
  });
});
