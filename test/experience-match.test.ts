/**
 * test/experience-match.test.ts — matcher unit tests (v3.25).
 *
 * The matcher turns "which of my current findings have I already solved?"
 * into a deterministic, bounded ranking. These tests pin every signal's
 * weight, the ranking/tiebreak order, option clamping and hostile-input
 * tolerance (persisted banks are hand-editable; caller JSON is untrusted).
 */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { matchExperiences, normalizeExperienceFinding, scoreExperienceMatch } from '../src/experience-match.ts'
import type { ExperienceFinding } from '../src/experience-match.ts'
import type { ExperienceEntry } from '../src/types.ts'

function entry(over: Partial<ExperienceEntry> = {}): ExperienceEntry {
  return {
    id: 'exp-1',
    timestamp: '2026-01-01T00:00:00.000Z',
    dimension: 'correctness',
    pattern: 'missing null guard',
    description: 'guard values before dereferencing',
    verifiedFix: 'add an early null guard and a fallback',
    files: ['src/a.ts'],
    hitCount: 1,
    tags: ['null-safety'],
    findingSummary: 'Nullable dereference in hot path',
    severity: 'high',
    ...over,
  }
}

function finding(over: Partial<ExperienceFinding> = {}): ExperienceFinding {
  return {
    dimension: 'correctness',
    severity: 'high',
    file: 'src/a.ts',
    line: 12,
    text: 'missing null guard when the response body is empty',
    ...over,
  }
}

describe('normalizeExperienceFinding', () => {
  it('accepts the transcript ObsFinding shape and concatenates all prose fields', () => {
    const normalized = normalizeExperienceFinding({
      dimension: 'Security',
      severity: 'HIGH',
      file: ' src/a.ts ',
      line: 12.9,
      summary: 'Off-by-one',
      failure_scenario: 'empty list',
      suggested_fix: 'guard length',
      tags: ['null-safety', 7, ''],
    })
    assert.ok(normalized)
    assert.equal(normalized!.dimension, 'Security')
    assert.equal(normalized!.severity, 'high')
    assert.equal(normalized!.file, 'src/a.ts')
    assert.equal(normalized!.line, 12)
    assert.match(normalized!.text, /Off-by-one/)
    assert.match(normalized!.text, /empty list/)
    assert.match(normalized!.text, /guard length/)
    assert.match(normalized!.text, /null-safety/)
    assert.doesNotMatch(normalized!.text, /7/)
  })

  it('supports common aliases and falls back to the first files[] entry', () => {
    const normalized = normalizeExperienceFinding({
      message: 'race on shutdown',
      files: ['src/worker.ts', 'src/other.ts'],
      tags: null,
      line: 'not a number',
    })
    assert.ok(normalized)
    assert.equal(normalized!.dimension, '')
    assert.equal(normalized!.file, 'src/worker.ts')
    assert.equal(normalized!.line, null)
    assert.match(normalized!.text, /race on shutdown/)

    for (const key of ['text', 'description', 'findingSummary'] as const) {
      const value = normalizeExperienceFinding({ [key]: 'needle here' })
      assert.ok(value, `${key} is a usable alias`)
      assert.equal(value!.text, 'needle here')
    }
  })

  it('treats non-positive, NaN and non-finite lines as absent', () => {
    for (const line of [0, -4, Number.NaN, Number.POSITIVE_INFINITY, '12', {}, null]) {
      const value = normalizeExperienceFinding({ file: 'a.ts', line })
      assert.ok(value)
      assert.equal(value!.line, null, `line ${String(line)} must normalize to null`)
    }
  })

  it('returns null for hostile or signal-free inputs', () => {
    for (const raw of [null, undefined, 42, 'text', true, [], [1, 2], {}, { summary: '   ' }, { tags: ['', 3] }, { dimension: '  ', file: '', line: 3 }]) {
      assert.equal(normalizeExperienceFinding(raw), null, `expected null for ${JSON.stringify(raw)}`)
    }
  })
})

