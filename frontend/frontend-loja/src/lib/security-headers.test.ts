import { describe, expect, it } from "vitest";
import { securityHeaders } from "./security-headers";

const byKey = (isDev: boolean) => Object.fromEntries(securityHeaders(isDev).map((h) => [h.key, h.value]));

describe("securityHeaders", () => {
  it("em produção: CSP fechada, sem eval, e os demais cabeçalhos presentes", () => {
    const headers = byKey(false);
    const csp = headers["Content-Security-Policy"]!;
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toContain("camera=()");
    expect(headers["Strict-Transport-Security"]).toContain("max-age=31536000");
    expect(headers["Strict-Transport-Security"]).not.toContain("preload");
  });

  it("a foto de perfil continua carregando: imagens https externas e embutidas (data:) são permitidas", () => {
    const img = byKey(false)["Content-Security-Policy"]!.split("; ").find((d) => d.startsWith("img-src"))!;
    expect(img).toContain("data:");
    expect(img).toContain("https:");
    expect(img).not.toContain("http:");
  });

  it("em desenvolvimento: libera eval (React) e não força https", () => {
    const csp = byKey(true)["Content-Security-Policy"]!;
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("nenhuma origem de terceiros para script, estilo, fonte ou conexão", () => {
    const csp = byKey(false)["Content-Security-Policy"]!;
    for (const directive of ["script-src", "style-src", "font-src", "connect-src"]) {
      const value = csp.split("; ").find((d) => d.startsWith(directive))!;
      expect(value, directive).not.toMatch(/https?:\/\//);
      expect(value, directive).not.toContain("*");
    }
  });
});
