import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  MAX_TREND_RUNS,
  TREND_RUN_SCHEMA,
  TREND_SCHEMA,
  TREND_SERIES_LIMIT,
  computeTrendSummary,
  isRegression,
  legacyRunId,
  normalizeTrendRunPoint,
  normalizeTrendRuns,
  normalizeTrendSummary,
  renderTrendMarkdown,
  stableHash,
  trendMetricLabel,
  trendTimeOf,
} from '../src/trend-model.ts'

// ─── Fixtures ────────────────────────────────────────────────────────────────

function point(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    runId: 'session:a',
    sessionId: 'a',
    recordedAt: '2026-01-01T00:00:00.000Z',
    project: '/srv/proj',
    goal: 'ship it',
    mode: 'normal',
    taskMode: 'iterate',
    round: 2,
    maxRounds: 3,
    active: false,
    stoppedReason: 'converged',
    findings: { total: 3, critical: 1, high: 1, medium: 1, low: 0 },
    fixedCount: 2,
    gate: {
      status: 'pass',
      score: 88,
      verificationPassRate: 100,
      dimensions: [
        { dimension: 'correctness', score: 95, status: 'pass', convergenceRate: 100 },
        { dimension: 'security', score: 78, status: 'warn', convergenceRate: 50 },
      ],
    },
    convergence: [3, 0],
    ...overrides,
  }
}

function run(
  id: string,
  day: number,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return point({
    runId: `session:${id}`,
    sessionId: id,
    recordedAt: `2026-01-${String(day).padStart(2, '0')}T00:00:00.000Z`,
    ...overrides,
  })
}

// ─── Normalization ──────────────────────────────────────────────────────────

describe('normalizeTrendRunPoint', () => {
  it('rejects rows with no usable identity or timestamp', () => {
    assert.equal(normalizeTrendRunPoint(null), null)
    assert.equal(normalizeTrendRunPoint('nope'), null)
    assert.equal(normalizeTrendRunPoint({ recordedAt: '2026-01-01T00:00:00.000Z' }), null)
    assert.equal(normalizeTrendRunPoint({ runId: 'session:a' }), null)
    assert.equal(normalizeTrendRunPoint({ runId: '   ', recordedAt: 'x' }), null)
  })

  it('derives the run identity from a session id when runId is absent', () => {
    const normalized = normalizeTrendRunPoint({
      sessionId: 'ses_1',
      recordedAt: '2026-01-01T00:00:00.000Z',
    })
    assert.ok(normalized)
    assert.equal(normalized.runId, 'session:ses_1')
    assert.equal(normalized.sessionId, 'ses_1')
    assert.equal(normalized.schema, TREND_RUN_SCHEMA)
  })

  it('derives the session id from a session-prefixed runId', () => {
    const normalized = normalizeTrendRunPoint({
      runId: 'session:ses_2',
      recordedAt: '2026-01-01T00:00:00.000Z',
    })
    assert.equal(normalized?.sessionId, 'ses_2')
  })

  it('clamps numeric fields and never lets severity counts exceed the total', () => {
    const normalized = normalizeTrendRunPoint(
      point({
        round: -3,
        maxRounds: 5000,
        fixedCount: -1,
        findings: { total: 1, critical: 4, high: 0, medium: 2, low: 0 },
        gate: { status: 'weird', score: 700, verificationPassRate: -20, dimensions: [] },
        convergence: [2, -1, Number.NaN, Number.POSITIVE_INFINITY, 1.9],
      }),
    )
    assert.ok(normalized)
    assert.equal(normalized.round, 0)
    assert.equal(normalized.maxRounds, 1000)
    assert.equal(normalized.fixedCount, 0)
    assert.equal(normalized.findings.total, 6, 'total is raised to the severity sum')
    assert.equal(normalized.gate.status, null)
    assert.equal(normalized.gate.score, 100)
    assert.equal(normalized.gate.verificationPassRate, 0)
    assert.deepEqual(normalized.convergence, [2, 1], 'negatives/NaN dropped, fractions floored')
  })

  it('dedupes dimensions and replaces an unknown status with warn', () => {
    const normalized = normalizeTrendRunPoint(
      point({
        gate: {
          status: 'pass',
          score: 80,
          verificationPassRate: 50,
          dimensions: [
            { dimension: ' correctness ', score: 90, status: 'pass', convergenceRate: 100 },
            { dimension: 'correctness', score: 10, status: 'fail', convergenceRate: 0 },
            { dimension: '', score: 50, status: 'fail' },
            { dimension: 'security', score: 40, status: 'mystery' },
          ],
        },
      }),
    )
    assert.ok(normalized)
    assert.deepEqual(
      normalized.gate.dimensions.map((d) => [d.dimension, d.score, d.status]),
      [
        ['correctness', 90, 'pass'],
        ['security', 40, 'warn'],
      ],
    )
  })

  it('treats active strictly and accepts only known modes', () => {
    const normalized = normalizeTrendRunPoint(point({ active: 'true', mode: 'turbo', taskMode: 'code' }))
    assert.equal(normalized?.active, false)
    assert.equal(normalized?.mode, null)
    assert.equal(normalized?.taskMode, 'code')
  })
})

