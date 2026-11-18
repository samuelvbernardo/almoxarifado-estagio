import { expect, test, type Page } from "@playwright/test";

import { ADMIN, STOREKEEPER } from "./users";

// ATENÇÃO: a API de entrada ainda não existe. Estes testes exercitam a TELA contra a camada simulada
// (frontend/src/services/entries.mock.ts): fornecedores, materiais e o registro são simulados; o login é real.
// Quando a API real chegar, os ids e as mensagens abaixo precisam ser ajustados ao que ela devolver.
// Fornecedores ativos (ids): 1 Papelaria, 2 Farmacêutica, 3 Vortex, 4 Auto Peças. O 5 é inativo.
// Materiais ativos (ids): 1 Rolamento UNID, 2 Parafuso CX, 3 Luva UNID, 4 Óleo LTS, 5 Farinha KG, 6 Papel PCT. O 7 é inativo.
// A nota 001 / 1234 do fornecedor 1 já existe na simulação (serve para a nota duplicada, RN10).

const isoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const shift = (iso: string, days: number) => {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const br = (iso: string) => iso.split("-").reverse().join("/");
const TODAY = br(isoToday());
const YESTERDAY = br(shift(isoToday(), -1));
const TOMORROW = br(shift(isoToday(), 1));

const SUPPLIER_LABEL = "Fornecedor (CNPJ / Razão Social)";

async function fillHeader(page: Page, header: { supplier?: string; number?: string; series?: string; issue?: string; entry?: string } = {}) {
  const { supplier = "3", number = "142981", series = "001", issue = YESTERDAY, entry = TODAY } = header;
  await page.getByLabel(SUPPLIER_LABEL).selectOption(supplier);
  await page.getByLabel("Número da NF").fill(number);
  await page.getByLabel("Série").fill(series);
  await page.getByLabel("Data de emissão").fill(issue);
  await page.getByLabel("Data de entrada").fill(entry);
}

/** Abre uma linha nova e preenche, sem confirmar. */
async function openRow(page: Page, line: string, material: string, quantity: string, price: string) {
  await page.getByRole("button", { name: "Adicionar item", exact: true }).click();
  await page.getByLabel(`Material da linha ${line}`).selectOption(material);
  await page.getByLabel(`Quantidade da linha ${line}`).fill(quantity);
  await page.getByLabel(`Valor unitário da linha ${line}`).fill(price);
}

async function addItem(page: Page, line: string, material: string, quantity: string, price: string) {
  await openRow(page, line, material, quantity, price);
  await page.getByRole("button", { name: `Salvar linha ${line}`, exact: true }).click();
  await expect(page.getByRole("button", { name: `Editar linha ${line}`, exact: true })).toBeVisible();
}

const register = (page: Page) => page.getByRole("button", { name: "Registrar entrada", exact: true }).click();
const saved = (page: Page) => page.getByText("Entrada registrada.", { exact: true });
const total = (page: Page) => page.getByLabel("Valor total da entrada");
// O Next injeta um role="alert" próprio (anunciador de rota); por isso o alerta da tela é sempre achado pelo texto.
const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });

