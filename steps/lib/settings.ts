// Configuração do ambiente, lida das variáveis de ambiente (ver .env.example) e passada
// explicitamente para a stack: a stack em si não lê `process.env`, então é testável.

export interface Settings {
  /** SESv2 requires a compatible LocalStack license; disable explicitly when unavailable. */
  enableSes: boolean;
  /** Nome do ambiente; entra no nome de todos os recursos (`vivamente-local-...`). */
  stage: string;
  /** Remetente dos e-mails (identidade verificada no SES). */
  senderEmail: string;
  /** Origens do navegador que podem enviar arquivos direto ao S3 (CORS do bucket). */
  allowedOrigins: string[];
  /** Valores não secretos que Back e Oauth leem do SSM. */
  parameters: {
    numProxies: string;
    refreshCookieMaxAge: string;
    platformPublicUrl: string;
  };
}

export function loadSettings(env: NodeJS.ProcessEnv = process.env): Settings {
  const enableSes = env.STEPS_ENABLE_SES ?? "true";
  if (enableSes !== "true" && enableSes !== "false") {
    throw new Error("STEPS_ENABLE_SES deve ser true ou false.");
  }
  return {
    enableSes: enableSes === "true",
    stage: env.STEPS_STAGE ?? "local",
    senderEmail: env.SES_SENDER_EMAIL ?? "nao-responda@vivamente.example",
    allowedOrigins: (env.CORS_ORIGINS ?? "http://localhost:5173,http://localhost:3000")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    parameters: {
      numProxies: env.NUM_PROXIES ?? "0",
      refreshCookieMaxAge: env.REFRESH_COOKIE_MAX_AGE ?? "1209600",
      platformPublicUrl: env.PLATFORM_PUBLIC_URL ?? "http://localhost:5173",
    },
  };
}
