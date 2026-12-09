import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  buildTrendRunPointFromManifest,
  clearTrendArchive,
  readTrendArchive,
  readTrendSummary,
  recordTrendRun,
  removeTrendRun,
  sessionIdOfSession,
  type TrendArchiveFile,
} from '../src/tools/trend-store.ts'
import { MAX_TREND_RUNS, TREND_RUN_SCHEMA, type TrendRunPoint } from '../src/trend-model.ts'
import { iterateDir, trendArchivePath } from '../src/paths.ts'
import type { QualityGateSnapshot, TranscriptManifest } from '../src/types.ts'

function manifest(overrides: Partial<TranscriptManifest> = {}): TranscriptManifest {
  return {
    version: 1,
    project: '/srv/proj',
    updatedAt: '2026-01-01T00:00:00.000Z',
    active: false,
    mode: 'normal',
    goal: 'ship it',
    phases: [],
    round: 2,
    maxRounds: 3,
    rounds: [],
    convergence: [3, 1],
    findings: [
      { file: 'src/a.ts', dimension: 'correctness', severity: 'critical', summary: 'boom' },
      { file: 'src/b.ts', dimension: 'security', severity: 'high', summary: 'leak' },
      { file: 'src/c.ts', dimension: 'correctness', severity: 'low', summary: 'nit' },
    ],
    fixes: [
      { id: 'f1', file: 'src/a.ts', round: 1, summary: 'fix', linesAdded: 1, linesRemoved: 0, success: true, timestamp: '2026-01-01T00:00:00.000Z' },
      { id: 'f2', file: 'src/b.ts', round: 1, summary: 'reverted', linesAdded: 0, linesRemoved: 1, success: false, timestamp: '2026-01-01T00:00:01.000Z' },
    ],
    checkpoint: null,
    timeline: [],
    nudge: null,
    approval: { active: false, policy: 'ask' },
    taskMode: 'iterate',
    stoppedReason: 'converged',
    ...overrides,
  }
}

function gate(overrides: Partial<QualityGateSnapshot> = {}): QualityGateSnapshot {
  return {
    timestamp: '2026-01-01T00:00:00.000Z',
    overallStatus: 'pass',
    overallScore: 91,
    dimensions: [
      { dimension: 'correctness', convergenceRate: 100, findingsCount: 1, fixedCount: 1, score: 95, status: 'pass' },
      { dimension: 'security', convergenceRate: 50, findingsCount: 1, fixedCount: 0, score: 70, status: 'warn' },
    ],
    verificationPassRate: 100,
    totalChecks: 2,
    passedChecks: 2,
    failedChecks: 0,
    totalFindings: 2,
    criticalCount: 0,
    highCount: 1,
    mediumCount: 1,
    lowCount: 0,
    ...overrides,
  }
}

function point(overrides: Partial<TrendRunPoint> = {}): TrendRunPoint {
  return {
    schema: TREND_RUN_SCHEMA,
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
    fixedCount: 1,
    gate: { status: 'pass', score: 90, verificationPassRate: 100, dimensions: [] },
    convergence: [3, 1],
    ...overrides,
  }
}

function archive(runs: TrendRunPoint[]): TrendArchiveFile {
  return { schema: 'iterate-trend/1', version: 1, updatedAt: '2026-01-01T00:00:00.000Z', runs }
}

describe('sessionIdOfSession', () => {
  it('reads id, sessionId, header.id and session.id', () => {
    assert.equal(sessionIdOfSession({ id: 'a' }), 'a')
    assert.equal(sessionIdOfSession({ sessionId: 'b' }), 'b')
    assert.equal(sessionIdOfSession({ header: { id: 'c' } }), 'c')
    assert.equal(sessionIdOfSession({ session: { sessionId: 'd' } }), 'd')
  })

  it('returns null for junk, empty ids and hostile getters', () => {
    assert.equal(sessionIdOfSession(null), null)
    assert.equal(sessionIdOfSession('nope'), null)
    assert.equal(sessionIdOfSession({ id: '' }), null)
    assert.equal(sessionIdOfSession({ id: 42 }), null)
    const hostile = {}
    Object.defineProperty(hostile, 'id', { get() { throw new Error('nope') } })
    assert.equal(sessionIdOfSession(hostile), null)
  })
})

