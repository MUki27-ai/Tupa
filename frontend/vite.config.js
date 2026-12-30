import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// En local, /api se reenvía al backend (puerto 4000). En la nube se usa VITE_API_URL.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Permite abrir la web desde otras computadoras (npm run dev:red) o por un túnel (cloudflared, ngrok)
    allowedHosts: true,
    proxy: { '/api': { target: process.env.API_PROXY ?? 'http://localhost:4000', changeOrigin: true, xfwd: true } },
  },
  preview: { port: 4173 },
});