describe('scoreExperienceMatch', () => {
  it('scores dimension, file, severity, text, tags and hits additively, capped at 100', () => {
    const full = scoreExperienceMatch(entry({ tags: ['null', 'guard', 'hotpath'], hitCount: 11 }), finding({
      text: 'missing null guard hotpath when the response body is empty',
    }))
    assert.equal(full.matchedFields.includes('dimension'), true)
    assert.equal(full.matchedFields.includes('file'), true)
    assert.equal(full.matchedFields.includes('severity'), true)
    assert.equal(full.matchedFields.includes('text'), true)
    assert.equal(full.matchedFields.includes('tag'), true)
    assert.equal(full.matchedFields.includes('hits'), true)
    assert.equal(full.score, 100, 'score must never exceed 100')
    assert.ok(full.reasons.length >= 5, 'every signal contributes a human-readable reason')
  })

  it('dimension alone scores 35 and is case-insensitive', () => {
    const scored = scoreExperienceMatch(entry({ files: [], tags: [], hitCount: 0 }), {
      dimension: 'CORRECTNESS', severity: 'low', file: '', line: null, text: '',
    })
    assert.equal(scored.score, 35)
    assert.deepEqual(scored.matchedFields, ['dimension'])
    assert.match(scored.reasons[0]!, /dimension: correctness/)
  })

  it('scores path overlap by proximity: exact 25, basename 18, ancestor 14, two segments 12, one segment 6', () => {
    const pathScore = (entryFiles: string[], file: string): number => {
      const scored = scoreExperienceMatch(entry({ dimension: 'other', files: entryFiles, tags: [], hitCount: 0, pattern: 'x', description: '', findingSummary: '', verifiedFix: '', severity: 'low' }), {
        dimension: 'correctness', severity: 'high', file, line: null, text: '',
      })
      return scored.score
    }
    assert.equal(pathScore(['src/a.ts'], 'src/a.ts'), 25)
    assert.equal(pathScore(['./SRC\\A.TS'], 'src/a.ts'), 25, 'path normalization is case/separator tolerant')
    assert.equal(pathScore(['lib/a.ts'], 'src/a.ts'), 18, 'same basename only')
    assert.equal(pathScore(['src/components'], 'src/components/button.tsx'), 14, 'ancestor/descendant path')
    assert.equal(pathScore(['src/features/auth'], 'src/features/payments'), 12, 'two shared segments')
    assert.equal(pathScore(['src/features'], 'src/components/payments'), 6, 'one shared segment in multi-segment paths')
    assert.equal(pathScore(['README.md'], 'src/a.ts'), 0)
    assert.equal(pathScore([], 'src/a.ts'), 0)
  })

  it('scores text overlap via shared terms with a phrase bonus capped at 30', () => {
    const scored = scoreExperienceMatch(
      entry({ dimension: 'other', severity: 'low', files: [], tags: [], hitCount: 0, pattern: 'buffer overflow', description: '', findingSummary: '', verifiedFix: '' }),
      { dimension: 'correctness', severity: 'high', file: '', line: null, text: 'the buffer overflow corrupts memory and crashes worker' },
    )
    // buffer + overflow = 12, +6 phrase bonus = 18; "corrupts"/"crashes" are
    // unrelated to the entry. Text only, no dimension/file/severity/tag/hit.
    assert.equal(scored.score, 18)
    assert.deepEqual(scored.matchedFields, ['text'])
    assert.match(scored.reasons[0]!, /shared terms: .*buffer/)
  })

  it('ignores stopwords and tokens shorter than 3 characters', () => {
    const scored = scoreExperienceMatch(
      entry({ dimension: 'other', severity: 'low', files: [], tags: [], hitCount: 0, pattern: 'the and for with fix bug', description: '', findingSummary: '', verifiedFix: '' }),
      { dimension: 'correctness', severity: 'high', file: '', line: null, text: 'the and for with fix bug at io' },
    )
    assert.equal(scored.score, 0)
    assert.deepEqual(scored.matchedFields, [])
  })

  it('adds a tag bonus (3 each, cap 9) only for tags with 2+ characters', () => {
    const base = entry({ dimension: 'other', severity: 'low', files: [], hitCount: 0, pattern: 'unrelated', description: '', findingSummary: '', verifiedFix: '' })
    const scored = scoreExperienceMatch({ ...base, tags: ['sql', 'xss', 'auth', 'x', 'race'] }, {
      dimension: 'correctness', severity: 'high', file: '', line: null, text: 'sql xss auth x race',
    })
    assert.equal(scored.score, 9, 'four real tags still cap at 9; the 1-char tag is ignored')
    assert.ok(scored.reasons.some((r) => /tags: sql, xss, auth/.test(r)))
  })

  it('adds a repeated-hit bonus (floor(hitCount/2), cap 5) and ignores small/unsafe counts', () => {
    const scoreFor = (hitCount: unknown): number =>
      scoreExperienceMatch(entry({ dimension: 'other', severity: 'low', files: [], tags: [], pattern: 'x', description: '', findingSummary: '', verifiedFix: '', hitCount: hitCount as number }), {
        dimension: 'correctness', severity: 'high', file: '', line: null, text: '',
      }).score
    assert.equal(scoreFor(0), 0)
    assert.equal(scoreFor(1), 0)
    assert.equal(scoreFor(2), 1)
    assert.equal(scoreFor(9), 4)
    assert.equal(scoreFor(10), 5)
    assert.equal(scoreFor(999), 5)
    assert.equal(scoreFor(-8), 0)
    assert.equal(scoreFor(Number.NaN), 0)
    assert.equal(scoreFor('20'), 0)
  })

  it('never throws or produces non-finite scores on malformed entry fields', () => {
    const hostile = {
      id: null,
      dimension: 42,
      severity: [],
      pattern: { toString: () => 'null guard' },
      description: undefined,
      findingSummary: 7,
      verifiedFix: null,
      files: 'src/a.ts',
      tags: { length: 2 },
      hitCount: Number.POSITIVE_INFINITY,
    } as unknown as ExperienceEntry
    const scored = scoreExperienceMatch(hostile, finding())
    assert.equal(Number.isFinite(scored.score), true)
    assert.ok(scored.score >= 0 && scored.score <= 100)
    assert.equal(Number.isInteger(scored.score), true)
  })
})

