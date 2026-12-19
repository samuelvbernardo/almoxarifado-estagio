import { expect, test, type Page } from "@playwright/test";

import { PASSWORD, STOREKEEPER } from "./users";

test.use({ storageState: STOREKEEPER.session });

// Estes testes só provocam erros: nenhum chega a trocar a senha de verdade. Trocar a senha encerraria as outras
// sessões do usuário de teste (RF01) e derrubaria os demais testes, que reaproveitam a sessão guardada no login.

const currentPassword = (page: Page) => page.getByLabel("Senha atual", { exact: true });
const newPassword = (page: Page) => page.getByLabel("Nova senha", { exact: true });
const confirmPassword = (page: Page) => page.getByLabel("Confirmar nova senha", { exact: true });
const save = (page: Page) => page.getByRole("button", { name: "Salvar", exact: true });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("abre pelo menu e mostra as regras da senha", async ({ page }) => {
  await page.getByRole("navigation", { name: "Conta" }).getByRole("link", { name: "Trocar senha" }).click();

  await expect(page).toHaveURL("/trocar-senha");
  await expect(page.getByRole("heading", { name: "Trocar senha", exact: true })).toBeVisible();
  await expect(page.getByText("Mínimo de 8 caracteres")).toBeVisible();
  await expect(page.getByText("Esqueceu a senha? Procure o administrador.")).toBeVisible();
});

test("campos vazios mostram o que falta", async ({ page }) => {
  await page.goto("/trocar-senha");
  await save(page).click();

  await expect(page.getByText("Informe a senha atual.")).toBeVisible();
  await expect(page.getByText("Informe a nova senha.")).toBeVisible();
  await expect(page.getByText("Repita a nova senha.")).toBeVisible();
});

test("confirmação diferente da nova senha é recusada", async ({ page }) => {
  await page.goto("/trocar-senha");
  await currentPassword(page).fill(PASSWORD);
  await newPassword(page).fill("Nova-Senha-123!");
  await confirmPassword(page).fill("Outra-Senha-123!");
  await save(page).click();

  await expect(page.getByText("A confirmação precisa ser igual à nova senha.")).toBeVisible();
});

test("senha atual errada é recusada com a mensagem no campo", async ({ page }) => {
  await page.goto("/trocar-senha");
  await currentPassword(page).fill("senha-atual-errada");
  await newPassword(page).fill("Nova-Senha-123!");
  await confirmPassword(page).fill("Nova-Senha-123!");
  await save(page).click();

  await expect(page.getByText("Senha atual incorreta.")).toBeVisible();
  await expect(page).toHaveURL("/trocar-senha");
});

test("senha nova fraca diz o que falta (RNF14)", async ({ page }) => {
  await page.goto("/trocar-senha");
  await currentPassword(page).fill(PASSWORD);
  await newPassword(page).fill("senha1234");
  await confirmPassword(page).fill("senha1234");
  await save(page).click();

  await expect(page.getByText(/A senha precisa conter:.*letra maiúscula/)).toBeVisible();
});

test("o botão de olho mostra e oculta a senha digitada", async ({ page }) => {
  await page.goto("/trocar-senha");
  await newPassword(page).fill("Nova-Senha-123!");
  await expect(newPassword(page)).toHaveAttribute("type", "password");

  await page.getByRole("button", { name: "Mostrar nova senha", exact: true }).click();
  await expect(newPassword(page)).toHaveAttribute("type", "text");

  await page.getByRole("button", { name: "Ocultar nova senha", exact: true }).click();
  await expect(newPassword(page)).toHaveAttribute("type", "password");
});
