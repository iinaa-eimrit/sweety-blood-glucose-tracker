import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const root = fileURLToPath(new URL('./client', import.meta.url));
const project = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, project, '');
  const port = process.env.PORT ?? env.PORT ?? '3001';
  return {
    root,
    plugins: [react()],
    server: {
      fs: { allow: [project] },
      strictPort: true,
      proxy: { '/api': `http://127.0.0.1:${port}` },
    },
    build: { outDir: '../dist', emptyOutDir: true },
  };
});
