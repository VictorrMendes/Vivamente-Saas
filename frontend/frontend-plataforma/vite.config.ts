import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // A prévia de Minha Página lê os estilos do perfil direto da Loja (pages/MinhaPagina/lojaStyles.ts).
    fs: { allow: ['.', '../design', '../frontend-loja/src'].map((path) => fileURLToPath(new URL(path, import.meta.url))) },
  },
  test: {
    environment: 'jsdom',
    // sem isto o Vitest entrega CSS vazio, e a prévia lê os estilos como texto
    css: { include: [/frontend-loja/, /tokens\.css/] },
  },
});
