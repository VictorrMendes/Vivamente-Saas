# @vivamente/design — Cadência

Sistema de design compartilhado da VivaMente Terapias: tokens, preset
Tailwind e especificação de componentes. Módulo compartilhado consumido tanto por
`frontend-loja` (Next.js) quanto por `frontend-plataforma` (Vue) — a
identidade visual vive em um lugar só.

## Arquivos do pacote

- [`tokens.css`](./tokens.css) — variáveis CSS para cores (marca, neutros, semânticas), tipografia, espaçamento, raio, sombra e tema claro/escuro (`:root` e `@media (prefers-color-scheme: dark)` / `[data-theme="dark"]`). Fonte única de verdade.
- [`tailwind-preset.js`](./tailwind-preset.js) — preset Tailwind que mapeia os tokens para classes utilitárias (`bg-primary-600`, `rounded-lg`, `font-display`, etc.) lendo as variáveis CSS de `tokens.css`.
- [`components.md`](./components.md) — especificação detalhada de componentes (variantes, tamanhos, estados, comportamento, acessibilidade e responsividade para formulários, feedback, navegação, dados, etc.).
- [`avatar.js`](./avatar.js) — desenho do terapeuta (pessoa na poltrona) e a poltrona da marca, em SVG: doze desenhos prontos, dos quais o terapeuta escolhe um. Usado pela Loja e pela Plataforma; a ordem da lista é contrato com o Back ([ADR 0004](../../docs/adr/0004-desenho-do-terapeuta-escolhido-por-ele.md)).
- [`preview.html`](./preview.html) — catálogo visual estático com amostras de todos os tokens e componentes para abertura direta no navegador (sem necessidade de build).
- [`package.json`](./package.json) — manifesto privado (`@vivamente/design`) exportando `tokens.css`, `tailwind-preset.js`, `components.md` e `avatar.js`.

Este pacote **não** inclui o Tailwind CSS em si (dependência de cada app consumidor)
nem implementações de componentes em código — cada app renderiza sua própria UI (React
no Next.js, SFC no Vue) seguindo `components.md`.

## Como consumir

Ambos os apps do monorepo declaram a dependência local via caminho relativo:

```jsonc
// frontend-loja/package.json e frontend-plataforma/package.json
{
  "dependencies": {
    "@vivamente/design": "file:../design"
  }
}
```

### 1. Importação de Tokens

Importar `tokens.css` no ponto de entrada global de estilos de cada app:

```css
@import "@vivamente/design/tokens.css";
```

- **Next.js (`frontend-loja`)**: em `app/globals.css`.
- **Vue (`frontend-plataforma`)**: no CSS global / `App.vue`.

### 2. Configuração do Tailwind

Os dois apps utilizam versões diferentes do Tailwind, consumindo o preset do seguinte modo:

- **Plataforma (Vue — Tailwind 3)**:
  Consome o preset via chave `presets` no `tailwind.config.js`:
  ```js
  // tailwind.config.js
  module.exports = {
    presets: [require("@vivamente/design/tailwind-preset")],
    content: ["./src/**/*.{vue,js,ts,jsx,tsx}"],
  };
  ```

- **Loja (Next.js — Tailwind 4)**:
  Consome o preset no CSS principal via diretiva de compatibilidade `@config`, aplicando overrides de fonte em `@theme inline`:
  ```css
  /* globals.css */
  @import "tailwindcss";
  @config "@vivamente/design/tailwind-preset";

  @theme inline {
    --font-display: var(--font-newsreader);
    --font-body: var(--font-public-sans);
  }
  ```

### 3. Fontes

Newsreader (serif/display) e Public Sans (sans/body) são carregadas via Google Fonts:
- No Next.js: via `next/font/google` na raiz do app.
- No Vue: via `<link>` no `index.html`.

As fontes não são embutidas diretamente neste pacote para evitar carregamento duplicado.

## Alterar um token

Edite `tokens.css` (ou `tailwind-preset.js` para utilitários adicionais) neste
pacote. Os apps consumidores refletem a mudança na próxima compilação/build, sem
necessidade de alterar o código dos componentes.
