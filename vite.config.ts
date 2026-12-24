import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative paths work at a domain root (Vercel, Cloudflare Pages)
  // and under a folder (GitHub Pages at /koda/).
  base: './',
  plugins: [react()],
})
