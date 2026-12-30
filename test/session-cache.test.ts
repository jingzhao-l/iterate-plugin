/**
 * test/session-cache.test.ts — the keyed session cache that backs the
 * composer placeholder / run indicator / settings read-back.
 *
 * Pure store (no React / DOM): the eviction bound and the reset hook are
 * unit-tested directly. The module is a singleton, so every test resets it.
 */
import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_KEYED_SESSIONS,
  noteSession,
  primeSession,
  readCachedSessions,
  readSessionById,
  readSessionVersion,
  resetSessionCache,
  subscribeSession,
} from '../src/client/session-cache.ts'

describe('session cache (keyed by id)', () => {
  beforeEach(() => {
    resetSessionCache()
  })

  it('returns the session object for a primed id', () => {
    const session = { sessionId: 'ses_a', header: { cwd: '/x' } }
    primeSession(session)
    assert.equal(readSessionById('ses_a'), session)
  })

  it('reads null for an unknown or empty id', () => {
    primeSession({ sessionId: 'ses_a' })
    assert.equal(readSessionById('ses_b'), null)
    assert.equal(readSessionById(null), null)
    assert.equal(readSessionById(''), null)
    assert.equal(readSessionById(undefined), null)
  })

  it('derives the id from a nested header / session field', () => {
    const session = { header: { sessionId: 'ses_hdr' } }
    primeSession(session)
    assert.equal(readSessionById('ses_hdr'), session)
    const wrapped = { session: { id: 'ses_wrap' } }
    noteSession(wrapped)
    assert.equal(readSessionById('ses_wrap'), wrapped)
  })

  it('evicts the oldest entry once the bound is exceeded (FIFO, bounded memory)', () => {
    // Prime MAX entries; the first one must be evicted when MAX+1 lands.
    const ids: string[] = []
    for (let i = 0; i < MAX_KEYED_SESSIONS; i += 1) {
      const id = `ses_${i}`
      ids.push(id)
      primeSession({ sessionId: id })
      assert.equal(readSessionById(id) !== null, true, `entry ${id} present before the cap`)
    }
    assert.equal(readSessionById(ids[0]!) !== null, true, 'oldest present at the bound')
    // Push one over the cap → oldest is evicted, newest present.
    primeSession({ sessionId: 'ses_over' })
    assert.equal(readSessionById(ids[0]!), null, 'oldest evicted over the cap')
    assert.equal(readSessionById(ids[MAX_KEYED_SESSIONS - 1]!) !== null, true, 'newest kept')
    assert.equal(readSessionById('ses_over') !== null, true, 'over-cap entry kept')
  })

  it('resetSessionCache clears both the keyed store and the current session', () => {
    primeSession({ sessionId: 'ses_a' })
    noteSession({ sessionId: 'ses_b' })
    resetSessionCache()
    assert.equal(readSessionById('ses_a'), null)
    assert.equal(readSessionById('ses_b'), null)
  })

  it('bumps the version only when the cache actually changes', () => {
    const v0 = readSessionVersion()
    const a = { sessionId: 'ses_a' }
    noteSession(a)
    const v1 = readSessionVersion()
    assert.ok(v1 > v0, 'noteSession new current bumps version')
    noteSession(a)
    assert.equal(readSessionVersion(), v1, 'same object is a no-op')
    primeSession(a)
    assert.equal(readSessionVersion(), v1, 'priming the same object is a no-op')
    primeSession({ sessionId: 'ses_b' })
    const v2 = readSessionVersion()
    assert.ok(v2 > v1, 'priming a new keyed session bumps version')
    resetSessionCache()
    assert.ok(readSessionVersion() > v2, 'reset bumps version')
  })

  it('notifies subscribers on noteSession but not on primeSession', () => {
    let calls = 0
    const off = subscribeSession(() => {
      calls += 1
    })
    try {
      primeSession({ sessionId: 'ses_p' })
      assert.equal(calls, 0, 'primeSession stays silent for same-pass selectors')
      const s = { sessionId: 'ses_n' }
      noteSession(s)
      assert.equal(calls, 1)
      noteSession(s)
      assert.equal(calls, 1, 'unchanged session does not notify')
    } finally {
      off()
    }
  })

  it('readCachedSessions returns current first, de-duplicated, then keyed snapshots', () => {
    const a = { sessionId: 'ses_a' }
    const b = { sessionId: 'ses_b' }
    const c = { sessionId: 'ses_c' }
    primeSession(a)
    primeSession(b)
    noteSession(c)
    const out = readCachedSessions()
    assert.equal(out[0], c, 'current session comes first')
    assert.ok(out.includes(a))
    assert.ok(out.includes(b))
    assert.equal(new Set(out).size, out.length, 'no duplicate identities')
    assert.equal(out.length, 3)
    resetSessionCache()
    assert.deepEqual(readCachedSessions(), [])
  })

  it('readCachedSessions includes unkeyed current sessions and evicts overflow', () => {
    const anon = { toolCalls: [] }
    noteSession(anon)
    assert.deepEqual(readCachedSessions(), [anon])
    resetSessionCache()
    for (let i = 0; i <= MAX_KEYED_SESSIONS; i += 1) {
      primeSession({ sessionId: `ses_${i}` })
    }
    const out = readCachedSessions()
    assert.equal(out.length, MAX_KEYED_SESSIONS, 'bounded by the keyed cap')
    assert.equal(out.some((s) => (s as { sessionId?: string }).sessionId === 'ses_0'), false)
  })
})
