import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const clientDirectory = 'dist/client'

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'version-app-shell',
    apply: 'build',
    async closeBundle() {
      const markup = await readFile(`${clientDirectory}/index.html`)
      const version = createHash('sha256').update(markup).digest('hex').slice(0, 12)
      const worker = `${clientDirectory}/sw.js`
      const source = await readFile(worker, 'utf8')
      await writeFile(worker, source.replace('jan-shell-v1', `jan-shell-${version}`))
    },
  }],
  build: { outDir: clientDirectory },
  server: {
    port: 3000,
    strictPort: true,
    // Express checks the browser Origin against Host for same-origin writes.
    proxy: { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } },
  },
})
