import { expect, test, type Page, type Request } from "@playwright/test";

import { ADMIN, STOREKEEPER } from "./users";

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
const uniqueName = () => `Fornecedor E2E ${unique()}`;

/** CNPJ válido e novo a cada chamada (mesmo cálculo do backend). Os testes rodam juntos no mesmo banco. */
function newCnpj() {
  const digit = (base: number[]) => {
    const weights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2].slice(-base.length);
    const rest = base.reduce((sum, value, index) => sum + value * weights[index], 0) % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  const base = [1 + Math.floor(Math.random() * 9), ...Array.from({ length: 11 }, () => Math.floor(Math.random() * 10))];
  const first = digit(base);
  const second = digit([...base, first]);
  return [...base, first, second].join("");
}

const mask = (cnpj: string) => `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12)}`;

type Supplier = { razao: string; cnpj: string; phone?: string; email?: string };

async function fillForm(page: Page, { razao, cnpj, phone = "(83) 3421-9998", email = "contato@e2e.com.br" }: Supplier) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Razão social", { exact: true }).fill(razao);
  await dialog.getByLabel("CNPJ", { exact: true }).fill(cnpj);
  await dialog.getByLabel("Telefone", { exact: true }).fill(phone);
  await dialog.getByLabel("E-mail", { exact: true }).fill(email);
  return dialog;
}

