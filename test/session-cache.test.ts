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
  readSessionById,
  resetSessionCache,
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
})
