import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs let the production build run from a GitHub Pages project path.
  build: { rollupOptions: { input: ['index.html', 'rocks.html', 'soil.html'] } },
  base: './'
});
