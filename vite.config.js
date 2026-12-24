import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths work both on a web host and inside the Capacitor app
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, assetsInlineLimit: 0 },
});
