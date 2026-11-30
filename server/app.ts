import express from 'express'
import type { ErrorRequestHandler, Request, Response } from 'express'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { createCase, mutation, WorkflowError } from '../shared/workflow.js'
import { sessionKey } from './store.js'
import type { openStore } from './store.js'
import { assistantRoutes, configuredProviders } from './assistant.js'
import type { Limits, Providers } from './assistant.js'

const uuid = z.uuid()
const tokenPattern = /^[a-f0-9]{64}$/
const cookieName = 'jan_session'

function token(req: Request) {
  const value = req.headers.cookie?.split(/;\s*/).find(item => item.startsWith(cookieName + '='))?.slice(cookieName.length + 1)
  return value && tokenPattern.test(value) ? value : undefined
}

function ownerOf(req: Request) {
  const session = token(req)
  return session ? sessionKey(session) : undefined
}

function configuredOrigin(value?: string) {
  if (!value?.trim()) return undefined
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin
  } catch { /* Ignore invalid origin configuration. */ }
}

export function makeApp(store: ReturnType<typeof openStore>, client?: string, providers: Providers = configuredProviders(), limits?: Partial<Limits>) {
  const app = express()
  const publicOrigins = [configuredOrigin(process.env.APP_ORIGIN), configuredOrigin(process.env.RENDER_EXTERNAL_URL)]
    .filter(origin => origin !== undefined)
  app.disable('x-powered-by')
  app.use((_, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'microphone=(self), camera=(self)',
    })
    if (client) res.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; img-src 'self' blob:; media-src 'self' blob:; form-action 'self'")
    next()
  })
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    const origin = req.get('Origin')
    const allowedOrigin = publicOrigins.length ? publicOrigins.includes(origin ?? '') : origin === `${req.protocol}://${req.get('Host')}`
    if (req.method !== 'GET' && (
      req.get('Sec-Fetch-Site') === 'cross-site' ||
      (origin && !allowedOrigin)
    )) {
      res.status(403).json({ error: 'bad_origin' })
      return
    }
    next()
  })
  app.use('/api', express.json({ limit: '20kb', inflate: false }))
  app.use('/api', assistantRoutes(store, ownerOf, providers, limits))

  app.get('/api/cases', (req, res) => {
    const previous = token(req)
    const session = previous ?? randomBytes(32).toString('hex')
    if (!previous) res.cookie(cookieName, session, {
      httpOnly: true, secure: process.env.COOKIE_SECURE === 'true', sameSite: 'strict', path: '/', maxAge: 90 * 86400 * 1000,
    })
    const owner = sessionKey(session)
    res.json({ session: sessionKey(owner), cases: store.list(owner) })
  })

  function authorized(req: Request, res: Response) {
    const id = uuid.safeParse(req.params.id)
    if (!id.success) {
      res.status(400).json({ error: 'invalid_id' })
      return
    }
    const owner = ownerOf(req)
    if (!owner || req.get('X-Jan-Session') !== sessionKey(owner)) {
      res.status(401).json({ error: 'session_required' })
      return
    }
    return { owner, id: id.data }
  }

  app.put('/api/cases/:id', (req, res) => {
    const args = authorized(req, res)
    if (!args) return
    const data = createCase.safeParse(req.body)
    if (!data.success) {
      res.status(400).json({ error: 'invalid_case' })
      return
    }
    const record = store.create(args.owner, args.id, data.data)
    if (!record) res.status(404).json({ error: 'case_not_found' })
    else res.json(record)
  })
  app.post('/api/cases/:id/events', (req, res) => {
    const args = authorized(req, res)
    if (!args) return
    const data = mutation.safeParse(req.body)
    if (!data.success) {
      res.status(400).json({ error: 'invalid_event' })
      return
    }
    const record = store.mutate(args.owner, args.id, data.data)
    if (!record) res.status(404).json({ error: 'case_not_found' })
    else res.json(record)
  })
  app.delete('/api/cases/:id', (req, res) => {
    const args = authorized(req, res)
    if (!args) return
    store.delete(args.owner, args.id)
    res.sendStatus(204)
  })
  app.use('/api', (_, res) => res.status(404).json({ error: 'not_found' }))

  if (client) {
    app.use('/assets', express.static(`${client}/assets`, { immutable: true, maxAge: '1y' }))
    app.use(express.static(client))
    app.get('/', (_, res) => res.sendFile(`${client}/index.html`))
  }

  const errors: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) { next(error); return }
    if (error instanceof WorkflowError) res.status(409).json({ error: error.code })
    else if (error.status === 413) res.status(413).json({ error: 'request_too_large' })
    else if (error.status === 415) res.status(415).json({ error: 'unsupported_content_type' })
    else if (error.status === 400) res.status(400).json({ error: 'invalid_json' })
    else {
      console.error('Request failed', error instanceof Error ? error.name : 'Unknown')
      res.status(500).json({ error: 'service_unavailable' })
    }
  }
  app.use(errors)
  return app
}
