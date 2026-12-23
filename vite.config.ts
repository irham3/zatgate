import { defineConfig } from 'vite';

export default defineConfig({
  root: 'web',
  envDir: '..',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // The production policy allows files from this site only, so nothing may become a data: URL.
    assetsInlineLimit: 0,
    // three.js is one lazy chunk and does not split further.
    chunkSizeWarningLimit: 800,
    rolldownOptions: { input: ['web/index.html', 'web/checkout.html', 'web/404.html'] },
  },
});
