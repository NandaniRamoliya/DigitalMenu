import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Read PORT from the project's .env so the dev proxy always targets the same port as the API server.
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  const api = `http://localhost:${env.PORT || 4610}`;
  return {
    root: 'client',
    plugins: [react()],
    build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
    server: {
      port: 5173,
      host: true,
      // changeOrigin: false keeps the browser's Host header, so menu links and QR codes use the
      // address you opened (localhost:5173, or your LAN IP for testing on a phone), not the API port.
      proxy: {
        '/api': { target: api, changeOrigin: false },
        '/uploads': { target: api, changeOrigin: false },
      },
    },
  };
});
