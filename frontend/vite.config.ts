/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

// The hosted preview frame has no browser storage, so the pre-paint theme script (which reads it) is left out there.
function previewWithoutStorage(): Plugin {
  let outDir = 'dist'
  return {
    name: 'saarthi-preview-without-storage',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    transformIndexHtml: (html) => html.replace(/\s*<script src="[^"]*theme-init\.js"><\/script>/, ''),
    closeBundle() { rmSync(join(outDir, 'theme-init.js'), { force: true }) },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), ...(process.env.VITE_ROUTER === 'hash' ? [previewWithoutStorage()] : [])],
  server: {
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.tsx', 'src/**/*.test.ts'],
  },
})
