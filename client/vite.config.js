import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// In development, React runs on port 5173 and Express on port 3000.
// This proxy forwards API and MCP calls to Express, so the browser
// sees one site and the login cookie works without CORS setup.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
      '/mcp': 'http://localhost:3000',
    },
  },
})