describe('buildTrendRunPointFromManifest', () => {
  it('prefers the explicit runId, then the manifest runId, then the session id', () => {
    assert.equal(
      buildTrendRunPointFromManifest(manifest({ runId: 'run:manifest' }), null, {
        runId: 'run:explicit',
        sessionId: 'ses_1',
      }).runId,
      'run:explicit',
    )
    assert.equal(
      buildTrendRunPointFromManifest(manifest({ runId: 'run:manifest' }), null, { sessionId: 'ses_1' }).runId,
      'run:manifest',
    )
    const fromSession = buildTrendRunPointFromManifest(manifest(), null, { sessionId: 'ses_1' })
    assert.equal(fromSession.runId, 'session:ses_1')
    assert.equal(fromSession.sessionId, 'ses_1')
  })

  it('falls back to a deterministic legacy id when there is no identity', () => {
    const a = buildTrendRunPointFromManifest(manifest(), null)
    const b = buildTrendRunPointFromManifest(manifest(), null)
    assert.match(a.runId, /^run:legacy-/)
    assert.equal(a.runId, b.runId)
  })

  it('uses the persisted quality gate when one exists', () => {
    const row = buildTrendRunPointFromManifest(manifest(), gate())
    assert.equal(row.gate.status, 'pass')
    assert.equal(row.gate.score, 91)
    assert.equal(row.gate.verificationPassRate, 100)
    assert.deepEqual(row.gate.dimensions.map((d) => d.dimension), ['correctness', 'security'])
    assert.equal(row.findings.critical, 1)
    assert.equal(row.findings.total, 3)
    assert.equal(row.fixedCount, 1, 'a reverted fix is not counted as fixed')
    assert.equal(row.project, '/srv/proj')
    assert.equal(row.mode, 'normal')
    assert.equal(row.taskMode, 'iterate')
  })

  it('derives a gate from the manifest when no gate file exists', () => {
    const row = buildTrendRunPointFromManifest(manifest(), null)
    assert.equal(row.gate.status, 'fail', 'a critical finding fails the derived gate')
    assert.equal(row.gate.verificationPassRate, null, 'no validations → no rate rather than 0')
    assert.deepEqual(
      row.gate.dimensions.map((d) => [d.dimension, d.score, d.status]),
      [
        ['correctness', 69, 'warn'],
        ['security', 85, 'pass'],
      ],
    )
    assert.equal(row.gate.score, 77)
  })

  it('derives verification pass rate and fail status from validations', () => {
    const row = buildTrendRunPointFromManifest(
      manifest({
        findings: [{ file: 'src/a.ts', dimension: 'correctness', severity: 'low', summary: 'nit' }],
        validations: [
          { round: 1, command: 'npm test', exitCode: 1, allowed: true },
          { round: 1, command: 'npm run lint', exitCode: 0, allowed: true },
        ] as TranscriptManifest['validations'],
      }),
      null,
    )
    assert.equal(row.gate.verificationPassRate, 50)
    assert.equal(row.gate.status, 'fail')
  })

  it('degrades malformed optional fields instead of throwing', () => {
    const row = buildTrendRunPointFromManifest(
      manifest({
        updatedAt: '',
        round: Number.NaN,
        maxRounds: -1,
        findings: 'nope' as unknown as TranscriptManifest['findings'],
        fixes: 'nope' as unknown as TranscriptManifest['fixes'],
        convergence: [1, Number.NaN, -1] as unknown as number[],
        mode: 'turbo' as unknown as TranscriptManifest['mode'],
      }),
      null,
      { now: '2026-04-04T00:00:00.000Z' },
    )
    assert.equal(row.recordedAt, '2026-04-04T00:00:00.000Z')
    assert.equal(row.round, 0)
    assert.equal(row.maxRounds, 0)
    assert.deepEqual(row.findings, { total: 0, critical: 0, high: 0, medium: 0, low: 0 })
    assert.equal(row.fixedCount, 0)
    assert.deepEqual(row.convergence, [1])
    assert.equal(row.mode, null)
    assert.equal(row.gate.status, null)
    assert.equal(row.gate.score, null)
  })
})

