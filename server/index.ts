import { mkdirSync } from 'node:fs'
import { loadEnvFile } from 'node:process'
import { dirname, resolve } from 'node:path'
import { makeApp } from './app.js'
import { openStore } from './store.js'

try { loadEnvFile() } catch (error) {
  if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
}

const db = process.env.DB_PATH === ':memory:' ? ':memory:' : resolve(process.env.DB_PATH || 'data/jan.sqlite')
if (db !== ':memory:') mkdirSync(dirname(db), { recursive: true, mode: 0o700 })
const store = openStore(db)
const production = process.env.NODE_ENV === 'production'
const port = Number(process.env.PORT || (production ? 3000 : 3001))
const app = makeApp(store, production ? resolve('dist/client') : undefined)
const server = app.listen(port, '0.0.0.0', () => console.log(`Jan Saarthi listening on port ${port}`))
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => server.close(() => { store.close(); process.exit(0) }))
}
