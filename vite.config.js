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
      proxy: { '/api': api, '/uploads': api },
    },
  };
});