describe('trend archive read/write', () => {
  it('reads a missing archive as empty and a corrupt one as corrupt (no throw)', () => {
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-store-'))
    try {
      assert.deepEqual(readTrendArchive(root), { runs: [], corrupt: false })
      mkdirSync(iterateDir(root), { recursive: true })
      writeFileSync(trendArchivePath(root), '{not json', 'utf-8')
      const read = readTrendArchive(root)
      assert.equal(read.corrupt, true)
      assert.deepEqual(read.runs, [])
      assert.match(read.error ?? '', /unable to read/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('adds, replaces by runId, and ignores an older duplicate', () => {
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-store-'))
    try {
      const first = recordTrendRun(root, point(), '2026-01-01T01:00:00.000Z')
      assert.equal(first.added, true)
      assert.equal(first.replaced, false)
      assert.equal(first.count, 1)

      const newer = recordTrendRun(
        root,
        point({ recordedAt: '2026-01-02T00:00:00.000Z', goal: 'newer' }),
        '2026-01-02T01:00:00.000Z',
      )
      assert.equal(newer.added, false)
      assert.equal(newer.replaced, true)
      assert.equal(newer.count, 1)
      assert.equal(newer.point.goal, 'newer')

      const older = recordTrendRun(
        root,
        point({ recordedAt: '2025-12-31T00:00:00.000Z', goal: 'older' }),
        '2026-01-03T00:00:00.000Z',
      )
      assert.equal(older.added, false)
      assert.equal(older.replaced, false)
      assert.equal(older.point.goal, 'newer', 'result reports the stored (newer) point')
      assert.equal(readTrendArchive(root).runs[0]?.goal, 'newer')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('caps the archive oldest-first and reports how many were dropped', () => {
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-store-'))
    try {
      const runs = Array.from({ length: MAX_TREND_RUNS + 5 }, (_, i) =>
        point({
          runId: `session:s${i}`,
          sessionId: `s${i}`,
          recordedAt: `2026-01-01T00:${String(i % 60).padStart(2, '0')}:${String(Math.floor(i / 60)).padStart(2, '0')}.000Z`,
        }),
      ).sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt))
      mkdirSync(iterateDir(root), { recursive: true })
      writeFileSync(trendArchivePath(root), JSON.stringify(archive(runs)), 'utf-8')

      const result = recordTrendRun(
        root,
        point({ runId: 'session:new', sessionId: 'new', recordedAt: '2026-12-31T00:00:00.000Z' }),
      )
      assert.equal(result.count, MAX_TREND_RUNS)
      assert.equal(result.dropped, 6)
      const stored = readTrendArchive(root)
      assert.equal(stored.runs.length, MAX_TREND_RUNS)
      assert.equal(stored.runs.at(-1)?.runId, 'session:new')
      assert.equal(stored.runs.some((r) => r.runId === 'session:s0'), false, 'oldest evicted')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('backs up a corrupt archive before overwriting it', () => {
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-store-'))
    try {
      mkdirSync(iterateDir(root), { recursive: true })
      const file = trendArchivePath(root)
      writeFileSync(file, '{"runs": [', 'utf-8')
      recordTrendRun(root, point())
      const backups = readdirSync(iterateDir(root)).filter((n) => n.startsWith('runs.corrupt-'))
      assert.equal(backups.length, 1)
      assert.equal(readFileSync(join(iterateDir(root), backups[0]!), 'utf-8'), '{"runs": [')
      assert.equal(readTrendArchive(root).corrupt, false)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('removes one run identity and tolerates a missing/blank id', () => {
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-store-'))
    try {
      recordTrendRun(root, point({ runId: 'session:a' }))
      recordTrendRun(root, point({ runId: 'session:b', sessionId: 'b' }))
      assert.deepEqual(removeTrendRun(root, 'session:a'), { removed: true, count: 1 })
      assert.deepEqual(removeTrendRun(root, 'session:a'), { removed: false, count: 1 })
      assert.deepEqual(removeTrendRun(root, '   '), { removed: false, count: 1 })
      assert.deepEqual(removeTrendRun(root, 'session:b'), { removed: true, count: 0 })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('clears the archive and reports what existed', () => {
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-store-'))
    try {
      assert.deepEqual(clearTrendArchive(root), { existed: false, removed: 0 })
      recordTrendRun(root, point())
      assert.deepEqual(clearTrendArchive(root), { existed: true, removed: 1 })
      assert.equal(readTrendArchive(root).runs.length, 0)
      assert.equal(readTrendSummary(root).count, 0)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('computes the summary from the archive newest-first', () => {
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-store-'))
    try {
      recordTrendRun(root, point({ runId: 'session:a', recordedAt: '2026-01-01T00:00:00.000Z' }))
      recordTrendRun(
        root,
        point({ runId: 'session:b', recordedAt: '2026-01-02T00:00:00.000Z', gate: { status: 'fail', score: 50, verificationPassRate: 50, dimensions: [] } }),
      )
      const summary = readTrendSummary(root)
      assert.equal(summary.count, 2)
      assert.equal(summary.latest?.runId, 'session:b')
      assert.equal(summary.previous?.runId, 'session:a')
      assert.deepEqual(summary.regressions.map((d) => d.metric), ['gateScore', 'verificationPassRate'])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
