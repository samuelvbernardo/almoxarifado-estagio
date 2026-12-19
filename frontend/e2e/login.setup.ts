import { expect, test as setup } from "@playwright/test";

import { ADMIN, PASSWORD, STOREKEEPER } from "./users";

for (const user of [ADMIN, STOREKEEPER]) {
  setup(`entra como ${user.email}`, async ({ page }) => {
    await page.goto("/login");

    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();

    // Aguarda o redirecionamento para a página inicial.
    await expect(page).toHaveURL("/");

    // Confirma que o usuário está autenticado.
    await expect(
      page.getByRole("button", { name: "Sair" })
    ).toBeVisible();

    // Salva a sessão para os demais testes.
    await page.context().storageState({ path: user.session });
  });
}