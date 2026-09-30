import { expect, test, type Page } from "@playwright/test";

import { STOREKEEPER } from "./users";

// O exemplo a copiar para os outros cadastros. Cada teste começa logado como Almoxarife.
test.use({ storageState: STOREKEEPER.session });

// Nome novo a cada teste: os testes rodam no mesmo banco, e nome repetido é recusado.
const uniqueName = () => `Categoria E2E ${Date.now()}-${Math.floor(Math.random() * 1000)}`;

async function register(page: Page, name: string) {
  await page.getByLabel("Nome", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Cadastrar" }).click();
  await expect(page.getByText("Categoria cadastrada.")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/categorias");
});

test("cadastra e edita", async ({ page }) => {
  const name = uniqueName();
  await register(page, name);

  await page.getByLabel("Buscar por nome").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toContainText("Sim"); // situação em texto, não só cor (RNF02)

  await row.getByRole("button", { name: "Editar" }).click();
  await page.getByLabel("Nome", { exact: true }).fill(`${name} alterada`);
  await page.getByRole("button", { name: "Salvar" }).click();

  await expect(page.getByText("Categoria alterada.")).toBeVisible();
  await page.getByLabel("Buscar por nome").fill(`${name} alterada`);
  await expect(page.getByRole("row").filter({ hasText: `${name} alterada` })).toBeVisible();
});

test("inativar tira da lista e reativar traz de volta (RN05)", async ({ page }) => {
  const name = uniqueName();
  await register(page, name);
  await page.getByLabel("Buscar por nome").fill(name);
  const row = page.getByRole("row").filter({ hasText: name });

  await row.getByRole("button", { name: "Inativar" }).click();
  await expect(row).toBeHidden();

  await page.getByLabel("Situação").selectOption("Inativas");
  await expect(row).toContainText("Não");
  await row.getByRole("button", { name: "Reativar" }).click();
  await expect(row).toBeHidden();

  await page.getByLabel("Situação").selectOption("Ativas");
  await expect(row).toContainText("Sim");
});

test("nome vazio ou repetido mostra o erro no campo", async ({ page }) => {
  await page.getByRole("button", { name: "Cadastrar" }).click();
  await expect(page.getByText("Informe o nome.")).toBeVisible(); // conferido no front (Zod)

  const name = uniqueName();
  await register(page, name);
  await page.getByLabel("Nome", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Cadastrar" }).click();
  await expect(page.getByText("Categoria com este Nome já existe.")).toBeVisible(); // veio da API
});

test("cadastra só com o teclado (RNF01)", async ({ page }) => {
  const name = uniqueName();
  await page.getByLabel("Nome", { exact: true }).focus();
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");

  await expect(page.getByText("Categoria cadastrada.")).toBeVisible();
});
