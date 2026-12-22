import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// NestJS dev server. In production NestJS serves this app itself, so the
// browser only ever talks to one origin; the proxy recreates that in dev.
const API_ORIGIN = 'http://localhost:3000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': API_ORIGIN,
      // ws: true forwards the HTTP Upgrade handshake, not just plain requests.
      '/ws': { target: API_ORIGIN, ws: true },
    },
  },
})
