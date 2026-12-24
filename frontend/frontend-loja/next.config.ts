import path from "node:path";
import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // O Next 16 gera/sobrescreve um CLAUDE.md automaticamente; no Windows (FS
  // case-insensitive) isso colide com o CLAUDE.MD real do projeto. Desativado.
  agentRules: false,
  // Não anuncia o framework em toda resposta.
  poweredByHeader: false,
  turbopack: {
    // @vivamente/design é um `file:../design` fora desta pasta — Turbopack só
    // resolve módulos dentro do root, então precisa subir até o pai comum.
    root: path.join(__dirname, ".."),
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NODE_ENV !== "production") }];
  },
};

export default nextConfig;