async function openForm(page: Page) {
  await page.getByRole("button", { name: "Cadastrar fornecedor", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

async function register(page: Page, supplier: Supplier) {
  await openForm(page);
  const dialog = await fillForm(page, supplier);
  await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(page.getByText("Fornecedor cadastrado.", { exact: true })).toBeVisible();
}

const search = (page: Page, text: string) => page.getByLabel("Buscar por razão social ou CNPJ").fill(text);
const rowOf = (page: Page, razao: string) => page.getByRole("row").filter({ hasText: razao });

/** Guarda os POST/PATCH feitos em /api/v1/Suppliers/, para provar que dado inválido nem sai do navegador. */
function trackWrites(page: Page) {
  const writes: Request[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/v1/Suppliers/") && ["POST", "PATCH", "PUT"].includes(request.method())) writes.push(request);
  });
  return writes;
}

test.describe("Almoxarife", () => {
  test.use({ storageState: STOREKEEPER.session });

  test.beforeEach(async ({ page }) => {
    await page.goto("/fornecedores");
  });

  test("abre a tela pelo menu e mostra a listagem", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Fornecedores", exact: true }).click();
    await expect(page).toHaveURL(/\/fornecedores$/);
    await expect(page.getByRole("heading", { name: "Fornecedores", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cadastrar fornecedor", exact: true })).toBeVisible();
    await expect(page.getByLabel("Situação")).toHaveValue("ativos");
    for (const column of [/cnpj e contato/i, /razão social/i, /situação/i, /ações/i]) {
      await expect(page.getByRole("columnheader", { name: column })).toBeVisible();
    }
  });

  test("lista o fornecedor com CNPJ mascarado, contato e situação em texto", async ({ page }) => {
    const razao = uniqueName();
    const cnpj = newCnpj();
    await register(page, { razao, cnpj, phone: "(83) 98877-1234", email: "vendas@e2e.com.br" });

    await search(page, razao);
    const row = rowOf(page, razao);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(mask(cnpj));
    await expect(row).toContainText("(83) 98877-1234");
    await expect(row).toContainText("vendas@e2e.com.br");
    await expect(row).toContainText("Ativo");
    await expect(row.getByRole("button", { name: `Editar ${razao}`, exact: true })).toBeVisible();
    await expect(row.getByRole("button", { name: `Inativar ${razao}`, exact: true })).toBeVisible();
    await expect(page.getByText(/Mostrando 1 - 1 de 1 fornecedores cadastrados/)).toBeVisible();

    // A busca também acha pelo CNPJ, com ou sem máscara.
    await search(page, mask(cnpj));
    await expect(rowOf(page, razao)).toHaveCount(1);
    await search(page, "zzz-nao-existe-zzz");
    await expect(page.getByText("Nenhum fornecedor encontrado.")).toBeVisible();
  });

  test("abre o formulário de cadastro com os quatro campos", async ({ page }) => {
    await openForm(page);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Cadastrar fornecedor" })).toBeVisible();
    for (const field of ["Razão social", "CNPJ", "Telefone", "E-mail"]) {
      await expect(dialog.getByLabel(field, { exact: true })).toBeVisible();
    }
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(dialog).toBeHidden();
  });

  test("campos obrigatórios: mostra as mensagens e não envia nada à API", async ({ page }) => {
    const writes = trackWrites(page);
    await openForm(page);
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();

    await expect(dialog.getByText("Informe a razão social.", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Informe o CNPJ.", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Informe o telefone.", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Informe o e-mail.", { exact: true })).toBeVisible();
    await expect(dialog.getByLabel("CNPJ", { exact: true })).toHaveAttribute("aria-invalid", "true");
    expect(writes).toHaveLength(0);
  });

  test("telefone e e-mail com formato inválido são recusados", async ({ page }) => {
    const writes = trackWrites(page);
    await openForm(page);
    const dialog = await fillForm(page, { razao: uniqueName(), cnpj: newCnpj(), phone: "123", email: "isto-nao-e-email" });
    await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();

    await expect(dialog.getByText("Informe o telefone com DDD: (00) 0000-0000 ou (00) 00000-0000.", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Informe um e-mail válido.", { exact: true })).toBeVisible();
    expect(writes).toHaveLength(0);
  });

  test("CNPJ com tamanho errado e CPF são recusados no campo", async ({ page }) => {
    const writes = trackWrites(page);
    await openForm(page);
    const dialog = await fillForm(page, { razao: uniqueName(), cnpj: "1234567" });
    await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
    await expect(dialog.getByText("O CNPJ deve ter 14 caracteres.", { exact: true })).toBeVisible();

    await dialog.getByLabel("CNPJ", { exact: true }).fill("529.982.247-25"); // CPF válido
    await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
    await expect(dialog.getByText("CPF não é aceito: o fornecedor deve ser pessoa jurídica (CNPJ).", { exact: true })).toBeVisible();
    await expect(dialog.getByLabel("CNPJ", { exact: true })).toHaveAccessibleDescription(/CPF não é aceito/);
    expect(writes).toHaveLength(0);
  });

  test("CNPJ com dígitos verificadores inválidos é recusado", async ({ page }) => {
    const writes = trackWrites(page);
    const valid = newCnpj();
    const wrong = valid.slice(0, 13) + ((Number(valid[13]) + 1) % 10);
    await openForm(page);
    const dialog = await fillForm(page, { razao: uniqueName(), cnpj: wrong });
    await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();

    await expect(dialog.getByText("CNPJ inválido: dígito verificador incorreto.", { exact: true })).toBeVisible();
    await expect(dialog.getByLabel("CNPJ", { exact: true })).toHaveAttribute("aria-invalid", "true");
    expect(writes).toHaveLength(0);
  });

  test("CNPJ repetido mostra a mensagem da API no campo, inclusive de fornecedor inativo (RN06)", async ({ page }) => {
    const razao = uniqueName();
    const cnpj = newCnpj();
    await register(page, { razao, cnpj });

    const duplicated = "Já existe um fornecedor com este CNPJ.";
    await openForm(page);
    let dialog = await fillForm(page, { razao: `${razao} outro`, cnpj: mask(cnpj) });
    await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
    await expect(dialog.getByText(duplicated, { exact: true })).toBeVisible();
    await expect(dialog.getByLabel("CNPJ", { exact: true })).toHaveAttribute("aria-invalid", "true");
    await expect(dialog.getByLabel("CNPJ", { exact: true })).toHaveAccessibleDescription(duplicated);
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();

    await search(page, razao);
    await rowOf(page, razao).getByRole("button", { name: `Inativar ${razao}`, exact: true }).click();
    await expect(rowOf(page, razao)).toBeHidden();
    await page.getByLabel("Situação").selectOption("inativos");
    await expect(rowOf(page, razao)).toContainText("Inativo");

    await openForm(page);
    dialog = await fillForm(page, { razao: `${razao} outro`, cnpj });
    await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
    await expect(dialog.getByText(duplicated, { exact: true })).toBeVisible();
  });

  test("edita: abre com os dados preenchidos e salva a alteração", async ({ page }) => {
    const razao = uniqueName();
    const cnpj = newCnpj();
    await register(page, { razao, cnpj, phone: "(83) 3224-5500", email: "editar@e2e.com.br" });

    await search(page, razao);
    await rowOf(page, razao).getByRole("button", { name: `Editar ${razao}`, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Editar fornecedor" })).toBeVisible();
    await expect(dialog.getByLabel("Razão social", { exact: true })).toHaveValue(razao);
    await expect(dialog.getByLabel("CNPJ", { exact: true })).toHaveValue(mask(cnpj));
    await expect(dialog.getByLabel("Telefone", { exact: true })).toHaveValue("(83) 3224-5500");
    await expect(dialog.getByLabel("E-mail", { exact: true })).toHaveValue("editar@e2e.com.br");
    await expect(dialog.getByText("Criado em:")).toBeVisible(); // auditoria que a API devolve, só leitura

    await dialog.getByLabel("Razão social", { exact: true }).fill(`${razao} alterado`);
    await dialog.getByLabel("E-mail", { exact: true }).fill("novo@e2e.com.br");
    await dialog.getByRole("button", { name: "Salvar", exact: true }).click();

    await expect(page.getByText("Fornecedor alterado.", { exact: true })).toBeVisible();
    await search(page, `${razao} alterado`);
    const row = rowOf(page, `${razao} alterado`);
    await expect(row).toContainText("novo@e2e.com.br");
    await expect(row).toContainText(mask(cnpj));
  });

  test("editar sem mexer no CNPJ não dá erro de CNPJ repetido", async ({ page }) => {
    const razao = uniqueName();
    await register(page, { razao, cnpj: newCnpj() });
    await search(page, razao);
    await rowOf(page, razao).getByRole("button", { name: `Editar ${razao}`, exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(page.getByText("Fornecedor alterado.", { exact: true })).toBeVisible();
  });

  test("inativar tira da lista de ativos; aparece em inativos; reativar traz de volta (RN05)", async ({ page }) => {
    const razao = uniqueName();
    await register(page, { razao, cnpj: newCnpj() });
    await search(page, razao);
    const row = rowOf(page, razao);

    await row.getByRole("button", { name: `Inativar ${razao}`, exact: true }).click();
    await expect(page.getByText("Fornecedor inativado.", { exact: true })).toBeVisible();
    await expect(row).toBeHidden();

    await page.getByLabel("Situação").selectOption("inativos");
    await expect(row).toContainText("Inativo");
    await expect(row.getByRole("button", { name: `Editar ${razao}`, exact: true })).toBeVisible();
    await row.getByRole("button", { name: `Reativar ${razao}`, exact: true }).click();
    await expect(page.getByText("Fornecedor reativado.", { exact: true })).toBeVisible();
    await expect(row).toBeHidden();

    await page.getByLabel("Situação").selectOption("ativos");
    await expect(row).toContainText("Ativo");
  });

  test("funciona só com o teclado (RNF01): cadastra, filtra, inativa e reativa", async ({ page }) => {
    const razao = uniqueName();
    const cnpj = newCnpj();

    await page.getByRole("button", { name: "Cadastrar fornecedor", exact: true }).focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    // Ao abrir, o foco começa no "Fechar janela"; Tab leva ao primeiro campo.
    const razaoField = dialog.getByLabel("Razão social", { exact: true });
    for (let attempt = 0; attempt < 3 && !(await razaoField.evaluate((el) => el === document.activeElement)); attempt++) {
      await page.keyboard.press("Tab");
    }
    await expect(razaoField).toBeFocused();
    await page.keyboard.type(razao);
    await page.keyboard.press("Tab");
    await expect(dialog.getByLabel("CNPJ", { exact: true })).toBeFocused();
    await page.keyboard.type(cnpj);
    await page.keyboard.press("Tab");
    await expect(dialog.getByLabel("Telefone", { exact: true })).toBeFocused();
    await page.keyboard.type("83988771234");
    await page.keyboard.press("Tab");
    await expect(dialog.getByLabel("E-mail", { exact: true })).toBeFocused();
    await page.keyboard.type("teclado@e2e.com.br");

    await page.keyboard.press("Shift+Tab");
    await expect(dialog.getByLabel("Telefone", { exact: true })).toBeFocused();
    await expect(dialog.getByLabel("Telefone", { exact: true })).toHaveValue("(83) 98877-1234");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: "Cadastrar", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Fornecedor cadastrado.", { exact: true })).toBeVisible();

    await page.getByLabel("Buscar por razão social ou CNPJ").focus();
    await page.keyboard.type(razao);
    const row = rowOf(page, razao);
    await expect(row).toContainText("Ativo");

    await row.getByRole("button", { name: `Inativar ${razao}`, exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(row).toBeHidden();

    await page.getByLabel("Situação").focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByLabel("Situação")).toHaveValue("inativos");
    await expect(row).toContainText("Inativo");

    await row.getByRole("button", { name: `Reativar ${razao}`, exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(row).toBeHidden();
  });
});

test.describe("Administrador", () => {
  test.use({ storageState: ADMIN.session });

  test("acessa a tela de fornecedores e cadastra", async ({ page }) => {
    await page.goto("/fornecedores");
    await expect(page.getByRole("heading", { name: "Fornecedores", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cadastrar fornecedor", exact: true })).toBeVisible();

    const razao = uniqueName();
    await register(page, { razao, cnpj: newCnpj() });
    await search(page, razao);
    await expect(rowOf(page, razao)).toContainText("Ativo");
  });
});
