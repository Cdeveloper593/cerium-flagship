import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  base: './', // relative, so the build can sit in any folder of the main site
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: Object.fromEntries([['index', 'index.html'], ...['latchford', 'pawl', 'eavesdrop'].map((n) => [n, `${n}/index.html`])].map(([k, v]) => [k, resolve(import.meta.dirname, v)])),
    },
  },
});
