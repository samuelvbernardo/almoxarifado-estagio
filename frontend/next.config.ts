import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O Django usa barra no fim das URLs; sem isto o Next tiraria a barra das chamadas a /api/.../
  skipTrailingSlashRedirect: true,
  async rewrites() {
    // O navegador só fala com o Next; o Next repassa /api para o Django (mesmo endereço, sem CORS).
    // A primeira regra existe porque :path* sozinho descarta a barra final.
    const backend = process.env.BACKEND_URL ?? "http://localhost:8001";
    return [
      { source: "/api/:path*/", destination: `${backend}/api/:path*/` },
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
    ];
  },
};

export default nextConfig;
