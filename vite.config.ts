import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const proxy = { '/api': { target: process.env.API_TARGET ?? 'http://localhost:8080', ws: true } }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // In sviluppo il server Rust gira a parte: le chiamate alle stanze passano da qui.
  server: { proxy },
  preview: { proxy },
})
