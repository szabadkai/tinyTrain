import { defineConfig } from 'vite';

export default defineConfig({
  // When deployed to GitHub Pages the repo lives at /tinyTrain/
  base: '/tinyTrain/',

  build: {
    outDir: 'dist',
    // Babylon.js is inherently large (~8 MB uncompressed, ~1.7 MB gzip)
    chunkSizeWarningLimit: 9000,
    rollupOptions: {
      output: {
        // Keep Babylon in its own vendor chunk so the game code stays small
        manualChunks(id) {
          if (id.includes('babylonjs')) return 'babylon';
        },
      },
    },
  },

  server: {
    port: 5173,
    open: true,
  },
});
