import { expect, test, type Page } from "@playwright/test";

import { STOREKEEPER } from "./users";

test.use({ storageState: STOREKEEPER.session });

const stamp = () => `${Date.now()}-${Math.floor(Math.random() * 1000)}`;

// O material só pode ser cadastrado numa categoria ativa (RN05): cada teste cria a sua.
async function createCategory(page: Page, name: string) {
  await page.goto("/categorias");
  await page.getByRole("button", { name: "Cadastrar categoria", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: true }).fill(name);
  await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(page.getByText("Categoria cadastrada.", { exact: true })).toBeVisible();
}

async function fillMaterial(
  page: Page,
  data: { name: string; category: string; unit?: string; min?: string; place?: string },
) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Descrição", { exact: true }).fill(data.name);
  await dialog.getByLabel("Categoria", { exact: true }).selectOption({ label: data.category });
  await dialog.getByLabel("Unidade", { exact: true }).selectOption({ value: data.unit ?? "UNID" });
  await dialog.getByLabel("Estoque mínimo", { exact: true }).fill(data.min ?? "5");
  await dialog.getByLabel("Localização", { exact: true }).fill(data.place ?? "Prateleira E2E");
}

async function registerMaterial(page: Page, name: string, category: string) {
  await page.goto("/materiais");
  await page.getByRole("button", { name: "Cadastrar material", exact: true }).click();
  await fillMaterial(page, { name, category });
  await page.getByRole("dialog").getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(page.getByText("Material cadastrado.", { exact: true })).toBeVisible();
}

test("cadastra com código gerado pelo sistema e edita", async ({ page }) => {
  const id = stamp();
  const category = `Categoria E2E ${id}`;
  const name = `Material E2E ${id}`;
  await createCategory(page, category);
  await registerMaterial(page, name, category);

  await page.getByLabel("Buscar por descrição").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toContainText(/MAT-\d{5}/); // RN06: o código vem da API
  await expect(row).toContainText(category);
  await expect(row).toContainText("Ativo");

  await row.getByRole("button", { name: `Editar ${name}`, exact: true }).click();
  const dialog = page.getByRole("dialog");
  // RN01: saldo e custo médio aparecem, mas não são campos editáveis.
  await expect(dialog).toContainText("Saldo atual");
  await expect(dialog).toContainText("Custo médio");
  await expect(dialog.getByLabel("Saldo atual")).toHaveCount(0);

  await dialog.getByLabel("Descrição", { exact: true }).fill(`${name} alterado`);
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Material alterado.", { exact: true })).toBeVisible();

  await page.getByLabel("Buscar por descrição").fill(`${name} alterado`);
  await expect(page.getByRole("row").filter({ hasText: `${name} alterado` })).toBeVisible();
});

test("inativar tira da lista e reativar traz de volta (RN05)", async ({ page }) => {
  const id = stamp();
  const category = `Categoria E2E ${id}`;
  const name = `Material E2E ${id}`;
  await createCategory(page, category);
  await registerMaterial(page, name, category);

  await page.getByLabel("Buscar por descrição").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  // A mensagem "Nenhum material encontrado para …" repete o termo buscado, então "sumir da lista" é conferido
  // pelo botão da linha, e não pela linha inteira.
  const inactivate = page.getByRole("button", { name: `Inativar ${name}`, exact: true });
  const reactivate = page.getByRole("button", { name: `Reativar ${name}`, exact: true });

  await inactivate.click();
  await expect(page.getByText("Material inativado.", { exact: true })).toBeVisible();
  await expect(inactivate).toBeHidden();

  await page.getByLabel("Situação").selectOption("false");
  await expect(row).toContainText("Inativo"); // a situação aparece em texto (RNF02)
  await reactivate.click();
  await expect(page.getByText("Material reativado.", { exact: true })).toBeVisible();
  await expect(reactivate).toBeHidden();

  await page.getByLabel("Situação").selectOption("true");
  await expect(row).toContainText("Ativo");
  await expect(inactivate).toBeVisible();
});

test("campos vazios mostram os erros em cada campo", async ({ page }) => {
  await page.goto("/materiais");
  await page.getByRole("button", { name: "Cadastrar material", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Descrição", { exact: true })).toBeVisible();

  await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();

  await expect(dialog.getByText("Informe a descrição.", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Selecione a categoria.", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Selecione a unidade.", { exact: true })).toBeVisible();
  await expect(dialog.getByText(/Informe o estoque mínimo/)).toBeVisible();
  await expect(dialog.getByText("Informe a localização.", { exact: true })).toBeVisible();
});

test("unidade inteira recusa casa decimal e KG aceita (RN13)", async ({ page }) => {
  const id = stamp();
  const category = `Categoria E2E ${id}`;
  await createCategory(page, category);

  await page.goto("/materiais");
  await page.getByRole("button", { name: "Cadastrar material", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await fillMaterial(page, { name: `Material E2E ${id}`, category, unit: "UNID", min: "2,5" });
  await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(dialog.getByText(/aceita apenas números inteiros/)).toBeVisible();

  // Trocando para KG, o mesmo valor é aceito.
  await dialog.getByLabel("Unidade", { exact: true }).selectOption({ value: "KG" });
  await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(page.getByText("Material cadastrado.", { exact: true })).toBeVisible();
});

test("funciona só com o teclado (RNF01)", async ({ page }) => {
  await page.goto("/materiais");
  await page.getByRole("button", { name: "Cadastrar material", exact: true }).focus();
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Descrição", { exact: true })).toBeVisible();
  await dialog.getByLabel("Descrição", { exact: true }).focus();

  // Ordem de foco: descrição → categoria → unidade → estoque mínimo → localização.
  for (const id of ["categoria", "unidade", "estoque_minimo", "localizacao"]) {
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveAttribute("id", id);
  }

  // Enter no último campo envia o formulário vazio e mostra os erros.
  await page.keyboard.press("Enter");
  await expect(dialog.getByText("Informe a descrição.", { exact: true })).toBeVisible();

  // Escape fecha a janela.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
