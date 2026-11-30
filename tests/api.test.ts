import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { test } from 'node:test'
import { makeApp } from '../server/app.js'
import { openStore } from '../server/store.js'
import type { Case, CreateCase } from '../shared/workflow.js'

test('API accepts the public HTTPS origin behind Render without trusting forwarded headers', async () => {
  const previous = { APP_ORIGIN: process.env.APP_ORIGIN, RENDER_EXTERNAL_URL: process.env.RENDER_EXTERNAL_URL }
  process.env.APP_ORIGIN = 'https://service.example/'
  process.env.RENDER_EXTERNAL_URL = 'https://jan-saarthi.onrender.com/'
  const db = openStore(':memory:')
  const app = makeApp(db, undefined, {})
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    const url = `http://127.0.0.1:${address.port}/api/ai/ask`
    const post = (origin: string, headers?: Record<string, string>) => fetch(url, {
      method: 'POST', headers: { Origin: origin, 'X-Forwarded-Proto': 'https', ...headers },
    })
    for (const origin of ['https://service.example', 'https://jan-saarthi.onrender.com']) {
      const response = await post(origin)
      assert.equal(response.status, 401)
      assert.deepEqual(await response.json(), { error: 'session_required' })
    }
    for (const response of [
      await post('https://unrelated.example', { 'X-Forwarded-Host': 'unrelated.example' }),
      await post('http://jan-saarthi.onrender.com'),
      await post('https://jan-saarthi.onrender.com', { 'Sec-Fetch-Site': 'cross-site' }),
    ]) {
      assert.equal(response.status, 403)
      assert.deepEqual(await response.json(), { error: 'bad_origin' })
    }
  } finally {
    const closing = once(server, 'close')
    server.close()
    await closing
    db.close()
  }
})

test('API enforces ownership and consent, persists through restart, and records retries idempotently', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'jan-api-'))
  const path = join(directory, 'cases.sqlite')

  async function start() {
    const db = openStore(path)
    const server = makeApp(db).listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    const base = `http://127.0.0.1:${address.port}`
    return {
      base,
      async close() {
        const closing = once(server, 'close')
        server.close()
        await closing
        db.close()
      },
    }
  }

  let app: Awaited<ReturnType<typeof start>> | undefined
  try {
    app = await start()
    async function session() {
      const listing = await fetch(app!.base + '/api/cases')
      const cookie = listing.headers.get('set-cookie')!
      const { session } = await listing.json() as { session: string }
      return { Cookie: cookie.split(';')[0], 'X-Jan-Session': session, 'Content-Type': 'application/json' }
    }

    const owner = await session()
    const other = await session()
    const id = randomUUID()
    const caseUrl = '/api/cases/' + id
    const creation: CreateCase = { kind: 'crop', consent: true, language: 'gu', intake: {
      state: 'Maharashtra', district: 'Nashik', date: '2025-08-11', insurance: 'yes', damage: 'local', notified: 'yes',
    } }
    const put = (headers: HeadersInit, data: unknown) => fetch(app!.base + caseUrl, { method: 'PUT', headers, body: JSON.stringify(data) })
    const event = (headers: HeadersInit, data: unknown) => fetch(app!.base + caseUrl + '/events', { method: 'POST', headers, body: JSON.stringify(data) })
    const list = async (headers: HeadersInit) => await (await fetch(app!.base + '/api/cases', { headers })).json() as { cases: Case[] }

    assert.equal((await put({ 'Content-Type': 'application/json' }, creation)).status, 401)
    assert.equal((await put({ ...owner, Origin: 'https://other.example' }, creation)).status, 403)
    assert.equal((await put(owner, { ...creation, consent: false })).status, 400)
    assert.equal((await put(owner, { ...creation, intake: { ...creation.intake, state: '' } })).status, 400)
    assert.equal((await put(owner, creation)).status, 200)
    assert.equal((await put(owner, creation)).status, 200)
    assert.equal((await put(other, creation)).status, 404)
    assert.equal((await list(other)).cases.length, 0)

    const update = { id: randomUUID(), version: 0, action: { type: 'document', document: 'policy', status: 'ready' } }
    const updateLanguage = { id: randomUUID(), version: 1, action: { type: 'language', language: 'hi' } }
    assert.equal((await event(other, update)).status, 404)
    assert.equal((await event(owner, { ...update, action: { type: 'document', document: 'passport', status: 'ready' } })).status, 400)
    assert.equal((await event(owner, update)).status, 200)
    assert.equal((await event(owner, update)).status, 200)
    assert.equal((await event(owner, { ...update, action: { ...update.action, status: 'missing' } })).status, 409)
    assert.equal((await event(owner, updateLanguage)).status, 200)
    assert.equal((await event(owner, { ...updateLanguage, id: randomUUID() })).status, 409)
    assert.equal((await fetch(app.base + caseUrl, { method: 'DELETE', headers: other })).status, 204)

    await app.close()
    app = undefined
    app = await start()
    const [restored] = (await list(owner)).cases
    assert.equal(restored.id, id)
    assert.equal(restored.language, 'hi')
    assert.equal(restored.version, 2)
    assert.equal(restored.documents.policy, 'ready')
    assert.equal((await fetch(app.base + caseUrl, { method: 'DELETE', headers: owner })).status, 204)
    assert.equal((await fetch(app.base + caseUrl, { method: 'DELETE', headers: owner })).status, 204)
    assert.equal((await list(owner)).cases.length, 0)
  } finally {
    if (app) await app.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