describe('normalizeTrendRuns', () => {
  it('accepts an archive envelope or a bare array and sorts oldest → newest', () => {
    const fromEnvelope = normalizeTrendRuns({ runs: [run('b', 2), run('a', 1)] })
    assert.deepEqual(fromEnvelope.map((r) => r.runId), ['session:a', 'session:b'])
    const fromArray = normalizeTrendRuns([run('b', 2), run('a', 1)])
    assert.deepEqual(fromArray.map((r) => r.runId), ['session:a', 'session:b'])
  })

  it('dedupes by runId keeping the newest recordedAt', () => {
    const runs = normalizeTrendRuns([
      run('a', 1, { goal: 'old' }),
      run('a', 3, { goal: 'new' }),
      run('a', 2, { goal: 'middle' }),
      run('b', 1),
    ])
    assert.equal(runs.length, 2)
    assert.equal(runs.find((r) => r.runId === 'session:a')?.goal, 'new')
  })

  it('returns [] for malformed archives instead of throwing', () => {
    assert.deepEqual(normalizeTrendRuns(null), [])
    assert.deepEqual(normalizeTrendRuns({ runs: 'nope' }), [])
    assert.deepEqual(normalizeTrendRuns([null, 4, {}, { runId: 'session:x' }]), [])
  })

  it('breaks timestamp ties deterministically by runId', () => {
    const runs = normalizeTrendRuns([
      run('z', 1, { recordedAt: '2026-01-01T00:00:00.000Z' }),
      run('a', 1, { recordedAt: '2026-01-01T00:00:00.000Z' }),
    ])
    assert.deepEqual(runs.map((r) => r.runId), ['session:a', 'session:z'])
  })
})

// ─── Computation ────────────────────────────────────────────────────────────

describe('isRegression', () => {
  it('knows which direction is worse for each metric', () => {
    assert.equal(isRegression({ metric: 'critical', delta: 1 }), true)
    assert.equal(isRegression({ metric: 'critical', delta: -1 }), false)
    assert.equal(isRegression({ metric: 'findings', delta: 2 }), true)
    assert.equal(isRegression({ metric: 'rounds', delta: 1 }), true)
    assert.equal(isRegression({ metric: 'gateScore', delta: -4 }), true)
    assert.equal(isRegression({ metric: 'gateScore', delta: 4 }), false)
    assert.equal(isRegression({ metric: 'verificationPassRate', delta: -5 }), true)
  })
})

