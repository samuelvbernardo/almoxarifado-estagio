import { existsSync } from "node:fs";
import path from "node:path";

import type { NextConfig } from "next";

// As variáveis ficam em envs/frontend/ (fora desta pasta), então o arquivo do ambiente é carregado aqui.
// Variáveis já definidas (ex.: build do Docker) têm prioridade.
const envFile = path.join(
  process.cwd(),
  "../envs/frontend",
  process.env.NODE_ENV === "production" ? ".env.production" : ".env.local",
);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const nextConfig: NextConfig = {
  // Gera .next/standalone, usado pela imagem Docker de produção.
  output: "standalone",
  // O Django usa barra no fim das URLs; sem isto o Next tiraria a barra das chamadas a /api/.../
  skipTrailingSlashRedirect: true,
  async rewrites() {
    // O navegador só fala com o Next; o Next repassa a API, o admin e os arquivos do admin para o Django
    // (mesmo endereço, sem CORS). A regra com barra existe porque :path* sozinho descarta a barra final.
    const backend = process.env.BACKEND_URL ?? "http://localhost:8001";
    return ["api", "admin", "static"].flatMap((prefix) => [
      { source: `/${prefix}/:path*/`, destination: `${backend}/${prefix}/:path*/` },
      { source: `/${prefix}/:path*`, destination: `${backend}/${prefix}/:path*` },
    ]);
  },
};

export default nextConfig;
