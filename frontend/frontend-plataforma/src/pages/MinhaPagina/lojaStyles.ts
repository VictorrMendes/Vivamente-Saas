// Estilos do perfil público, lidos dos arquivos da própria Loja: mudou lá, muda na prévia.
// São injetados só no documento do iframe (LojaPreview.vue), sem vazar para a Plataforma.
import tokens from '@vivamente/design/tokens.css?raw';
import globals from '../../../../frontend-loja/src/app/globals.css?raw';
import letter from '../../../../frontend-loja/src/components/letter.module.css?raw';
import storefront from '../../../../frontend-loja/src/components/professional-storefront.module.css?raw';

// O mínimo do reset do Tailwind 4 que a Loja usa e a Plataforma (Tailwind 3) não entrega aqui.
const reset = `
*, ::before, ::after { box-sizing: border-box; margin: 0; padding: 0; border: 0 solid; }
html { line-height: 1.5; -webkit-text-size-adjust: 100%; }
h1, h2, h3 { font-size: inherit; font-weight: inherit; }
a { color: inherit; text-decoration: inherit; }
ol, ul { list-style: none; }
img, svg { display: block; vertical-align: middle; }
img { max-width: 100%; height: auto; }
`;
// Na Loja as fontes vêm do next/font por estas variáveis; aqui, do Google Fonts que a Plataforma já usa.
const fonts = `
:root { --font-newsreader: "Newsreader"; --font-public-sans: "Public Sans"; }
/* o next/font embarca a fonte sem o eixo de tamanho óptico; sem isto os títulos saem mais largos */
body { font-family: var(--font-body); -webkit-font-smoothing: antialiased; font-variation-settings: "opsz" 16; }
`;

// `@import` não resolve dentro do iframe, e `:global()` é sintaxe de CSS module.
const plain = (css: string) => css.replace(/^@(import|config)[^;]*;/gm, '').replace(/:global\(([^)]*)\)/g, '$1');

export const lojaCss = [reset, tokens, ...[globals, letter, storefront].map(plain), fonts].join('\n');
