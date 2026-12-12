import { expect, test, type Page } from "@playwright/test";

import { ADMIN, STOREKEEPER } from "./users";

// ATENÇÃO: a API da posição de estoque (RF15) ainda não existe. Estes testes exercitam a TELA contra a camada
// simulada (frontend/src/services/position.mock.ts). O login é real. Quando a API real chegar, os números abaixo
// precisam ser ajustados ao que ela devolver, e o gancho (window.__POSITION_MOCK__) dá lugar a page.route.
//
// Dados simulados usados aqui (calculados à parte, em Python, sem usar o código da tela):
//   Hoje (última movimentação em 11/12/2026): 14 materiais, 13 com saldo e 1 sem, total R$ 70.012,04
//   30/11/2026: 13 materiais (o Feijão só nasce em 05/12), total R$ 65.820,20
//   29/11/2026: total R$ 65.460,60. A entrada de Hipoclorito das 16:20 de 30/11 ainda não existe (RN12)
//   Papel Sulfite: custo médio R$ 27,64 em 30/11 e R$ 28,20 hoje, depois da entrada de 09/12 (RN09)
//   12/09/2026: só Papel (200 PCT a R$ 27,00) e Caneta (120 CX a R$ 22,00), total R$ 8.040,00

const two = (value: number) => String(value).padStart(2, "0");
const now = new Date();
const TODAY = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;

const seam = (page: Page, config: { delayMs?: number; error?: "api" | "network" }) =>
  page.addInitScript((value) => {
    (window as unknown as { __POSITION_MOCK__?: unknown }).__POSITION_MOCK__ = value;
  }, config);

// O Next também usa role="alert" (anúncio de troca de página): por isso o filtro pelo texto.
const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
const dateField = (page: Page) => page.getByLabel("Data da posição", { exact: true });
const searchField = (page: Page) => page.getByRole("searchbox", { name: "Buscar material" });
const indicators = (page: Page) => page.getByLabel("Indicadores da posição");
const table = (page: Page) => page.getByRole("table", { name: /^Posição de estoque em/ });
const row = (page: Page, code: string) => table(page).getByRole("row", { name: new RegExp(code) });
const indicator = (page: Page, name: string) => indicators(page).getByText(name, { exact: true }).locator("..");

async function open(page: Page, date?: string) {
  await page.goto("/posicao-estoque");
  await expect(page.getByRole("heading", { name: "Posição de estoque", level: 1 })).toBeVisible();
  if (date) await dateField(page).fill(date);
}