test.describe("Almoxarife", () => {
  test.use({ storageState: STOREKEEPER.session });

  test.beforeEach(async ({ page }) => {
    await page.goto("/entradas");
    await expect(page.getByRole("heading", { name: "Entrada de material", exact: true })).toBeVisible();
  });

  test("mostra os campos da nota, a área de itens e o resumo", async ({ page }) => {
    await expect(page.getByRole("heading", { name: /1\. dados da nota fiscal/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /2\. itens da entrada/i })).toBeVisible();
    for (const label of [SUPPLIER_LABEL, "Número da NF", "Série", "Data de emissão", "Data de entrada"]) {
      await expect(page.getByLabel(label)).toBeVisible();
    }
    for (const column of [/^item$/i, /código/i, /descrição/i, /unidade/i, /quantidade/i, /valor unitário/i, /valor total/i, /ações/i]) {
      await expect(page.getByRole("columnheader", { name: column })).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "Cancelar", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Registrar entrada", exact: true })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Salvar Rascunho", exact: true })).toBeDisabled(); // sem endpoint de rascunho
    await expect(page.getByText("Nenhum item adicionado.")).toBeVisible();
    await expect(total(page)).toHaveText("R$ 0,00");
    await expect(page.getByRole("note")).toContainText("Modo demonstração");
  });

  test("lista só fornecedores ativos (RN05)", async ({ page }) => {
    const options = page.getByLabel(SUPPLIER_LABEL).locator("option");
    await expect(options).toHaveCount(5); // "Selecione o fornecedor" + 4 ativos
    const texts = await options.allTextContents();
    expect(texts.some((text) => text.includes("Vortex") && text.includes("09.182.734/0001-92"))).toBe(true);
    expect(texts.some((text) => text.includes("Distribuidora Antiga"))).toBe(false);
    await expect(page.getByLabel(SUPPLIER_LABEL).locator("option[value='5']")).toHaveCount(0); // o inativo não é selecionável
  });

  test("lista só materiais ativos (RN07)", async ({ page }) => {
    await page.getByRole("button", { name: "Adicionar item", exact: true }).click();
    const options = page.getByLabel("Material da linha 01").locator("option");
    await expect(options).toHaveCount(7); // "Selecione o material" + 6 ativos
    const texts = await options.allTextContents();
    expect(texts.some((text) => text.includes("Rolamento Blindado"))).toBe(true);
    expect(texts.some((text) => text.includes("Fita Isolante"))).toBe(false);
    await expect(page.getByLabel("Material da linha 01").locator("option[value='7']")).toHaveCount(0);
  });

  test("campos obrigatórios: mostra as mensagens e não registra", async ({ page }) => {
    await register(page);
    for (const message of [
      "Selecione um fornecedor ativo da lista.",
      "Informe o número da nota fiscal.",
      "Informe a série da nota fiscal.",
      "Informe a data de emissão.",
      "Informe a data de entrada.",
    ]) {
      await expect(page.getByText(message, { exact: true })).toBeVisible();
    }
    await expect(alert(page, "Adicione pelo menos um item")).toBeVisible();
    await expect(page.getByLabel("Número da NF")).toHaveAttribute("aria-invalid", "true");
    await expect(saved(page)).toBeHidden();
  });

  test("máscaras: número da NF, série em maiúsculas e datas", async ({ page }) => {
    await page.getByLabel("Número da NF").fill("142981");
    await expect(page.getByLabel("Número da NF")).toHaveValue("142.981");
    await page.getByLabel("Série").fill("ab-12");
    await expect(page.getByLabel("Série")).toHaveValue("AB1");
    await page.getByLabel("Data de emissão").fill("24032026");
    await expect(page.getByLabel("Data de emissão")).toHaveValue("24/03/2026");
  });

  test("número da NF zerado e data inexistente são recusados", async ({ page }) => {
    await fillHeader(page, { number: "0", issue: "31/02/2026" });
    await register(page);
    await expect(page.getByText("Número da NF inválido. Use de 1 a 9 números, por exemplo 000.142.981.", { exact: true })).toBeVisible();
    await expect(page.getByText("Data de emissão inválida. Use o formato dd/mm/aaaa, por exemplo 24/03/2026.", { exact: true })).toBeVisible();
  });

  test("RN12: emissão depois da entrada é recusada", async ({ page }) => {
    await fillHeader(page, { issue: TODAY, entry: YESTERDAY });
    await register(page);
    const message = page.getByText("A data de emissão não pode ser posterior à data de entrada. Corrija a emissão ou a entrada.", { exact: true });
    await expect(message).toBeVisible();
    await expect(page.getByLabel("Data de emissão")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Data de emissão")).toHaveAccessibleDescription(/posterior à data de entrada/);
  });

  test("RN12: entrada depois de hoje é recusada; entrada e emissão iguais a hoje valem", async ({ page }) => {
    await fillHeader(page, { issue: YESTERDAY, entry: TOMORROW });
    await register(page);
    await expect(page.getByText("A data de entrada não pode ser posterior a hoje. Informe hoje ou uma data anterior.", { exact: true })).toBeVisible();

    await page.getByLabel("Data de emissão").fill(TODAY);
    await page.getByLabel("Data de entrada").fill(TODAY);
    await register(page);
    await expect(page.getByText(/não pode ser posterior/)).toBeHidden();
  });

  test("adiciona um item e mostra código, unidade e totais", async ({ page }) => {
    await addItem(page, "01", "1", "50", "34,50");
    const row = page.getByRole("row").filter({ hasText: "MAT-00123" });
    await expect(row).toContainText("Rolamento Blindado 6204-2RS DDU");
    await expect(row).toContainText("UNID");
    await expect(row).toContainText("34,50");
    await expect(row).toContainText("1.725,00");
    await expect(total(page)).toHaveText("R$ 1.725,00");
    await expect(page.getByText("Total de itens:")).toContainText("01");
    await expect(page.getByText(/^1 item listado$/i)).toBeVisible();
  });

  test("adiciona vários itens, soma o total e remove uma linha", async ({ page }) => {
    await addItem(page, "01", "1", "50", "34,50"); // 1.725,00
    await addItem(page, "02", "2", "150", "18,20"); // 2.730,00
    await addItem(page, "03", "4", "120", "33,29"); // 3.994,80
    await expect(total(page)).toHaveText("R$ 8.449,80");
    await expect(page.getByText("Total de itens:")).toContainText("03");
    await expect(page.getByText("Mostrando 3 de 3 registros vinculados")).toBeVisible();

    await page.getByRole("button", { name: "Remover linha 02", exact: true }).click();
    await expect(total(page)).toHaveText("R$ 5.719,80");
    await expect(page.getByText("Mostrando 2 de 2 registros vinculados")).toBeVisible();
    await expect(page.getByRole("button", { name: "Editar linha 03", exact: true })).toHaveCount(0); // renumerou: agora são 01 e 02
    await expect(page.getByRole("button", { name: "Editar linha 02", exact: true })).toBeVisible();
  });

  test("RN13: quantidade respeita a unidade do material", async ({ page }) => {
    // Válidas: KG e LTS com 3 casas; UNID, PCT e CX inteiros.
    await addItem(page, "01", "5", "1,250", "10"); // KG
    await addItem(page, "02", "4", "2,500", "10"); // LTS
    await addItem(page, "03", "1", "5", "10"); // UNID
    await addItem(page, "04", "6", "3", "10"); // PCT
    await addItem(page, "05", "2", "2", "10"); // CX

    // Inválidas, todas na mesma linha, com o mesmo material trocado.
    const quantity = page.getByLabel("Quantidade da linha 06");
    const save = page.getByRole("button", { name: "Salvar linha 06", exact: true });
    await page.getByRole("button", { name: "Adicionar item", exact: true }).click();
    const cases: [string, string, string][] = [
      ["1", "2,5", "Material em UNID aceita só números inteiros. Remova as casas decimais."],
      ["6", "1,5", "Material em PCT aceita só números inteiros. Remova as casas decimais."],
      ["2", "0,5", "Material em CX aceita só números inteiros. Remova as casas decimais."],
      ["5", "1,2345", "Material em KG aceita até 3 casas decimais, por exemplo 1,250."],
      ["4", "0,0001", "Material em LTS aceita até 3 casas decimais, por exemplo 1,250."],
      ["5", "0", "Campo Quantidade deve ser maior que 0"],
      ["5", "-2", "Campo Quantidade deve ser maior que 0"],
      ["5", "", "Informe a quantidade."],
      ["5", "abc", "Quantidade inválida. Use apenas números e vírgula, por exemplo 1,250."],
    ];
    await page.getByLabel("Valor unitário da linha 06").fill("10");
    for (const [material, value, message] of cases) {
      await page.getByLabel("Material da linha 06").selectOption(material);
      await quantity.fill(value);
      await save.click();
      await expect(page.getByText(message, { exact: true })).toBeVisible();
      await expect(quantity).toHaveAttribute("aria-invalid", "true");
      await expect(page.getByRole("button", { name: "Editar linha 06", exact: true })).toHaveCount(0); // não confirmou
    }
    await expect(page.getByText("1 item contém pendência de preenchimento (Linha 06)")).toBeVisible();
  });

  test("valor unitário: obrigatório, sem negativo e com até 2 casas", async ({ page }) => {
    await page.getByRole("button", { name: "Adicionar item", exact: true }).click();
    await page.getByLabel("Material da linha 01").selectOption("1");
    await page.getByLabel("Quantidade da linha 01").fill("3");
    const price = page.getByLabel("Valor unitário da linha 01");
    const save = page.getByRole("button", { name: "Salvar linha 01", exact: true });

    const invalid: [string, string][] = [
      ["", "Informe o valor unitário."],
      ["-5", "O valor unitário não pode ser negativo."],
      ["12,345", "O valor unitário aceita até 2 casas decimais, por exemplo 12,50."],
      ["R$ 5", "Valor unitário inválido. Use apenas números e vírgula, por exemplo 12,50."],
    ];
    for (const [value, message] of invalid) {
      await price.fill(value);
      await save.click();
      await expect(page.getByText(message, { exact: true })).toBeVisible();
      await expect(price).toHaveAttribute("aria-invalid", "true");
    }
    await price.fill("12,5"); // vírgula e uma casa: vira 12,50
    await save.click();
    const row = page.getByRole("row").filter({ hasText: "MAT-00123" });
    await expect(row).toContainText("12,50");
    await expect(row).toContainText("37,50");
  });

  test("não registra sem itens nem com linha ainda em edição", async ({ page }) => {
    await fillHeader(page);
    await register(page);
    await expect(alert(page, "Adicione pelo menos um item à entrada")).toBeVisible();
    await expect(saved(page)).toBeHidden();
    await expect(page.getByLabel("Número da NF")).toHaveValue("142.981"); // não limpou

    await openRow(page, "01", "1", "3", "10"); // preenchida, mas não confirmada
    await register(page);
    await expect(alert(page, "Conclua ou cancele a linha 01 antes de registrar a entrada.")).toBeVisible();
    await expect(page.getByText("1 item contém pendência de preenchimento (Linha 01)")).toBeVisible();
    await expect(saved(page)).toBeHidden();
  });

  test("cancelar a edição devolve os valores da linha; cancelar linha nova a descarta", async ({ page }) => {
    await addItem(page, "01", "1", "50", "34,50");
    await page.getByRole("button", { name: "Editar linha 01", exact: true }).click();
    await page.getByLabel("Quantidade da linha 01").fill("99");
    await page.getByRole("button", { name: "Cancelar edição da linha 01", exact: true }).click();
    await expect(page.getByRole("row").filter({ hasText: "MAT-00123" })).toContainText("1.725,00");

    await page.getByRole("button", { name: "Adicionar item", exact: true }).click();
    await page.getByRole("button", { name: "Cancelar edição da linha 02", exact: true }).click();
    await expect(page.getByLabel("Material da linha 02")).toHaveCount(0);
  });

  test("RN10: nota repetida mostra a mensagem da API no número e mantém os dados", async ({ page }) => {
    await fillHeader(page, { supplier: "1", number: "1234", series: "001" }); // já existe na simulação
    await addItem(page, "01", "1", "5", "10");
    await register(page);

    const duplicated = "Esta nota fiscal (série 001, nº 1234) já foi lançada para este fornecedor.";
    await expect(page.getByText(duplicated, { exact: true })).toBeVisible();
    await expect(page.getByLabel("Número da NF")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Número da NF")).toHaveAccessibleDescription(duplicated);
    await expect(alert(page, "Entrada não registrada.")).toBeVisible();
    await expect(saved(page)).toBeHidden();
    // nada foi apagado
    await expect(page.getByLabel(SUPPLIER_LABEL)).toHaveValue("1");
    await expect(page.getByLabel("Número da NF")).toHaveValue("1.234");
    await expect(page.getByLabel("Data de entrada")).toHaveValue(TODAY);
    await expect(total(page)).toHaveText("R$ 50,00");

    // A nota é a combinação fornecedor + série + número: com outro fornecedor, passa.
    await page.getByLabel(SUPPLIER_LABEL).selectOption("3");
    await register(page);
    await expect(saved(page)).toBeVisible();
  });

  test("erro da API em um item (3º de 5): linha volta para edição, dados preservados, nada registrado", async ({ page }) => {
    // Verifica o comportamento da TELA. A garantia de que nenhum saldo muda (RNF12) é do backend e só pode ser
    // provada contra o núcleo de estoque real; aqui a simulação rejeita a entrada inteira e a tela se comporta.
    await fillHeader(page, { number: "555" });
    await addItem(page, "01", "1", "1", "10");
    await addItem(page, "02", "2", "1", "10");
    await addItem(page, "03", "3", "10000", "10"); // a simulação recusa quantidade acima de 9.999
    await addItem(page, "04", "4", "1", "10");
    await addItem(page, "05", "5", "1", "10");
    await register(page);

    await expect(alert(page, "Entrada não registrada.")).toBeVisible();
    await expect(page.getByText("Quantidade acima do limite de 9.999 por item.", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Quantidade da linha 03")).toHaveValue("10000"); // linha 03 voltou para edição, com o digitado
    await expect(page.getByLabel("Quantidade da linha 03")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("1 item contém pendência de preenchimento (Linha 03)")).toBeVisible();
    await expect(saved(page)).toBeHidden();
    await expect(page.getByLabel("Número da NF")).toHaveValue("555");
    await expect(page.getByText("Mostrando 5 de 5 registros vinculados")).toBeVisible();
    for (const line of ["01", "02", "04", "05"]) {
      await expect(page.getByRole("button", { name: `Editar linha ${line}`, exact: true })).toBeVisible();
    }

    // Corrige só a linha 03 e registra: se a tentativa anterior tivesse gravado algo, aqui viria "nota repetida".
    await page.getByLabel("Quantidade da linha 03").fill("10");
    await page.getByRole("button", { name: "Salvar linha 03", exact: true }).click();
    await register(page);
    await expect(saved(page)).toBeVisible();
  });

  test("registra a entrada, limpa o formulário e mostra o resumo", async ({ page }) => {
    await fillHeader(page, { supplier: "3", number: "142981", series: "001" });
    await addItem(page, "01", "1", "50", "34,50");
    await addItem(page, "02", "5", "1,250", "10");
    await register(page);

    await expect(saved(page)).toBeVisible();
    const banner = page.getByRole("status").filter({ hasText: "Entrada registrada com sucesso." });
    await expect(banner).toContainText("NF 001/142.981");
    await expect(banner).toContainText("Vortex");
    await expect(banner).toContainText("2 itens");
    await expect(banner).toContainText("R$ 1.737,50");
    await expect(banner).toContainText("o estoque não foi alterado"); // honestidade da simulação

    await expect(page.getByLabel(SUPPLIER_LABEL)).toHaveValue("");
    await expect(page.getByLabel("Número da NF")).toHaveValue("");
    await expect(page.getByText("Nenhum item adicionado.")).toBeVisible();
    await expect(total(page)).toHaveText("R$ 0,00");
  });

  test("Cancelar limpa o formulário", async ({ page }) => {
    await fillHeader(page);
    await addItem(page, "01", "1", "5", "10");
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(page.getByLabel("Número da NF")).toHaveValue("");
    await expect(page.getByText("Nenhum item adicionado.")).toBeVisible();
  });
  
  test("funciona só com o teclado (RNF01): preenche, adiciona item, registra", async ({ page }) => {
    const supplier = page.getByLabel(SUPPLIER_LABEL);

    // Aguarda o carregamento dos fornecedores.
    await expect(supplier).toBeEnabled();

    await supplier.focus();
    await page.keyboard.press("ArrowDown");
    await expect(supplier).not.toHaveValue("");

    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Número da NF")).toBeFocused();
    await page.keyboard.type("777888");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Série")).toBeFocused();
    await page.keyboard.type("002");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Data de emissão")).toBeFocused();
    await page.keyboard.type(YESTERDAY.replaceAll("/", ""));
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Data de entrada")).toBeFocused();
    await page.keyboard.type(TODAY.replaceAll("/", ""));

    await page.keyboard.press("Shift+Tab"); // volta um campo
    await expect(page.getByLabel("Data de emissão")).toBeFocused();
    await page.keyboard.press("Tab");

    await page.keyboard.press("Tab");
    const add = page.getByRole("button", { name: "Adicionar item", exact: true });
    await expect(add).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.getByLabel("Material da linha 01")).toBeFocused(); // foco vai para a linha nova
    await page.keyboard.press("ArrowDown");
    await expect(page.getByLabel("Material da linha 01")).not.toHaveValue("");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Quantidade da linha 01")).toBeFocused();
    await page.keyboard.type("2");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Valor unitário da linha 01")).toBeFocused();
    await page.keyboard.type("10,00");
    await page.keyboard.press("Enter"); // confirma a linha sem enviar a nota
    await expect(page.getByRole("button", { name: "Editar linha 01", exact: true })).toBeFocused();
    await expect(saved(page)).toBeHidden();

    await page.getByRole("button", { name: "Registrar entrada", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(saved(page)).toBeVisible();
  });

  test("teclado: Esc cancela a linha nova e Enter em Remover tira a linha", async ({ page }) => {
    const add = page.getByRole("button", { name: "Adicionar item", exact: true });

    // Aguarda os materiais carregarem e o botão ficar habilitado.
    await expect(add).toBeEnabled();

    await add.focus();
    await page.keyboard.press("Enter");

    await expect(page.getByLabel("Material da linha 01")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByLabel("Material da linha 01")).toHaveCount(0);
    await expect(add).toBeFocused();

    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Tab");
    await page.keyboard.type("5");
    await page.keyboard.press("Tab");
    await page.keyboard.type("3");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Editar linha 01", exact: true })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Remover linha 01", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Nenhum item adicionado.")).toBeVisible();
    await expect(add).toBeFocused();
  });
});

test.describe("Administrador", () => {
  test.use({ storageState: ADMIN.session });

  test("acessa a tela de entrada de material", async ({ page }) => {
    await page.goto("/entradas");
    await expect(page.getByRole("heading", { name: "Entrada de material", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Registrar entrada", exact: true })).toBeEnabled();
    await expect(page.getByLabel(SUPPLIER_LABEL).locator("option")).toHaveCount(5);
  });
});
