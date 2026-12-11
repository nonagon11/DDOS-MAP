import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  server: {
    // In development the browser asks Vite (port 5173) for /attacks and Vite forwards it to
    // the Express backend (port 5000). Same origin from the browser's point of view → no CORS needed.
    proxy: {
      '/attacks': 'http://localhost:5000',
    },
  },
})