describe('computeTrendSummary', () => {
  const stable = run('stable', 1, {
    gate: {
      status: 'pass',
      score: 92,
      verificationPassRate: 100,
      dimensions: [
        { dimension: 'correctness', score: 100, status: 'pass', convergenceRate: 100 },
        { dimension: 'security', score: 70, status: 'warn', convergenceRate: 50 },
      ],
    },
    round: 4,
    findings: { total: 4, critical: 0, high: 1, medium: 2, low: 1 },
  })
  const regressed = run('regressed', 2, {
    gate: {
      status: 'fail',
      score: 61,
      verificationPassRate: 50,
      dimensions: [
        { dimension: 'correctness', score: 70, status: 'warn', convergenceRate: 20 },
        { dimension: 'security', score: 40, status: 'fail', convergenceRate: 0 },
      ],
    },
    round: 6,
    findings: { total: 8, critical: 2, high: 2, medium: 2, low: 2 },
  })

  it('compares the latest point with the previous one and flags regressions', () => {
    const summary = computeTrendSummary([stable, regressed])
    assert.equal(summary.schema, TREND_SCHEMA)
    assert.equal(summary.count, 2)
    assert.equal(summary.latest?.runId, 'session:regressed')
    assert.equal(summary.previous?.runId, 'session:stable')
    assert.deepEqual(
      summary.deltas.map((d) => [d.metric, d.delta]),
      [
        ['gateScore', -31],
        ['verificationPassRate', -50],
        ['critical', 2],
        ['findings', 4],
        ['rounds', 2],
      ],
    )
    assert.deepEqual(summary.regressions.map((d) => d.metric), [
      'gateScore',
      'verificationPassRate',
      'critical',
      'findings',
      'rounds',
    ])
    assert.deepEqual(summary.improvements, [])
    assert.equal(summary.convergenceDirection, 'slower')
    assert.equal(summary.avgRounds, 5)
  })

  it('marks improvements separately and omits unchanged metrics', () => {
    const summary = computeTrendSummary([
      run('a', 1, {
        gate: { status: 'fail', score: 50, verificationPassRate: 20, dimensions: [] },
        findings: { total: 9, critical: 3, high: 3, medium: 2, low: 1 },
        round: 6,
      }),
      run('b', 2, {
        gate: { status: 'pass', score: 90, verificationPassRate: 100, dimensions: [] },
        findings: { total: 2, critical: 0, high: 1, medium: 1, low: 0 },
        round: 4,
      }),
    ])
    assert.deepEqual(
      summary.deltas.map((d) => [d.metric, d.delta]),
      [
        ['gateScore', 40],
        ['verificationPassRate', 80],
        ['critical', -3],
        ['findings', -7],
        ['rounds', -2],
      ],
    )
    assert.deepEqual(summary.regressions, [])
    assert.equal(summary.improvements.length, 5)
    assert.equal(summary.convergenceDirection, 'faster')
  })

  it('counts consecutive non-pass runs for dimensions still failing in the latest point', () => {
    const summary = computeTrendSummary([
      run('a', 1, {
        gate: {
          status: 'pass',
          score: 90,
          verificationPassRate: 100,
          dimensions: [
            { dimension: 'security', score: 70, status: 'warn', convergenceRate: 50 },
            { dimension: 'correctness', score: 100, status: 'pass', convergenceRate: 100 },
          ],
        },
      }),
      run('b', 2, {
        gate: {
          status: 'fail',
          score: 60,
          verificationPassRate: 50,
          dimensions: [
            { dimension: 'security', score: 40, status: 'fail', convergenceRate: 0 },
            { dimension: 'correctness', score: 70, status: 'warn', convergenceRate: 40 },
          ],
        },
      }),
    ])
    assert.deepEqual(
      summary.weakDimensions.map((d) => [d.dimension, d.streak, d.runs]),
      [
        ['security', 2, 2],
        // `correctness` was warn in the newest point but pass in the previous
        // one: the terminating pass point must NOT count toward `runs` (it is
        // "points it was not pass in") — only the one warn point counts.
        ['correctness', 1, 1],
      ],
    )
  })

  it('does not call a dimension sticky when it is absent from the latest run', () => {
    const summary = computeTrendSummary([
      run('a', 1, {
        gate: {
          status: 'fail',
          score: 40,
          verificationPassRate: 0,
          dimensions: [{ dimension: 'security', score: 40, status: 'fail', convergenceRate: 0 }],
        },
      }),
      run('b', 2, {
        gate: {
          status: 'pass',
          score: 95,
          verificationPassRate: 100,
          dimensions: [{ dimension: 'correctness', score: 95, status: 'pass', convergenceRate: 100 }],
        },
      }),
    ])
    assert.deepEqual(summary.weakDimensions, [])
  })

  it('stops counting runs at a pass point (pass is never a failing run)', () => {
    // security: fail, warn, fail, then pass — the newest three are non-pass
    // (runs=3, streak=3); the terminating pass point must not be counted.
    const summary = computeTrendSummary([
      run('a', 1, {
        gate: { status: 'pass', score: 95, verificationPassRate: 100,
          dimensions: [{ dimension: 'security', score: 95, status: 'pass', convergenceRate: 100 }] },
      }),
      run('b', 2, {
        gate: { status: 'fail', score: 40, verificationPassRate: 0,
          dimensions: [{ dimension: 'security', score: 40, status: 'fail', convergenceRate: 0 }] },
      }),
      run('c', 3, {
        gate: { status: 'warn', score: 70, verificationPassRate: 60,
          dimensions: [{ dimension: 'security', score: 70, status: 'warn', convergenceRate: 50 }] },
      }),
      run('d', 4, {
        gate: { status: 'fail', score: 50, verificationPassRate: 40,
          dimensions: [{ dimension: 'security', score: 50, status: 'fail', convergenceRate: 20 }] },
      }),
    ])
    assert.deepEqual(
      summary.weakDimensions.map((d) => [d.dimension, d.streak, d.runs]),
      [['security', 3, 3]],
    )
  })

  it('caps the sparkline series to the newest points, oldest first', () => {
    const runs = Array.from({ length: TREND_SERIES_LIMIT + 4 }, (_, i) =>
      run(`s${i}`, 1, {
        recordedAt: `2026-02-${String(i + 1).padStart(2, '0')}T00:00:00.000Z`,
        gate: { status: 'pass', score: 50 + i, verificationPassRate: null, dimensions: [] },
      }),
    )
    const summary = computeTrendSummary(runs)
    assert.equal(summary.count, runs.length)
    assert.equal(summary.series.runIds.length, TREND_SERIES_LIMIT)
    assert.equal(summary.series.runIds[0], `session:s${runs.length - TREND_SERIES_LIMIT}`)
    assert.equal(summary.series.runIds.at(-1), `session:s${runs.length - 1}`)
    assert.equal(summary.series.gateScores[0], 50 + (runs.length - TREND_SERIES_LIMIT))
  })

  it('honours the output limit while keeping latest/previous correct', () => {
    const runs = Array.from({ length: 8 }, (_, i) =>
      run(`s${i}`, 1, { recordedAt: `2026-03-${String(i + 1).padStart(2, '0')}T00:00:00.000Z` }),
    )
    const summary = computeTrendSummary(runs, { limit: 3 })
    assert.equal(summary.count, 8)
    assert.equal(summary.runs.length, 3)
    assert.deepEqual(summary.runs.map((r) => r.runId), ['session:s7', 'session:s6', 'session:s5'])
    assert.equal(summary.latest?.runId, 'session:s7')
    assert.equal(summary.previous?.runId, 'session:s6')
  })

  it('returns an honest empty summary', () => {
    const summary = computeTrendSummary([])
    assert.equal(summary.count, 0)
    assert.equal(summary.latest, null)
    assert.equal(summary.previous, null)
    assert.deepEqual(summary.deltas, [])
    assert.deepEqual(summary.weakDimensions, [])
    assert.equal(summary.avgRounds, null)
    assert.equal(summary.convergenceDirection, null)
  })

  it('computes avgRounds only from finished runs and clamps the limit', () => {
    const summary = computeTrendSummary(
      [
        run('a', 1, { round: 4, active: false }),
        run('b', 2, { round: 6, active: true }),
        run('c', 3, { round: 0, active: false }),
      ],
      { limit: 999 },
    )
    assert.equal(summary.avgRounds, 4)
    assert.equal(summary.runs.length, 3, 'limit clamps to 50, not 999')
  })
})

