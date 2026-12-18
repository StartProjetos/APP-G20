import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Somente para testes de interface: troca o Firebase por um banco falso em memória.
const fake = process.env.FAKE_FIREBASE === '1';
const f = (p) => fileURLToPath(new URL(`./tests/fake/${p}`, import.meta.url));

export default defineConfig({
  base: './', // caminhos relativos: funciona em qualquer subpasta (ex.: GitHub Pages /repositorio/)
  plugins: [react()],
  resolve: fake ? { alias: { 'firebase/app': f('app.js'), 'firebase/auth': f('auth.js'), 'firebase/firestore': f('firestore.js') } } : {},
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          firebase: ["firebase/app", "firebase/auth", "firebase/firestore"],
        },
      },
    },
  },
});
