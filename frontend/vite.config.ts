import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteStagingPlugin } from './viteStagingPlugin';

export default defineConfig({
  plugins: [react(), viteStagingPlugin()],
  server: {
    port: 5173,
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8001',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://127.0.0.1:8001',
        changeOrigin: true,
      },
    },
  },
});
