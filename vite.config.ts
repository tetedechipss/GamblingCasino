import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { atelierPnj } from './tools/atelier/plugin.ts';

export default defineConfig({
  // atelierPnj : l'atelier PNJ (http://localhost:5173/atelier), uniquement pendant le développement.
  plugins: [preact(), atelierPnj()],
  server: { host: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 120000,
  },
});
