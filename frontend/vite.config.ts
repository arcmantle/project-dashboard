import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:47291',
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: '../backend/wwwroot',
    emptyOutDir: true
  }
});
