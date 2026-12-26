import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

/**
 * What the finished website may do. Only koda's own code runs, so text from
 * outside, like the name of a coin, can never become a program. Left out while
 * developing, because the dev server needs more freedom.
 */
const RULES = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "manifest-src 'self'",
  // Any secure address, because you can choose your own Solana connection.
  "connect-src 'self' https: wss:",
  "base-uri 'none'",
  "form-action 'none'",
  // The browser itself refuses code that writes text into the page as html.
  "require-trusted-types-for 'script'",
  "trusted-types 'none'",
].join('; ')

/**
 * The same rules and a few more, as real headers. Cloudflare Pages and Netlify
 * read this file. GitHub Pages does not, so there it changes nothing.
 */
const HEADERS = [
  '/*',
  // Only a real header can stop other websites from showing koda inside them.
  `  Content-Security-Policy: ${RULES}; frame-ancestors 'none'`,
  '  X-Frame-Options: DENY',
  '  X-Content-Type-Options: nosniff',
  '  Referrer-Policy: no-referrer',
  '  Strict-Transport-Security: max-age=31536000',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  '',
].join('\n')

const securityRules = (): Plugin => ({
  name: 'koda-security-rules',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: '_headers', source: HEADERS })
  },
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: RULES },
      injectTo: 'head-prepend',
    },
  ],
})

// https://vite.dev/config/
export default defineConfig({
  // Relative paths work at a domain root (Vercel, Cloudflare Pages)
  // and under a folder (GitHub Pages at /koda/).
  base: './',
  plugins: [react(), securityRules()],
})
