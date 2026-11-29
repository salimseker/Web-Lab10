import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// No `server.proxy` here on purpose: the browser talks to the API directly
// and the API allows this origin with CORS headers (see server/server.js).
// strictPort keeps the origin at exactly http://localhost:5173, which is the
// server's default CLIENT_ORIGIN; Vite fails instead of picking another port.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
  },
})
