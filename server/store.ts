import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { newCase, transition, WorkflowError } from '../shared/workflow.js'
import type { Case, CreateCase, Mutation } from '../shared/workflow.js'

type Stored = { payload: string }
type Event = { payload: string }
export const sessionKey = (token: string) => createHash('sha256').update(token).digest('hex')

export function openStore(path: string) {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)),
      updated_at TEXT NOT NULL, creation TEXT NOT NULL CHECK(json_valid(creation))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS cases_owner ON cases(owner, updated_at);
    CREATE TABLE IF NOT EXISTS events (
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      op_id TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)), at TEXT NOT NULL,
      PRIMARY KEY(case_id, op_id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS provider_usage (
      bucket TEXT PRIMARY KEY, expires INTEGER NOT NULL, count INTEGER NOT NULL CHECK(count >= 0)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS provider_usage_expiry ON provider_usage(expires);
  `)
  const owned = db.prepare('SELECT payload, creation FROM cases WHERE id = ? AND owner = ?')
  const get = (owner: string, id: string) => {
    const row = owned.get(id, owner) as Stored | undefined
    return row ? JSON.parse(row.payload) as Case : undefined
  }

  function atomic<T>(work: () => T): T {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  const lookupUsage = db.prepare('SELECT count FROM provider_usage WHERE bucket = ?')
  const incrementUsage = db.prepare(`
    INSERT INTO provider_usage VALUES (?, ?, 1)
    ON CONFLICT(bucket) DO UPDATE SET count = count + 1
  `)
  const expireUsage = db.prepare('DELETE FROM provider_usage WHERE expires <= ?')

  return {
    reserveProviderRequest(owner: string, ip: string, limits: { sessionPerMinute: number; ipPerMinute: number; daily: number }) {
      const now = Math.floor(Date.now() / 1000)
      const minute = (Math.floor(now / 60) + 1) * 60
      const day = (Math.floor(now / 86400) + 1) * 86400
      const buckets = [
        { key: `day:${day}`, expires: day, limit: limits.daily },
        { key: `session:${owner}:${minute}`, expires: minute, limit: limits.sessionPerMinute },
        { key: `ip:${ip}:${minute}`, expires: minute, limit: limits.ipPerMinute },
      ]
      return atomic(() => {
        expireUsage.run(now)
        for (const bucket of buckets) {
          const row = lookupUsage.get(bucket.key) as { count: number } | undefined
          if ((row?.count ?? 0) >= bucket.limit) return bucket.expires - now
        }
        for (const bucket of buckets) incrementUsage.run(bucket.key, bucket.expires)
        return 0
      })
    },
    list(owner: string) {
      const rows = db.prepare('SELECT payload FROM cases WHERE owner = ? ORDER BY updated_at DESC').all(owner) as Stored[]
      return rows.map(row => JSON.parse(row.payload) as Case)
    },
    get,
    create(owner: string, id: string, input: CreateCase) {
      return atomic(() => {
        const creation = JSON.stringify(input)
        const existing = owned.get(id, owner) as (Stored & { creation: string }) | undefined
        if (existing) {
          if (existing.creation !== creation) throw new WorkflowError('duplicate_operation')
          return JSON.parse(existing.payload) as Case
        }
        if (db.prepare('SELECT 1 FROM cases WHERE id = ?').get(id)) return undefined
        const now = new Date().toISOString()
        const record = newCase(id, input, now)
        db.prepare('INSERT INTO cases VALUES (?, ?, ?, ?, ?)').run(id, owner, JSON.stringify(record), now, creation)
        db.prepare('INSERT INTO events VALUES (?, ?, ?, ?)').run(id, id, JSON.stringify({ type: 'consent_granted' }), now)
        return record
      })
    },
    mutate(owner: string, id: string, change: Mutation) {
      return atomic(() => {
        const record = get(owner, id)
        if (!record) return undefined
        const payload = JSON.stringify(change)
        const prior = db.prepare('SELECT payload FROM events WHERE case_id = ? AND op_id = ?').get(id, change.id) as Event | undefined
        if (prior) {
          if (prior.payload !== payload) throw new WorkflowError('duplicate_operation')
          return record
        }
        const now = new Date().toISOString()
        const next = transition(record, change, now)
        db.prepare('UPDATE cases SET payload = ?, updated_at = ? WHERE id = ? AND owner = ?').run(JSON.stringify(next), now, id, owner)
        db.prepare('INSERT INTO events VALUES (?, ?, ?, ?)').run(id, change.id, payload, now)
        return next
      })
    },
    delete(owner: string, id: string) {
      db.prepare('DELETE FROM cases WHERE id = ? AND owner = ?').run(id, owner)
    },
    close: () => db.close(),
  }
}