describe('normalizeTrendSummary', () => {
  it('recomputes derived fields from the run list instead of trusting them', () => {
    const summary = normalizeTrendSummary({
      schema: TREND_SCHEMA,
      count: 2,
      runs: [run('b', 2, { gate: { status: 'fail', score: 40, dimensions: [] } }), run('a', 1, { gate: { status: 'pass', score: 90, dimensions: [] } })],
      deltas: [],
      regressions: [],
      weakDimensions: [],
      series: { runIds: [], gateScores: [], critical: [], findings: [], verificationPassRates: [] },
    })
    assert.equal(summary.latest?.runId, 'session:b')
    assert.deepEqual(summary.regressions.map((d) => d.metric), ['gateScore'])
    assert.equal(summary.count, 2)
  })

  it('preserves a declared count larger than the capped run list', () => {
    const summary = normalizeTrendSummary({
      count: 42,
      runs: [run('a', 1)],
    })
    assert.equal(summary.count, 42)
    assert.equal(summary.runs.length, 1)
  })

  it('falls back to a standalone latest point when no run list is present', () => {
    const summary = normalizeTrendSummary({ count: 1, latest: run('a', 1) })
    assert.equal(summary.latest?.runId, 'session:a')
    assert.equal(summary.count, 1)
  })

  it('never exceeds MAX_TREND_RUNS for a declared count', () => {
    const summary = normalizeTrendSummary({ count: 99999, runs: [] })
    assert.equal(summary.count, MAX_TREND_RUNS)
  })
})

