import { useSyncExternalStore } from 'react'
import { newCase, transition } from '../shared/workflow'
import type { Case, CaseAction, CreateCase, Mutation } from '../shared/workflow'

type Job =
  | { method: 'PUT'; id: string; data: CreateCase }
  | { method: 'POST'; id: string; data: Mutation }
  | { method: 'DELETE'; id: string }

type Cache = { session: string | null; cases: Case[]; jobs: Job[] }
type Status = 'loading' | 'saving' | 'synced' | 'pending' | 'syncError' | 'conflict'
const key = 'jan-saarthi-cases-v1'
const blank: Cache = { session: null, cases: [], jobs: [] }

function read(): Cache {
  try {
    const stored = localStorage.getItem(key)
    const value = stored ? JSON.parse(stored) as Cache : blank
    return Array.isArray(value.cases) && Array.isArray(value.jobs) ? value : blank
  } catch {
    return blank
  }
}

let cache = read()
let state = { cases: cache.cases, status: 'loading' as Status }
let running = false
let queued = false
let reload = false
const subscribers = new Set<() => void>()
const subscribe = (callback: () => void) => {
  subscribers.add(callback)
  return () => { subscribers.delete(callback) }
}

function publish(status: Status) {
  state = { cases: cache.cases, status }
  for (const callback of subscribers) callback()
}

function persist(next: Cache, status: Status) {
  localStorage.setItem(key, JSON.stringify(next))
  cache = next
  publish(status)
}

class ApiError extends Error {
  constructor(readonly status: number) { super(String(status)) }
}

async function response(path: string, options?: RequestInit) {
  const result = await fetch('/api/cases' + path, { ...options, cache: 'no-store', signal: AbortSignal.timeout(8000) })
  if (!result.ok) throw new ApiError(result.status)
  return result
}

async function listing() {
  return (await (await response('')).json()) as Pick<Cache, 'session' | 'cases'>
}

async function flush() {
  const refresh = await listing()
  cache = read()
  if (reload) {
    reload = false
    persist({ ...refresh, jobs: [] }, 'synced')
    return
  }
  if (cache.session && refresh.session !== cache.session && cache.jobs.length) {
    publish('conflict')
    return
  }
  if (!cache.jobs.length) {
    persist({ ...refresh, jobs: [] }, 'synced')
    return
  }
  persist({ ...cache, session: refresh.session }, 'saving')
  while (cache.jobs.length && !reload) {
    const job = cache.jobs[0]
    const endpoint = `/${job.id}${job.method === 'POST' ? '/events' : ''}`
    await response(endpoint, {
      method: job.method,
      headers: { 'Content-Type': 'application/json', 'X-Jan-Session': refresh.session ?? '' },
      body: job.method === 'DELETE' ? undefined : JSON.stringify(job.data),
    })
    const latest = read()
    const remaining = latest.jobs.filter(candidate => {
      if (candidate.id !== job.id || candidate.method !== job.method) return true
      return candidate.method === 'POST' && job.method === 'POST' && candidate.data.id !== job.data.id
    })
    persist({ ...latest, jobs: remaining }, 'saving')
  }
  const final = await listing()
  cache = read()
  if (!cache.jobs.length) persist({ ...final, jobs: [] }, 'synced')
}

export async function sync(discard = false) {
  if (discard) reload = true
  if (running) {
    queued = true
    return
  }
  if (!navigator.onLine) {
    publish(cache.jobs.length ? 'pending' : 'syncError')
    return
  }
  running = true
  try {
    if (navigator.locks) await navigator.locks.request(key, flush)
    else await flush()
  } catch (error) {
    if (error instanceof ApiError && [400, 401, 403, 404, 409].includes(error.status)) publish('conflict')
    else publish(cache.jobs.length ? 'pending' : 'syncError')
  } finally {
    running = false
    if (queued) {
      queued = false
      void sync()
    }
  }
}

function queue(job: Job, records: Case[]) {
  persist({ ...cache, cases: records, jobs: [...cache.jobs, job] }, navigator.onLine ? 'saving' : 'pending')
  void sync()
}

export function create(input: CreateCase) {
  cache = read()
  const id = crypto.randomUUID()
  const record = newCase(id, input, new Date().toISOString())
  queue({ method: 'PUT', id, data: input }, [record, ...cache.cases])
  return record
}

export function change(id: string, action: CaseAction) {
  cache = read()
  const record = cache.cases.find(item => item.id === id)
  if (!record) throw new Error('case_not_found')
  if (action.type === 'document' && record.documents[action.document] === action.status) return record
  if (action.type === 'language' && record.language === action.language) return record
  const data = { id: crypto.randomUUID(), version: record.version, action }
  const next = transition(record, data, new Date().toISOString())
  queue({ method: 'POST', id, data }, cache.cases.map(item => item.id === id ? next : item))
  return next
}

export function remove(id: string) {
  cache = read()
  queue({ method: 'DELETE', id }, cache.cases.filter(item => item.id !== id))
}

export function useCases() {
  return useSyncExternalStore(subscribe, () => state)
}

window.addEventListener('online', () => void sync())
window.addEventListener('offline', () => publish(cache.jobs.length ? 'pending' : 'syncError'))
window.addEventListener('storage', event => {
  if (event.key !== key || running) return
  cache = read()
  publish(cache.jobs.length ? 'pending' : 'synced')
})
const initialSync = sync()

export async function waitForCaseSession() {
  await initialSync
  if (!cache.session) await sync()
}
