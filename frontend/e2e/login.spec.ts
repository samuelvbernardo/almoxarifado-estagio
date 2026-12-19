import { expect, test } from "@playwright/test";

import { PASSWORD, STOREKEEPER } from "./users";

// Sem test.use({ storageState }): estes testes começam deslogados.

test("entra, mostra quem está logado e sai", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(STOREKEEPER.email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page).toHaveURL("/");

  const header = page.locator("header");

  await expect(
    header.getByText("Almoxarife de Teste")
  ).toBeVisible();

  await expect(
    header.getByText("Almoxarife", { exact: true })
  ).toBeVisible();

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL("/login");
});


test("senha errada mostra o aviso e não entra", async ({ page }) => {
  await page.goto("/login");
  // E-mail novo a cada execução: 5 senhas erradas seguidas bloqueiam o e-mail por 15 minutos (RNF10).
  await page.getByLabel("E-mail").fill(`errado-${Date.now()}@dev.local`);
  await page.getByLabel("Senha", { exact: true }).fill("senha-errada");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
  await expect(page).toHaveURL("/login");
});

test("sem login, a área do sistema leva ao login", async ({ page }) => {
  await page.goto("/categorias");
  await expect(page).toHaveURL("/login");
});
