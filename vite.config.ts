import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { aiWireReportsPlugin } from './server/vitePlugin.ts';

export default defineConfig({
  plugins: [react(), tailwindcss(), aiWireReportsPlugin(process.cwd())],
  server: {
    port: 5173,
    strictPort: false,
  },
});
