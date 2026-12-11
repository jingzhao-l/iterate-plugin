/**
 * test/user-actions.test.ts — iterate actions on the user message that starts
 * a turn (dsh `conversation.chat.user-actions` list slot).
 *
 * Pure descriptors + instruction resolution (normal + boundary). The React
 * rendering is covered in `client-render.test.ts` (the jsdom boot harness).
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { USER_ACTIONS, instructionForUserAction, type UserActionId } from '../src/client/user-actions.ts'

describe('USER_ACTIONS', () => {
  it('exposes the fixed, ordered set of iterate actions', () => {
    assert.deepEqual(
      USER_ACTIONS.map((a) => a.id),
      ['iterate.preflight', 'iterate.recompute-gate', 'iterate.pull'],
    )
  })

  it('carries bilingual labels and tooltips for every action', () => {
    for (const a of USER_ACTIONS) {
      assert.ok(a.zh.length > 0, `${a.id} has a Chinese label`)
      assert.ok(a.en.length > 0, `${a.id} has an English label`)
      assert.ok(a.tooltip('zh').length > 0, `${a.id} has a zh tooltip`)
      assert.ok(a.tooltip('en').length > 0, `${a.id} has an en tooltip`)
      assert.ok(a.icon.length > 0, `${a.id} has an icon`)
      assert.notEqual(a.tooltip('zh'), a.tooltip('en'), `${a.id} tooltips are localized`)
    }
  })

  it('every action resolves to a paste-able instruction naming its tool', () => {
    const preflight = instructionForUserAction('iterate.preflight')
    assert.match(preflight, /iterate_preflight/)
    const recompute = instructionForUserAction('iterate.recompute-gate')
    assert.match(recompute, /iterate_quality_gate/)
    assert.match(recompute, /compute/)
    const pull = instructionForUserAction('iterate.pull')
    assert.match(pull, /iterate_/)
  })

  it('recompute carries a session-derived payload when provided, bare otherwise', () => {
    const bare = instructionForUserAction('iterate.recompute-gate')
    // No input → the builder emits the bare {operation:"compute"} payload.
    assert.match(bare, /"operation"\s*:\s*"compute"/)
    assert.doesNotMatch(bare, /"findingsByRound"/)
    // With input → the payload carries the derived dimensions/findings.
    const full = instructionForUserAction('iterate.recompute-gate', {
      dimensions: ['security'],
      findings: [{ dimension: 'security', severity: 'high', file: 'a.ts', line: 3 }],
      findingsByRound: { security: [2, 1] },
      validationResults: [{ command: 'npm test', exitCode: 0 }],
      fixedByDimension: { security: 1 },
    })
    assert.match(full, /"dimensions"/)
    assert.match(full, /"findingsByRound"/)
    assert.match(full, /security/)
  })

  it('rejects a junk compute input without throwing (bare fallback)', () => {
    const junk = instructionForUserAction('iterate.recompute-gate', 'nope' as unknown)
    assert.match(junk, /"operation"\s*:\s*"compute"/)
  })

  it('is exhaustive: every UserActionId has a descriptor and an instruction', () => {
    const ids = new Set<string>(USER_ACTIONS.map((a) => a.id))
    for (const id of ['iterate.preflight', 'iterate.recompute-gate', 'iterate.pull'] as UserActionId[]) {
      assert.ok(ids.has(id), `${id} has a descriptor`)
      assert.ok(instructionForUserAction(id).length > 0, `${id} resolves to an instruction`)
    }
  })
})
