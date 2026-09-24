// Cabeçalhos de segurança da Loja (aplicados em next.config.ts).
//
// CSP estática, sem nonce: o Next injeta scripts inline de hidratação e um nonce por
// requisição exigiria renderização dinâmica em todas as páginas (perde o cache estático).
// O que a política garante mesmo assim: nada de recurso de outra origem além de imagens
// (fotos de perfil podem ser endereços https externos ou imagem embutida), nenhum
// <iframe> por terceiros, nenhum formulário enviado para fora, nenhum plugin.
// ponytail: migrar para CSP com nonce (proxy.ts) se a Loja passar a embutir conteúdo de terceiros.

export function securityHeaders(isDev: boolean): { key: string; value: string }[] {
  const csp = [
    "default-src 'self'",
    // 'unsafe-eval' só em dev: o React usa eval para reconstruir pilhas de erro.
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    // Sem `preload`: entrar na lista de preload do navegador é praticamente irreversível.
    { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  ];
}
