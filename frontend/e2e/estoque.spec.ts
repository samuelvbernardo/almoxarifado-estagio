import { expect, test, type Page } from "@playwright/test";

import { ADMIN, STOREKEEPER } from "./users";

// ATENÇÃO: a API de consulta de saldo (RF11) ainda não existe. Estes testes exercitam a TELA contra a camada simulada
// (frontend/src/services/stock.mock.ts): 5.000 materiais, sendo 6 conhecidos (os do protótipo) e 4.994 gerados.
// O login é real. Quando a API real chegar, os dados e as mensagens abaixo precisam ser ajustados ao que ela devolver,
// e os "ganchos" (window.__STOCK_MOCK__) dão lugar a page.route.
//
// Materiais conhecidos (código · descrição · categoria · saldo / mínimo):
//   MAT-01019 Caneta Esferográfica Azul 1.0mm · Papelaria · 00 CX / 10 CX (abaixo)
//   MAT-01042 Papel Sulfite A4 75g/m² Alcalino · Papelaria · 42 CX / 30 CX
//   MAT-02005 Hipoclorito de Sódio 2,5% Sanitizante · Limpeza · 110,000 LTS / 50,000 LTS
//   MAT-03011 Arroz Agulhinha Tipo 1 Polido · Alimentos · 15 PCT / 20 PCT (abaixo)
//   MAT-04018 Amoxicilina 500mg Cápsulas · Medicamentos · 08 CX / 25 CX (abaixo)
//   MAT-05088 Filtro Óleo Diesel Trator Massey 4292 · Peças e Mecânica · 02 UNID / 04 UNID (abaixo)

const SEARCH = "Buscar por descrição ou código";
const FIRST_PAGE = "Mostrando 1 - 20 de 5.000 materiais";

const searchBox = (page: Page) => page.getByLabel(SEARCH);
const categorySelect = (page: Page) => page.getByLabel("Categoria", { exact: true });
const bodyRows = (page: Page) => page.locator("tbody tr");
const rowOf = (page: Page, text: string) => page.getByRole("row").filter({ hasText: text });
// O Next injeta um role="alert" próprio (anunciador de rota); por isso o alerta da tela é achado pelo texto.
const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });

/** Define o gancho da simulação antes de a tela abrir (espera, erro ou catálogo vazio). */
const seam = (page: Page, config: { delayMs?: number; error?: "api" | "network"; empty?: boolean }) =>
  page.addInitScript((value) => {
    (window as unknown as { __STOCK_MOCK__?: unknown }).__STOCK_MOCK__ = value;
  }, config);

async function open(page: Page) {
  await page.goto("/estoque");
  await expect(page.getByText(FIRST_PAGE)).toBeVisible();
}

