import path from "node:path";

// Usuários de teste criados pelo loaddata dev (backend/apps/users/fixtures/dev.json).
export const PASSWORD = "Senha-dev-123";

// Sessão guardada pelo login.setup.ts. Num teste: test.use({ storageState: STOREKEEPER.session }).
export const ADMIN = { email: "admin@dev.local", session: path.join(__dirname, ".auth/admin.json") };
export const STOREKEEPER = { email: "almoxarife@dev.local", session: path.join(__dirname, ".auth/almoxarife.json") };
