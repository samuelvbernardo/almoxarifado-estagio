import { expect, test, type Page } from "@playwright/test";

import { STOREKEEPER } from "./users";

test.use({ storageState: STOREKEEPER.session });

// A tela ainda usa dados simulados (a API de ajuste não foi entregue): os materiais abaixo vêm de
// services/adjustments.mock.ts e os saldos voltam ao normal a cada vez que a página é aberta.
const DISCO = "Disco de Corte Inox"; // MAT-00123, UNID, saldo 45, custo 8,50
const OLEO = "Óleo Hidráulico"; // MAT-00124, LTS, saldo 12, custo 135,00
const PARAFUSO = "Parafuso Sextavado"; // MAT-00125, UNID, saldo 850, custo 1,00
const LUVA = "Luva Nitrílica"; // MAT-00128, CX, saldo 0, sem custo (RN09)

const searchBox = (page: Page) => page.getByRole("searchbox", { name: "Buscar material por código ou descrição" });
// A seção da justificativa também tem esse nome (aria-labelledby): por isso o papel é indicado.
const reasonField = (page: Page) => page.getByRole("combobox", { name: /^Motivo/ });
const justificationField = (page: Page) => page.getByRole("textbox", { name: /^Justificativa/ });
const quantityOf = (page: Page, material: string) => page.getByLabel(new RegExp(`^Quantidade de ${material}`));
const priceOf = (page: Page, material: string) => page.getByLabel(new RegExp(`^Valor unitário de ${material}`));

async function openPage(page: Page) {
  await page.goto("/ajustes");
  await expect(page.getByRole("heading", { name: "Ajuste de estoque" })).toBeVisible();
  // A busca fica desligada enquanto os materiais carregam; o Tab só chega nela depois disso.
  await expect(searchBox(page)).toBeEnabled();
}

/** Busca pelo texto e adiciona o primeiro resultado com Enter. */
async function addMaterial(page: Page, term: string) {
  await searchBox(page).fill(term);
  await expect(page.getByRole("list", { name: "Materiais encontrados" })).toBeVisible();
  await searchBox(page).press("Enter");
  await expect(quantityOf(page, term)).toBeVisible();
}

async function fillHeader(page: Page, reason = "Diferença de contagem") {
  await reasonField(page).selectOption({ label: reason });
  await justificationField(page).fill("Contagem física do inventário de dezembro");
}

const register = (page: Page) => page.getByRole("button", { name: "Registrar ajuste", exact: true }).click();

test("campos vazios mostram o que fazer em cada um", async ({ page }) => {
  await openPage(page);
  await register(page);

  await expect(page.getByText("Selecione o motivo do ajuste.", { exact: true })).toBeVisible();
  await expect(page.getByText(/Adicione pelo menos um item ao ajuste/)).toBeVisible();
  await expect(page.getByText("A justificativa precisa ter pelo menos 10 caracteres.", { exact: true })).toBeVisible();
});

test("registra sobra e perdas, com o resumo financeiro e o saldo novo", async ({ page }) => {
  await openPage(page);
  await fillHeader(page);

  await addMaterial(page, DISCO);
  await quantityOf(page, DISCO).fill("+5");
  // RN09: o valor unitário da sobra já vem com o custo atual do material.
  await expect(priceOf(page, DISCO)).toHaveValue("8,50");
  await expect(page.getByText("Sobra (ajuste positivo)")).toBeVisible();

  await addMaterial(page, OLEO);
  await quantityOf(page, OLEO).fill("-1");
  await expect(page.getByText("Perda (ajuste negativo)")).toBeVisible();

  await addMaterial(page, PARAFUSO);
  await quantityOf(page, PARAFUSO).fill("-50");

  const summary = page.getByRole("region", { name: "Resumo do ajuste" });
  await expect(summary).toContainText(/\+\s*R\$\s*42,50/);
  await expect(summary).toContainText(/-\s*R\$\s*185,00/);
  await expect(summary).toContainText(/-\s*R\$\s*142,50/);

  await register(page);
  await expect(page.getByText("Ajuste registrado.", { exact: true })).toBeVisible();
  await expect(page.getByText(/03 itens tiveram o saldo atualizado/)).toBeVisible();

  // O saldo anterior do disco passou de 45 para 50.
  await addMaterial(page, DISCO);
  await expect(page.getByRole("row").filter({ hasText: "MAT-00123" })).toContainText("50 UNID");
});