test.describe("Almoxarife", () => {
  test.use({ storageState: STOREKEEPER.session });

  test("abre pelo menu e mostra título, busca, categoria, colunas e rodapé", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Consulta de Saldo", exact: true }).click();
    await expect(page).toHaveURL(/\/estoque$/);
    await expect(page.getByRole("heading", { name: "Consulta de saldo", exact: true })).toBeVisible();
    await expect(searchBox(page)).toBeVisible();
    await expect(categorySelect(page)).toHaveValue("");
    await expect(categorySelect(page).locator("option").first()).toHaveText("Todas as categorias");
    for (const column of [/código/i, /descrição/i, /localização/i, /^saldo$/i, /est\. mínimo/i, /aviso/i]) {
      await expect(page.getByRole("columnheader", { name: column })).toBeVisible();
    }
    await expect(page.getByText(FIRST_PAGE)).toBeVisible();
    await expect(page.getByRole("note")).toContainText("Modo demonstração");
  });

  test("lista código, descrição, categoria, localização, unidade, saldo e mínimo", async ({ page }) => {
    await open(page);
    await expect(bodyRows(page)).toHaveCount(20);
    // na ordem do servidor (por código), os 6 conhecidos vêm primeiro
    await expect(bodyRows(page).nth(0)).toContainText("MAT-01019");
    await expect(bodyRows(page).nth(5)).toContainText("MAT-05088");

    const paper = rowOf(page, "MAT-01042");
    await expect(paper).toContainText("Papel Sulfite A4 75g/m² Alcalino");
    await expect(paper).toContainText("Papelaria");
    await expect(paper).toContainText("Rua 02 - Prat. B3 - Box 04");
    await expect(paper).toContainText("42 CX");
    await expect(paper).toContainText("30 CX");
    await expect(paper).toContainText("Sem aviso");
    await expect(paper).not.toContainText("Abaixo do mínimo");

    const bleach = rowOf(page, "MAT-02005"); // LTS tem 3 casas decimais
    await expect(bleach).toContainText("110,000 LTS");
    await expect(bleach).toContainText("50,000 LTS");
    await expect(bleach).toContainText("Limpeza");
  });

  test("avisa 'Abaixo do mínimo' em texto, só quando o saldo é menor que o mínimo", async ({ page }) => {
    await open(page);
    for (const [code, balance] of [["MAT-04018", "08 CX"], ["MAT-05088", "02 UNID"], ["MAT-03011", "15 PCT"], ["MAT-01019", "00 CX"]]) {
      const row = rowOf(page, code);
      await expect(row).toContainText("Abaixo do mínimo");
      await expect(row).toContainText(balance);
    }
    await expect(rowOf(page, "MAT-01042")).not.toContainText("Abaixo do mínimo");
    await expect(rowOf(page, "MAT-02005")).not.toContainText("Abaixo do mínimo");
  });

  test("busca por nome, sem diferenciar maiúsculas nem acentos", async ({ page }) => {
    await open(page);
    await searchBox(page).fill("amoxicilina");
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText("MAT-04018");
    await expect(page.getByText("Mostrando 1 - 1 de 1 materiais")).toBeVisible();

    await searchBox(page).fill("HIPOCLORITO DE SÓDIO");
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText("MAT-02005");

    await searchBox(page).fill("cápsulas");
    await expect(bodyRows(page).first()).toContainText("MAT-04018");
  });

  test("busca por código, com ou sem o prefixo MAT-", async ({ page }) => {
    await open(page);
    await searchBox(page).fill("05088");
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText("Filtro Óleo Diesel Trator Massey 4292");

    await searchBox(page).fill("mat-04018");
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText("Amoxicilina");
  });

  test("filtra por categoria e volta para todas", async ({ page }) => {
    await open(page);
    await categorySelect(page).selectOption({ label: "Medicamentos" });
    await expect(page.getByText(FIRST_PAGE)).toBeHidden();
    await expect(bodyRows(page).first()).toContainText("MAT-04018"); // o 1º Medicamentos por código
    const rows = await bodyRows(page).allTextContents();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((text) => text.includes("Medicamentos"))).toBe(true);

    await categorySelect(page).selectOption({ label: "Todas as categorias" });
    await expect(page.getByText(FIRST_PAGE)).toBeVisible();
    await expect(categorySelect(page)).toHaveValue("");
  });

  test("busca e categoria juntas mostram só o que atende às duas", async ({ page }) => {
    await open(page);
    await searchBox(page).fill("papel");
    await expect(bodyRows(page)).toHaveCount(1);
    await categorySelect(page).selectOption({ label: "Papelaria" });
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText("MAT-01042");

    await categorySelect(page).selectOption({ label: "Limpeza" }); // papel não é de Limpeza
    await expect(page.getByText("Nenhum material encontrado para “papel” na categoria Limpeza.")).toBeVisible();

    await searchBox(page).fill("caneta");
    await categorySelect(page).selectOption({ label: "Papelaria" });
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(bodyRows(page).first()).toContainText("MAT-01019");
  });

  test("limpar a busca e limpar o filtro devolvem a lista completa", async ({ page }) => {
    await open(page);
    await searchBox(page).fill("amoxicilina");
    await expect(bodyRows(page)).toHaveCount(1);
    await searchBox(page).fill("");
    await expect(page.getByText(FIRST_PAGE)).toBeVisible();

    await categorySelect(page).selectOption({ label: "EPI" });
    await expect(page.getByText(FIRST_PAGE)).toBeHidden();
    await categorySelect(page).selectOption({ label: "Todas as categorias" });
    await expect(page.getByText(FIRST_PAGE)).toBeVisible();
  });

  test("sem resultados: explica e oferece limpar busca e filtros", async ({ page }) => {
    await open(page);
    await searchBox(page).fill("zzzz");
    await expect(page.getByText("Nenhum material encontrado para “zzzz”.")).toBeVisible();
    await expect(page.getByText("Mostrando 0 de 0 materiais")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Paginação" })).toHaveCount(0);

    await page.getByRole("button", { name: "Limpar busca e filtros", exact: true }).click();
    await expect(searchBox(page)).toHaveValue("");
    await expect(searchBox(page)).toBeFocused();
    await expect(page.getByText(FIRST_PAGE)).toBeVisible();
  });

  test("categoria sem resultado com a busca: mensagem cita a categoria", async ({ page }) => {
    await open(page);
    await categorySelect(page).selectOption({ label: "Limpeza" });
    await searchBox(page).fill("amoxicilina");
    await expect(page.getByText("Nenhum material encontrado para “amoxicilina” na categoria Limpeza.")).toBeVisible();
  });

  test("catálogo vazio mostra 'Nenhum material cadastrado.'", async ({ page }) => {
    await seam(page, { empty: true });
    await page.goto("/estoque");
    await expect(page.getByText("Nenhum material cadastrado.")).toBeVisible();
    await expect(page.getByText("Mostrando 0 de 0 materiais")).toBeVisible();
    await expect(page.getByRole("button", { name: "Limpar busca e filtros" })).toHaveCount(0);
  });

  test("mostra 'Carregando saldos…' enquanto a consulta não volta", async ({ page }) => {
    await seam(page, { delayMs: 2000 });
    await page.goto("/estoque");
    await expect(page.getByText("Carregando saldos…")).toBeVisible();
    await expect(bodyRows(page)).toHaveCount(1); // só a linha de carregamento
    await expect(page.getByText(FIRST_PAGE)).toBeVisible();
    await expect(page.getByText("Carregando saldos…")).toBeHidden();
  });

  test("erro da API: mensagem clara, sem dados falsos, e 'Tentar de novo' recupera", async ({ page }) => {
    await seam(page, { error: "api" });
    await page.goto("/estoque");
    await expect(alert(page, "Não foi possível carregar o saldo dos materiais. Tente de novo.")).toBeVisible();
    await expect(page.getByText("MAT-01042")).toHaveCount(0); // nada de saldo inventado

    await page.evaluate(() => {
      (window as unknown as { __STOCK_MOCK__?: unknown }).__STOCK_MOCK__ = {};
    });
    await page.getByRole("button", { name: "Tentar de novo", exact: true }).click();
    await expect(page.getByText(FIRST_PAGE)).toBeVisible();
  });

  test("falha de conexão tem mensagem própria", async ({ page }) => {
    await seam(page, { error: "network" });
    await page.goto("/estoque");
    await expect(alert(page, "Falha de conexão: não foi possível falar com o servidor.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Tentar de novo", exact: true })).toBeVisible();
  });

  test("paginação: próxima, número, última página e anterior desabilitada na primeira", async ({ page }) => {
    await open(page);
    const nav = page.getByRole("navigation", { name: "Paginação" });
    await expect(nav.getByRole("button", { name: "Página anterior", exact: true })).toBeDisabled();
    await expect(nav.getByRole("button", { name: "Página 1", exact: true })).toHaveAttribute("aria-current", "page");
    for (const label of ["Página 2", "Página 3", "Página 250"]) await expect(nav.getByRole("button", { name: label, exact: true })).toBeVisible();

    await nav.getByRole("button", { name: "Próxima página", exact: true }).click();
    await expect(page.getByText("Mostrando 21 - 40 de 5.000 materiais")).toBeVisible();
    await expect(nav.getByRole("button", { name: "Página 2", exact: true })).toHaveAttribute("aria-current", "page");

    await nav.getByRole("button", { name: "Página 250", exact: true }).click();
    await expect(page.getByText("Mostrando 4.981 - 5.000 de 5.000 materiais")).toBeVisible();
    await expect(nav.getByRole("button", { name: "Próxima página", exact: true })).toBeDisabled();
  });

  test("mudar a busca volta para a página 1", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Página 3", exact: true }).click();
    await expect(page.getByText("Mostrando 41 - 60 de 5.000 materiais")).toBeVisible();
    await searchBox(page).fill("parafuso");
    await expect(page.getByText(/^Mostrando 1 - 20 de [\d.]+ materiais$/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Página 1", exact: true })).toHaveAttribute("aria-current", "page");
  });

  test("é só consulta: não há campo, botão ou ação para alterar o saldo (RN01)", async ({ page }) => {
    await open(page);
    await expect(page.locator("tbody").getByRole("button")).toHaveCount(0);
    await expect(page.locator("tbody").getByRole("textbox")).toHaveCount(0);
    await expect(page.locator("tbody").getByRole("spinbutton")).toHaveCount(0);
    await expect(page.locator("table [contenteditable], table input, table select, table textarea")).toHaveCount(0);
    await expect(page.getByRole("columnheader", { name: /ações/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /editar|ajust|alterar|excluir|remover|salvar|inserir/i })).toHaveCount(0);
    // os únicos campos da tela são a busca e a categoria
    await expect(page.getByRole("searchbox")).toHaveCount(1);
    await expect(page.getByRole("combobox")).toHaveCount(1);
  });

  test("a busca espera a pessoa parar de digitar (não consulta a cada tecla)", async ({ page }) => {
    await open(page);
    const calls = () => page.evaluate(() => (window as unknown as { __STOCK_MOCK_CALLS__?: number }).__STOCK_MOCK_CALLS__ ?? 0);
    const before = await calls();
    await searchBox(page).pressSequentially("amoxicilina", { delay: 40 }); // 11 teclas
    await expect(bodyRows(page)).toHaveCount(1);
    const made = (await calls()) - before;
    expect(made).toBeGreaterThanOrEqual(1);
    expect(made).toBeLessThanOrEqual(3); // com 11 teclas, sem debounce seriam 11
  });

  test("funciona só com o teclado (RNF01): busca, categoria e paginação", async ({ page }) => {
    await open(page);
    await searchBox(page).focus();
    await page.keyboard.type("amox");
    await expect(bodyRows(page)).toHaveCount(1);

    await page.keyboard.press("Tab");
    await expect(categorySelect(page)).toBeFocused();
    await page.keyboard.press("ArrowDown"); // 1ª categoria: Papelaria
    await expect(categorySelect(page)).toHaveValue("1");
    await expect(page.getByText("Nenhum material encontrado para “amox” na categoria Papelaria.")).toBeVisible();
    await page.keyboard.press("ArrowUp"); // volta para "Todas as categorias"
    await expect(categorySelect(page)).toHaveValue("");
    await expect(bodyRows(page)).toHaveCount(1);

    await page.keyboard.press("Shift+Tab");
    await expect(searchBox(page)).toBeFocused();
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Backspace");
    await expect(page.getByText(FIRST_PAGE)).toBeVisible();

    await page.keyboard.press("Tab"); // categoria
    await page.keyboard.press("Tab"); // "Página anterior" está desabilitada e é pulada
    await expect(page.getByRole("button", { name: "Página 1", exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Página 2", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Mostrando 21 - 40 de 5.000 materiais")).toBeVisible();
  });

  test("RNF11: abre em até 2 s com 5.000 materiais e a busca responde em até 2 s", async ({ page }, testInfo) => {
    // Mede só a TELA (carregar, montar uma página de 20 linhas, buscar) contra a simulação com 5.000 materiais.
    // NÃO mede a API nem o banco com 100.000 movimentações: isso é do backend e precisa de teste próprio.
    await open(page); // aquece: no npm run dev a primeira visita compila a tela
    const openStart = Date.now();
    await page.reload();
    await expect(rowOf(page, "MAT-01042")).toBeVisible();
    const openMs = Date.now() - openStart;

    expect(await bodyRows(page).count()).toBeLessThanOrEqual(20); // só uma página é montada, não os 5.000

    const searchStart = Date.now();
    await searchBox(page).fill("amoxicilina");
    await expect(bodyRows(page)).toHaveCount(1);
    const searchMs = Date.now() - searchStart;

    const summary = `abrir: ${openMs} ms · buscar: ${searchMs} ms (5.000 materiais simulados, espera simulada de 250 ms por consulta, debounce de 300 ms)`;
    testInfo.annotations.push({ type: "desempenho", description: summary });
    console.log(`[RNF11] ${summary}`);
    expect(openMs).toBeLessThan(2000);
    expect(searchMs).toBeLessThan(2000);
  });
});

test.describe("Administrador", () => {
  test.use({ storageState: ADMIN.session });

  test("acessa a consulta de saldo e vê os materiais", async ({ page }) => {
    await open(page);
    await expect(page.getByRole("heading", { name: "Consulta de saldo", exact: true })).toBeVisible();
    await expect(rowOf(page, "MAT-04018")).toContainText("Abaixo do mínimo");
  });
});

test.describe("Sem login", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("quem não está autenticado volta para o login", async ({ page }) => {
    await page.goto("/estoque");
    await expect(page).toHaveURL(/\/login/);
  });
});
