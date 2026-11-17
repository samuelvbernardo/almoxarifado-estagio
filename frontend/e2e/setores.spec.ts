import { expect, test, type Page } from "@playwright/test";

import { ADMIN, STOREKEEPER } from "./users";

const uniqueName = () => `Setor E2E ${Date.now()}-${Math.floor(Math.random() * 1000)}`;

async function register(page: Page, name: string) {
  await page.getByRole("button", { name: "Cadastrar setor", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: true }).fill(name);
  await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(page.getByText("Setor cadastrado.", { exact: true })).toBeVisible();
}

test.describe("Almoxarife", () => {
  test.use({ storageState: STOREKEEPER.session });

  test.beforeEach(async ({ page }) => {
    await page.goto("/setores");
  });

  test("cadastra e edita setor", async ({ page }) => {
    const name = uniqueName();
    await register(page, name);

    await page.getByLabel("Buscar por nome").fill(name);
    const row = page.getByRole("row").filter({ hasText: name });
    await expect(row).toContainText("Ativo");

    await row.getByRole("button", { name: `Editar ${name}`, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome", { exact: true }).fill(`${name} alterado`);
    await dialog.getByRole("button", { name: "Salvar", exact: true }).click();

    await expect(page.getByText("Setor alterado.", { exact: true })).toBeVisible();
    await page.getByLabel("Buscar por nome").fill(`${name} alterado`);
    await expect(page.getByRole("row").filter({ hasText: `${name} alterado` })).toBeVisible();
  });

  test("inativar tira da lista e reativar traz de volta (RN05)", async ({ page }) => {
    const name = uniqueName();
    await register(page, name);
    await page.getByLabel("Buscar por nome").fill(name);
    const row = page.getByRole("row").filter({ hasText: name });

    await row.getByRole("button", { name: `Inativar ${name}`, exact: true }).click();
    await expect(row).toBeHidden();

    await page.getByLabel("Situação").selectOption("false");
    await expect(row).toContainText("Inativo");
    await row.getByRole("button", { name: `Reativar ${name}`, exact: true }).click();
    await expect(row).toBeHidden();

    await page.getByLabel("Situação").selectOption("true");
    await expect(row).toContainText("Ativo");
  });

  test("nome repetido é recusado com maiúsculas diferentes, inclusive inativo", async ({ page }) => {
    const name = uniqueName();
    await register(page, name);
    await page.getByLabel("Buscar por nome").fill(name);

    await page.getByRole("button", { name: "Cadastrar setor", exact: true }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome", { exact: true }).fill(name.toUpperCase());
    await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
    await expect(dialog.getByText("Setor com este Nome já existe.", { exact: true })).toBeVisible();

    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    const row = page.getByRole("row").filter({ hasText: name });
    await row.getByRole("button", { name: `Inativar ${name}`, exact: true }).click();
    await page.getByLabel("Situação").selectOption("false");
    await expect(row).toContainText("Inativo");

    await page.getByRole("button", { name: "Cadastrar setor", exact: true }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome", { exact: true }).fill(name);
    await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
    await expect(dialog.getByText("Setor com este Nome já existe.", { exact: true })).toBeVisible();
  });

  test("cadastra usando o teclado (RNF01)", async ({ page }) => {
    const name = uniqueName();
    const createButton = page.getByRole("button", { name: "Cadastrar setor", exact: true });
    await createButton.focus();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("dialog");
    const nameField = dialog.getByLabel("Nome", { exact: true });
    await nameField.focus();
    await page.keyboard.type(name);
    await page.keyboard.press("Enter");

    await expect(page.getByText("Setor cadastrado.", { exact: true })).toBeVisible();
  });
});

test.describe("Administrador", () => {
  test.use({ storageState: ADMIN.session });

  test("acessa a tela de setores", async ({ page }) => {
    await page.goto("/setores");
    await expect(page.getByRole("heading", { name: "Setores", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cadastrar setor", exact: true })).toBeVisible();
  });
});