test.describe("Almoxarife", () => {
  test.use({ storageState: STOREKEEPER.session });

  test("abre pelo menu e começa na data de hoje", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Posição de Estoque", exact: true }).click();
    await expect(page).toHaveURL(/\/posicao-estoque$/);
    await expect(page.getByRole("heading", { name: "Posição de estoque", level: 1 })).toBeVisible();
    await expect(dateField(page)).toHaveValue(TODAY);
    await expect(page.getByRole("note")).toContainText("Modo demonstração");
  });

  test("mostra saldo, custo médio e valor de cada material, e o valor total do estoque", async ({ page }) => {
    await open(page);

    await expect(indicators(page)).toContainText("R$ 70.012,04");
    await expect(indicator(page, "Materiais")).toContainText("14");
    await expect(indicator(page, "Com saldo")).toContainText("13");
    await expect(indicator(page, "Sem saldo")).toContainText("1");

    // Em ordem de código, 10 por página.
    await expect(row(page, "MAT-00123")).toContainText("Papel Sulfite A4 75g");
    await expect(row(page, "MAT-00123")).toContainText("335 PCT");
    await expect(row(page, "MAT-00123")).toContainText("R$ 28,20");
    await expect(row(page, "MAT-00123")).toContainText("R$ 9.447,00");
    await expect(row(page, "MAT-00123")).toContainText("Com saldo");
    await expect(row(page, "MAT-00126")).toContainText("1.089,500 KG");
    await expect(row(page, "MAT-00126")).toContainText("R$ 4,23");
    await expect(row(page, "MAT-00126")).toContainText("R$ 4.608,59");
    await expect(row(page, "MAT-00132")).toBeVisible();
    await expect(row(page, "MAT-00133")).toBeHidden();

    // O total da última linha é o do estoque todo, não só o da página.
    await expect(table(page).getByRole("row", { name: /Total do estoque em/ })).toContainText("R$ 70.012,04");

    await expect(page.getByText("Mostrando 1–10 de 14 materiais")).toBeVisible();
    await expect(page.getByText("Página 1 de 2")).toBeVisible();
    await expect(page.getByRole("button", { name: "Anterior" })).toBeDisabled();
    await page.getByRole("button", { name: "Próxima" }).click();
    await expect(page.getByText("Página 2 de 2")).toBeVisible();
    await expect(page.getByText("Mostrando 11–14 de 14 materiais")).toBeVisible();
    await expect(row(page, "MAT-00135")).toContainText("Feijão Carioca Tipo 1");
    await expect(row(page, "MAT-00135")).toContainText("249,500 KG");
    await expect(row(page, "MAT-00135")).toContainText("R$ 2.045,90");
    await expect(row(page, "MAT-00123")).toBeHidden();
    await expect(page.getByRole("button", { name: "Próxima" })).toBeDisabled();
  });

  test("material sem saldo aparece escrito, não só em cor (RNF02)", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Próxima" }).click(); // a Máscara é o 12º material, na página 2
    await expect(row(page, "MAT-00134")).toContainText("Máscara Cirúrgica Descartável");
    await expect(row(page, "MAT-00134")).toContainText("00 CX");
    await expect(row(page, "MAT-00134")).toContainText("R$ 0,00");
    await expect(row(page, "MAT-00134")).toContainText("Sem saldo");
  });

  test("a posição segue a data e a hora dos lançamentos (RN12)", async ({ page }) => {
    // 29/11: o Hipoclorito ainda tem 300 LTS. A entrada de 200 LTS foi lançada às 16:20 de 30/11.
    await open(page, "2026-11-29");
    await expect(indicators(page)).toContainText("R$ 65.460,60");
    await expect(row(page, "MAT-00125")).toContainText("300,000 LTS");
    await expect(row(page, "MAT-00125")).toContainText("R$ 6,50");
    await expect(row(page, "MAT-00125")).toContainText("R$ 1.950,00");

    // 30/11: a entrada do fim da tarde já conta (a posição é a do fim do dia).
    await dateField(page).fill("2026-11-30");
    await expect(indicators(page)).toContainText("R$ 65.820,20");
    await expect(row(page, "MAT-00125")).toContainText("460,000 LTS");
    await expect(row(page, "MAT-00125")).toContainText("R$ 3.109,60");

    // O Feijão só passa a existir em 05/12: em 30/11 são 13 materiais.
    await expect(indicator(page, "Materiais")).toContainText("13");
    await expect(page.getByText("Mostrando 1–10 de 13 materiais")).toBeVisible();
    await page.getByRole("button", { name: "Próxima" }).click();
    await expect(row(page, "MAT-00133")).toBeVisible();
    await expect(row(page, "MAT-00135")).toHaveCount(0);
  });

  test("o valor usa o custo médio de cada data (RN09)", async ({ page }) => {
    await open(page, "2026-11-30");
    await expect(row(page, "MAT-00123")).toContainText("260 PCT");
    await expect(row(page, "MAT-00123")).toContainText("R$ 27,64");
    await expect(row(page, "MAT-00123")).toContainText("R$ 7.186,40");

    await dateField(page).fill(TODAY);
    // A entrada de 09/12 (100 PCT a R$ 29,50) subiu o custo médio para R$ 28,20.
    await expect(row(page, "MAT-00123")).toContainText("335 PCT");
    await expect(row(page, "MAT-00123")).toContainText("R$ 28,20");
    await expect(row(page, "MAT-00123")).toContainText("R$ 9.447,00");

    // Uma data antiga mostra só o que já existia e o custo da época.
    await dateField(page).fill("2026-09-12");
    await expect(indicators(page)).toContainText("R$ 8.040,00");
    await expect(indicator(page, "Materiais")).toContainText("2");
    await expect(row(page, "MAT-00123")).toContainText("200 PCT");
    await expect(row(page, "MAT-00123")).toContainText("R$ 27,00");
    await expect(row(page, "MAT-00124")).toContainText("R$ 2.640,00");
  });

  test("data sem nenhum lançamento diz isso e desliga o botão de imprimir", async ({ page }) => {
    await open(page, "2026-01-01");
    await expect(page.getByText("Nenhum material tinha lançamento até 01/01/2026.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Imprimir", exact: true })).toBeDisabled();
  });

  test("busca por código ou descrição, sem diferenciar maiúsculas nem acentos", async ({ page }) => {
    await open(page, "2026-11-30");

    await searchField(page).fill("arroz");
    await expect(page.getByText("Mostrando 1–1 de 1 material")).toBeVisible();
    await expect(row(page, "MAT-00126")).toBeVisible();
    await expect(row(page, "MAT-00123")).toHaveCount(0);

    await searchField(page).fill("00133");
    await expect(row(page, "MAT-00133")).toContainText("Álcool 70% 1L");
    await expect(page.getByText("Mostrando 1–1 de 1 material")).toBeVisible();

    await searchField(page).fill("sodio"); // sem acento acha "Sódio"
    await expect(row(page, "MAT-00125")).toContainText("Hipoclorito de Sódio 2,5%");

    await searchField(page).fill("OLEO"); // maiúsculas e sem acento: Filtro de Óleo e Óleo Hidráulico
    await expect(page.getByText("Mostrando 1–2 de 2 materiais")).toBeVisible();

    // A busca só filtra a lista: o total do estoque continua o do estoque todo.
    await expect(indicators(page)).toContainText("R$ 65.820,20");

    await searchField(page).fill("zzz");
    await expect(page.getByText("Nenhum material encontrado para “zzz”.")).toBeVisible();
  });

  test("data inválida mostra o que corrigir e não pede a posição", async ({ page }) => {
    await open(page);

    await dateField(page).fill("");
    await expect(page.getByText("Informe a data da posição.")).toBeVisible();
    await expect(page.getByText("Corrija a data para ver a posição.")).toBeVisible();
    await expect(indicators(page)).toBeHidden();

    await dateField(page).fill("2999-12-31");
    await expect(page.getByText("A data não pode ser futura.")).toBeVisible();
    await expect(page.getByText("Corrija a data para ver a posição.")).toBeVisible();

    await dateField(page).fill("2026-11-30");
    await expect(page.getByText("A data não pode ser futura.")).toBeHidden();
    await expect(indicators(page)).toContainText("R$ 65.820,20");
  });

  test("falha do servidor mostra mensagem e deixa tentar de novo", async ({ page }) => {
    await seam(page, { error: "api" });
    await page.goto("/posicao-estoque");
    await expect(alert(page, "Não foi possível carregar a posição de estoque. Tente de novo.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible();

    // Passado o problema, "Tentar de novo" traz a posição.
    await page.evaluate(() => {
      (window as unknown as { __POSITION_MOCK__?: unknown }).__POSITION_MOCK__ = {};
    });
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(indicators(page)).toContainText("R$ 70.012,04");
  });

  test("falha de conexão tem mensagem própria", async ({ page }) => {
    await seam(page, { error: "network" });
    await page.goto("/posicao-estoque");
    await expect(alert(page, "Falha de conexão: não foi possível falar com o servidor.")).toBeVisible();
  });

  test("imprimir chama a impressão do navegador, e a versão impressa traz todos os materiais (RF16)", async ({
    page,
  }) => {
    await open(page, "2026-11-30");
    await expect(indicators(page)).toBeVisible();
    await expect(row(page, "MAT-00136")).toBeHidden(); // na tela, o 13º material está na página 2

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
    await expect(page.getByRole("navigation", { name: "Paginação" })).toBeHidden();
    await expect(page.getByRole("heading", { name: "Posição de estoque", level: 1 })).toBeVisible();
    await expect(page.getByText("Almoxarifado Municipal · Posição em 30/11/2026")).toBeVisible();
    // Na impressão entram todos os materiais, não só a página que estava na tela.
    await expect(row(page, "MAT-00123")).toBeVisible();
    await expect(row(page, "MAT-00136")).toBeVisible();
    await expect(table(page).getByRole("row", { name: /Total do estoque em 30\/11\/2026/ })).toContainText(
      "R$ 65.820,20",
    );
  });

  test("funciona só com o teclado (RNF01)", async ({ page }) => {
    await open(page, "2026-11-30");
    await expect(indicators(page)).toBeVisible();

    // Ordem de foco: Imprimir → data → busca → Próxima (o "Anterior" está desligado na página 1).
    // O campo de data do navegador tem dia, mês e ano, e o Tab passa por cada parte: por isso a busca é focada direto.
    await page.getByRole("button", { name: "Imprimir", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(dateField(page)).toBeFocused();
    await searchField(page).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Próxima" })).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(page.getByText("Página 2 de 2")).toBeVisible();
    await expect(row(page, "MAT-00136")).toBeVisible();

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

  test("também acessa a posição de estoque", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Posição de Estoque", exact: true }).click();
    await expect(page).toHaveURL(/\/posicao-estoque$/);
    await expect(page.getByRole("heading", { name: "Posição de estoque", level: 1 })).toBeVisible();
    await expect(indicators(page)).toContainText("R$ 70.012,04");
  });
});