describe('matchExperiences', () => {
  it('ranks matches by score, finding order, hit count and id', () => {
    const entries = [
      entry({ id: 'b-weak', files: ['src/a.ts'], hitCount: 1 }),
      entry({ id: 'a-strong', files: ['src/a.ts'], hitCount: 5 }),
      entry({ id: 'c-other', dimension: 'security', files: [], tags: [], hitCount: 0, pattern: 'x', description: 'y', findingSummary: '', verifiedFix: '' }),
    ]
    const matches = matchExperiences(entries, [finding()], { perFinding: 10 })
    assert.ok(matches.length >= 2)
    assert.equal(matches[0]!.entry.id, 'a-strong', 'higher hit count breaks a score tie')
    assert.equal(matches[0]!.findingIndex, 0)
    assert.ok(matches[0]!.score >= matches[1]!.score)
    assert.equal(matches[0]!.entry.id, matches[0]!.entry.id)
  })

  it('keeps at most perFinding entries per finding, then caps at limit', () => {
    const entries = Array.from({ length: 12 }, (_, i) =>
      entry({ id: `exp-${String(i).padStart(2, '0')}`, files: ['src/a.ts'], hitCount: i + 1 }),
    )
    const oneFinding = matchExperiences(entries, [finding()], { perFinding: 4, limit: 100 })
    assert.equal(oneFinding.length, 4)
    assert.equal(new Set(oneFinding.map((m) => m.entry.id)).size, 4)

    const twoFindings = matchExperiences(entries, [finding(), finding({ file: 'src/b.ts', text: 'unrelated words only' })], { perFinding: 3, limit: 2 })
    assert.equal(twoFindings.length, 2)
    assert.ok(twoFindings.every((m) => m.findingIndex === 0), 'the second finding matches only weakly; limit keeps the best')
  })

  it('honours minScore and treats limit/perFinding 0 as "return none"', () => {
    const entries = [entry({ hitCount: 1 })]
    // 35 dimension + 25 exact file + 10 severity + 24 text (3 terms + phrase)
    // = 94; the single hit and unmatched tag contribute nothing.
    assert.equal(scoreExperienceMatch(entries[0]!, finding()).score, 94)
    assert.equal(matchExperiences(entries, [finding()], { minScore: 94 }).length, 1)
    assert.deepEqual(matchExperiences(entries, [finding()], { minScore: 95 }), [])
    assert.deepEqual(matchExperiences(entries, [finding()], { minScore: 101 }), [])
    assert.deepEqual(matchExperiences(entries, [finding()], { limit: 0 }), [])
    assert.deepEqual(matchExperiences(entries, [finding()], { perFinding: 0 }), [])
  })

  it('clamps and falls back on hostile option values', () => {
    const entries = [entry()]
    const baseline = matchExperiences(entries, [finding()])
    for (const options of [
      { limit: Number.NaN, perFinding: Number.POSITIVE_INFINITY, minScore: Number.NaN },
      { limit: '5' as unknown as number, perFinding: 'x' as unknown as number, minScore: 'y' as unknown as number },
      { limit: -1, perFinding: -1, minScore: -1 },
    ]) {
      const results = matchExperiences(entries, [finding()], options)
      for (const m of results) {
        assert.ok(Number.isFinite(m.score))
        assert.ok(m.score >= 0 && m.score <= 100)
      }
    }
    // Negative bounds clamp to the minimum (0 matches), never crash.
    assert.deepEqual(matchExperiences(entries, [finding()], { limit: -1 }), [])
    assert.deepEqual(matchExperiences(entries, [finding()], { perFinding: -1 }), [])
    // NaN strings fall back to defaults → same ranking as no options.
    assert.deepEqual(
      matchExperiences(entries, [finding()], { limit: Number.NaN, perFinding: Number.NaN, minScore: Number.NaN }),
      baseline,
    )
  })

  it('caps limit at 100 and perFinding at 10', () => {
    const entries = Array.from({ length: 130 }, (_, i) => entry({ id: `exp-${String(i).padStart(3, '0')}`, hitCount: i + 1 }))
    const findings = Array.from({ length: 15 }, (_, i) => finding({ file: `src/a.ts`, text: `missing null guard variant ${i}` }))
    const capped = matchExperiences(entries, findings, { limit: 10_000, perFinding: 999 })
    assert.equal(capped.length, 100)

    const perFinding = matchExperiences(entries, findings, { limit: 100, perFinding: 999 })
    const byFinding = new Map<number, number>()
    for (const m of perFinding) byFinding.set(m.findingIndex, (byFinding.get(m.findingIndex) ?? 0) + 1)
    for (const count of byFinding.values()) assert.ok(count <= 10)
  })

  it('skips malformed entries/findings and returns [] for empty inputs', () => {
    const entries = [
      null,
      undefined,
      'nope',
      [],
      {},
      { id: 'blank', dimension: '', pattern: '  ', description: '' },
      entry({ id: 'real' }),
    ] as unknown as ExperienceEntry[]
    const matches = matchExperiences(entries, [finding(), null as unknown as ExperienceFinding])
    assert.equal(matches.length, 1)
    assert.equal(matches[0]!.entry.id, 'real')
    assert.equal(matches[0]!.findingIndex, 0)
    assert.deepEqual(matchExperiences([], [finding()]), [])
    assert.deepEqual(matchExperiences([entry()], []), [])
  })

  it('is deterministic for identical inputs', () => {
    const entries = [
      entry({ id: 'tie-b', hitCount: 2 }),
      entry({ id: 'tie-a', hitCount: 2 }),
      entry({ id: 'tie-c', hitCount: 2 }),
    ]
    const findings = [finding(), finding({ text: 'missing null guard again' })]
    const first = matchExperiences(entries, findings, { perFinding: 5 })
    const second = matchExperiences(entries, findings, { perFinding: 5 })
    assert.deepEqual(first, second)
    assert.deepEqual(first.map((m) => m.entry.id), ['tie-a', 'tie-b', 'tie-c', 'tie-a', 'tie-b', 'tie-c'])
  })

  it('preserves the reason order aligned with matchedFields', () => {
    const scored = scoreExperienceMatch(entry(), finding())
    assert.equal(scored.reasons.length, scored.matchedFields.length)
    assert.deepEqual(scored.matchedFields.slice(0, 3), ['dimension', 'file', 'severity'])
    assert.match(scored.reasons[0]!, /^dimension:/)
    assert.match(scored.reasons[1]!, /^file:/)
  })
})