// ─── Rendering ──────────────────────────────────────────────────────────────

describe('renderTrendMarkdown', () => {
  it('renders a localized empty state', () => {
    const zh = renderTrendMarkdown(computeTrendSummary([]), 'zh')
    assert.match(zh, /^## 跨会话质量趋势/)
    assert.match(zh, /尚无归档运行/)
    const en = renderTrendMarkdown(computeTrendSummary([]), 'en')
    assert.match(en, /^## Cross-session quality trend/)
    assert.match(en, /No archived sessions yet/)
  })

  it('renders latest, deltas, regressions, sticky dimensions and the table', () => {
    const summary = computeTrendSummary([
      run('a', 1, { goal: 'old goal', gate: { status: 'pass', score: 92, verificationPassRate: 100, dimensions: [{ dimension: 'security', score: 70, status: 'warn', convergenceRate: 50 }] } }),
      run('b', 2, { goal: 'new | goal', gate: { status: 'fail', score: 61, verificationPassRate: 50, dimensions: [{ dimension: 'security', score: 40, status: 'fail', convergenceRate: 0 }] } }),
    ])
    const md = renderTrendMarkdown(summary, 'zh')
    assert.match(md, /已归档会话: 2/)
    assert.match(md, /门禁得分 −31/)
    assert.match(md, /\*\*回归\*\*: 门禁得分 −31/)
    assert.match(md, /\*\*顽固维度\*\*: security \(fail, 2×\)/)
    assert.match(md, /收敛速度: 持平/)
    assert.match(md, /new \\\| goal/, 'a pipe in the goal is escaped')
    assert.match(md, /\| 时间 \| 模式 \| 目标 \|/)
  })

  it('renders the English table and explains the missing comparison', () => {
    const summary = computeTrendSummary([run('a', 1)])
    const md = renderTrendMarkdown(summary, 'en')
    assert.match(md, /- Archived sessions: 1/)
    assert.match(md, /Only one archived session; nothing to compare yet/)
    assert.match(md, /\| Time \| Mode \| Goal \|/)
    assert.equal(trendMetricLabel('gateScore', 'en'), 'Gate score')
  })

  it('uses a typographic minus for negative deltas', () => {
    const summary = computeTrendSummary([
      run('a', 1, { gate: { status: 'pass', score: 90, dimensions: [] } }),
      run('b', 2, { gate: { status: 'pass', score: 80, dimensions: [] } }),
    ])
    const md = renderTrendMarkdown(summary, 'zh')
    assert.match(md, /门禁得分 −10/)
    assert.doesNotMatch(md, /门禁得分 -10/)
  })
})

// ─── Identity helpers ───────────────────────────────────────────────────────

describe('identity helpers', () => {
  it('stableHash is deterministic and input-sensitive', () => {
    assert.equal(stableHash('abc'), stableHash('abc'))
    assert.notEqual(stableHash('abc'), stableHash('abd'))
    assert.match(stableHash('abc'), /^[0-9a-z]+$/)
  })

  it('legacyRunId is stable for the same run and differs when the goal changes', () => {
    const a = legacyRunId('/p', 'ship it', '2026-01-01T00:00:00.000Z')
    const b = legacyRunId('/p', 'ship it', '2026-01-01T00:00:00.000Z')
    const c = legacyRunId('/p', 'ship something else', '2026-01-01T00:00:00.000Z')
    assert.equal(a, b)
    assert.notEqual(a, c)
    assert.match(a, /^run:legacy-/)
  })

  it('trendTimeOf parses ISO and degrades to 0', () => {
    assert.equal(trendTimeOf('2026-01-01T00:00:00.000Z'), Date.parse('2026-01-01T00:00:00.000Z'))
    assert.equal(trendTimeOf(''), 0)
    assert.equal(trendTimeOf('not a date'), 0)
    assert.equal(trendTimeOf(42), 0)
  })
})