test("ajuste negativo não pode deixar o saldo negativo (RN02)", async ({ page }) => {
  await openPage(page);
  await fillHeader(page, "Perda");
  await addMaterial(page, OLEO);
  await quantityOf(page, OLEO).fill("-50");
  await register(page);

  await expect(page.getByText(/Saldo insuficiente: o saldo atual é 12 LTS/)).toBeVisible();
  await expect(quantityOf(page, OLEO)).toBeFocused();
  await expect(page.getByText("Ajuste registrado.", { exact: true })).toHaveCount(0);
});

test("a unidade define as casas decimais da quantidade (RN13)", async ({ page }) => {
  await openPage(page);
  await fillHeader(page);

  await addMaterial(page, PARAFUSO);
  await quantityOf(page, PARAFUSO).fill("-2,5");
  await register(page);
  await expect(page.getByText(/aceita só números inteiros/)).toBeVisible();

  // Em litros (LTS) a mesma quantidade é aceita.
  await page.getByRole("button", { name: new RegExp(`^Remover ${PARAFUSO}`) }).click();
  await addMaterial(page, OLEO);
  await quantityOf(page, OLEO).fill("-2,5");
  await register(page);
  await expect(page.getByText("Ajuste registrado.", { exact: true })).toBeVisible();
});

test("sobra de material sem custo exige o valor unitário (RN09)", async ({ page }) => {
  await openPage(page);
  await fillHeader(page, "Doação");
  await addMaterial(page, LUVA);
  await quantityOf(page, LUVA).fill("+10");
  await expect(priceOf(page, LUVA)).toHaveValue("");

  await register(page);
  await expect(page.getByText(/Informe o valor unitário: este material ainda não tem custo/)).toBeVisible();
  await expect(priceOf(page, LUVA)).toBeFocused();

  await priceOf(page, LUVA).fill("3,50");
  await register(page);
  await expect(page.getByText("Ajuste registrado.", { exact: true })).toBeVisible();
});

test("justificativa curta é recusada (RN08)", async ({ page }) => {
  await openPage(page);
  await reasonField(page).selectOption({ label: "Avaria" });
  await justificationField(page).fill("curta");
  await addMaterial(page, DISCO);
  await quantityOf(page, DISCO).fill("-1");
  await register(page);

  await expect(page.getByText("A justificativa precisa ter pelo menos 10 caracteres.", { exact: true })).toBeVisible();
  await expect(justificationField(page)).toBeFocused();
});

test("remover e cancelar operação limpam a tela", async ({ page }) => {
  await openPage(page);
  await fillHeader(page);
  await addMaterial(page, DISCO);
  await quantityOf(page, DISCO).fill("-1");

  await page.getByRole("button", { name: new RegExp(`^Remover ${DISCO}`) }).click();
  await expect(page.getByText(/Nenhum material no ajuste/)).toBeVisible();
  await expect(searchBox(page)).toBeFocused();

  await addMaterial(page, OLEO);
  await page.getByRole("button", { name: "Cancelar operação", exact: true }).click();
  await expect(page.getByText(/Nenhum material no ajuste/)).toBeVisible();
  await expect(justificationField(page)).toHaveValue("");
  await expect(reasonField(page)).toHaveValue("");
});

test("funciona só com o teclado (RNF01)", async ({ page }) => {
  await openPage(page);
  await reasonField(page).focus();

  // Ordem de foco: motivo → busca de material.
  await page.keyboard.press("Tab");
  await expect(searchBox(page)).toBeFocused();

  // Enter na busca adiciona o material e NÃO envia o formulário.
  await page.keyboard.type("disco");
  await page.keyboard.press("Enter");
  await expect(quantityOf(page, DISCO)).toBeFocused();
  await expect(page.getByText("Selecione o motivo do ajuste.", { exact: true })).toHaveCount(0);

  // Quantidade → valor unitário → remover → justificativa → registrar.
  await page.keyboard.type("+5");
  await page.keyboard.press("Tab");
  await expect(priceOf(page, DISCO)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: new RegExp(`^Remover ${DISCO}`) })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(justificationField(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Registrar ajuste", exact: true })).toBeFocused();

  // Enter no campo de quantidade envia o formulário e mostra os erros que faltam.
  await quantityOf(page, DISCO).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Selecione o motivo do ajuste.", { exact: true })).toBeVisible();
  await expect(reasonField(page)).toBeFocused();
});
