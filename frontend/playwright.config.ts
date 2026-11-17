import { defineConfig } from "@playwright/test";

// Testes end-to-end: abrem o sistema no Chromium e usam as telas como uma pessoa usaria.
// O backend precisa estar no ar com os usuários de teste (loaddata dev). O front o Playwright sobe sozinho,
// ou reaproveita o npm run dev que já estiver rodando.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false, // os testes são independentes, mas o front não aguenta abrir muitas telas ao mesmo tempo
  workers: 1, // o front não aguenta abrir muitas telas ao mesmo tempo
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  expect: { timeout: 15_000 }, // o npm run dev compila cada tela na primeira visita, e isso demora
  use: {
    baseURL: "http://localhost:3000",
    viewport: { width: 1366, height: 768 }, // menor monitor do almoxarifado (RNF04)
    trace: "retain-on-failure",
  },
  projects: [
    // Entra uma vez com cada perfil e guarda a sessão; os testes começam já logados (veja e2e/users.ts).
    { name: "login", testMatch: /login\.setup\.ts/ },
    { name: "telas", dependencies: ["login"] },
  ],
  webServer: {
    command: process.env.CI ? "npm run start" : "npm run dev",
    url: "http://localhost:3000/login",
    reuseExistingServer: !process.env.CI,
  },
});
