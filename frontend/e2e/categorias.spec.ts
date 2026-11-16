import { expect, test, type Page } from "@playwright/test";

import { STOREKEEPER } from "./users";

test.use({ storageState: STOREKEEPER.session });

const uniqueName = () => `Categoria E2E ${Date.now()}-${Math.floor(Math.random() * 1000)}`;

async function register(page: Page, name: string) {
  await page.getByRole("button", { name: "Cadastrar categoria", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: true }).fill(name);
  await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(page.getByText("Categoria cadastrada.", { exact: true })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/categorias");
});

test("cadastra e edita", async ({ page }) => {
  const name = uniqueName();
  await register(page, name);

  await page.getByLabel("Buscar por nome").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toContainText("Ativo");

  await row.getByRole("button", { name: `Editar ${name}`, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: true }).fill(`${name} alterada`);
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click();

  await expect(page.getByText("Categoria alterada.", { exact: true })).toBeVisible();
  await page.getByLabel("Buscar por nome").fill(`${name} alterada`);
  await expect(page.getByRole("row").filter({ hasText: `${name} alterada` })).toBeVisible();
});

test("inativar tira da lista e reativar traz de volta (RN05)", async ({ page }) => {
  const name = uniqueName();
  await register(page, name);
  await page.getByLabel("Buscar por nome").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });

  await row.getByRole("button", { name: `Inativar ${name}`, exact: true }).click();
  await expect(row).toBeHidden();

  await page.getByLabel("Situação").selectOption("Inativas");
  await expect(row).toContainText("Inativo");
  await row.getByRole("button", { name: `Reativar ${name}`, exact: true }).click();
  await expect(row).toBeHidden();

  await page.getByLabel("Situação").selectOption("Ativas");
  await expect(row).toContainText("Ativo");
});


test("nome vazio ou repetido mostra o erro no campo", async ({ page }) => {
  await page.getByRole("button", { name: "Cadastrar categoria", exact: true }).click();

  let dialog = page.getByRole("dialog");

  // Valida o campo obrigatório.
  await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();

  await expect(
    dialog.getByText("Informe o nome.", { exact: true })
  ).toBeVisible();

  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();

  // Cadastra a primeira categoria.
  const name = uniqueName();
  await register(page, name);

  // Tenta cadastrar outra categoria com o mesmo nome.
  await page.getByRole("button", { name: "Cadastrar categoria", exact: true }).click();

  dialog = page.getByRole("dialog");

  await dialog.getByLabel("Nome", { exact: true }).fill(name);
  await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();

  // Verifica se a API rejeitou a duplicidade.
  await expect(
    dialog.getByText(/já existe/i)
  ).toBeVisible();
});


test("cadastra usando o teclado (RNF01)", async ({ page }) => {
  const name = uniqueName();
  const createButton = page.getByRole("button", { name: "Cadastrar categoria", exact: true });
  await createButton.focus();
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog");
  const nameField = dialog.getByLabel("Nome", { exact: true });
  await nameField.focus();
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");

  await expect(page.getByText("Categoria cadastrada.", { exact: true })).toBeVisible();
});
