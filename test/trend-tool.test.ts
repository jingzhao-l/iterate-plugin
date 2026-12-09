import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { clampTrendLimit, registerTrendTool } from '../src/tools/trend.ts'
import {
  buildTrendRunPointFromManifest,
  readTrendArchive,
  recordTrendRun,
} from '../src/tools/trend-store.ts'
import { iterateDir, transcriptPath } from '../src/paths.ts'
import type { TranscriptManifest } from '../src/types.ts'

interface CapturedTool {
  name: string
  isConcurrencySafe: (args: Record<string, unknown>) => boolean
  execute: (args: Record<string, unknown>, exec: unknown) => Promise<Record<string, unknown>>
}

/** Capture the iterate_trend tool's execute so tests can drive it. */
function captureTrendTool(): CapturedTool {
  let def: CapturedTool | null = null
  registerTrendTool({
    tools: { register: (d: never) => { def = d as unknown as CapturedTool } },
  } as never)
  if (!def) throw new Error('iterate_trend was not registered')
  return def
}

const EXEC = { signal: new AbortController().signal }

function manifest(overrides: Partial<TranscriptManifest> = {}): TranscriptManifest {
  return {
    version: 1,
    project: '/srv/proj',
    runId: 'session:one',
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
      { file: 'src/b.ts', dimension: 'security', severity: 'low', summary: 'nit' },
    ],
    fixes: [],
    checkpoint: null,
    timeline: [],
    nudge: null,
    approval: { active: false, policy: 'ask' },
    taskMode: 'iterate',
    stoppedReason: 'converged',
    ...overrides,
  }
}

function writeManifest(root: string, overrides: Partial<TranscriptManifest> = {}): void {
  mkdirSync(iterateDir(root), { recursive: true })
  writeFileSync(transcriptPath(root), JSON.stringify(manifest(overrides)), 'utf-8')
}

describe('clampTrendLimit', () => {
  it('defaults to 20 for missing/non-positive/non-integer values', () => {
    assert.equal(clampTrendLimit(undefined), 20)
    assert.equal(clampTrendLimit(null), 20)
    assert.equal(clampTrendLimit('10'), 20)
    assert.equal(clampTrendLimit(0), 20)
    assert.equal(clampTrendLimit(-3), 20)
    assert.equal(clampTrendLimit(2.5), 20)
  })

  it('clamps to 50', () => {
    assert.equal(clampTrendLimit(1), 1)
    assert.equal(clampTrendLimit(50), 50)
    assert.equal(clampTrendLimit(1000), 50)
  })
})

describe('iterate_trend tool', () => {
  it('registers the expected name and marks list as concurrency-safe', () => {
    const tool = captureTrendTool()
    assert.equal(tool.name, 'iterate_trend')
    assert.equal(tool.isConcurrencySafe({ operation: 'list' }), true)
    assert.equal(tool.isConcurrencySafe({ operation: 'record' }), false)
    assert.equal(tool.isConcurrencySafe({ operation: 'remove' }), false)
    assert.equal(tool.isConcurrencySafe({ operation: 'clear' }), false)
  })

  it('lists an empty archive without fabricating a run', async () => {
    const tool = captureTrendTool()
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-tool-'))
    try {
      const res = await tool.execute({ operation: 'list', path: root }, EXEC)
      assert.equal(res.operation, 'list')
      assert.equal(res.found, false)
      assert.equal(res.count, 0)
      const summary = res.summary as { count: number; latest: unknown }
      assert.equal(summary.count, 0)
      assert.equal(summary.latest, null)
      assert.match(String(res.markdown), /尚无归档运行/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('records the current transcript, then lists it with a summary', async () => {
    const tool = captureTrendTool()
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-tool-'))
    try {
      writeManifest(root)
      const recorded = await tool.execute({ operation: 'record', path: root, lang: 'en' }, EXEC)
      assert.equal(recorded.operation, 'record')
      assert.equal(recorded.found, true)
      assert.equal(recorded.added, true)
      assert.equal(recorded.replaced, false)
      assert.equal(recorded.count, 1)
      assert.equal(recorded.runId, 'session:one')
      assert.match(String(recorded.markdown), /^## Cross-session quality trend/m)

      const listed = await tool.execute({ operation: 'list', path: root }, EXEC)
      assert.equal(listed.found, true)
      assert.equal(listed.count, 1)
      const summary = listed.summary as {
        latest: { runId: string; gate: { status: string; score: number } }
        previous: unknown
      }
      assert.equal(summary.latest.runId, 'session:one')
      assert.equal(summary.latest.gate.status, 'fail')
      assert.equal(summary.previous, null)
      assert.match(String(listed.markdown), /只有一个归档会话，暂无对比/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('re-recording the same identity replaces instead of duplicating', async () => {
    const tool = captureTrendTool()
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-tool-'))
    try {
      writeManifest(root, { goal: 'first' })
      await tool.execute({ operation: 'record', path: root }, EXEC)
      writeManifest(root, { goal: 'second', updatedAt: '2026-01-02T00:00:00.000Z' })
      const second = await tool.execute({ operation: 'record', path: root }, EXEC)
      assert.equal(second.added, false)
      assert.equal(second.replaced, true)
      assert.equal(second.count, 1)
      assert.equal(readTrendArchive(root).runs[0]?.goal, 'second')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('refuses to record when no readable transcript exists', async () => {
    const tool = captureTrendTool()
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-tool-'))
    try {
      const res = await tool.execute({ operation: 'record', path: root }, EXEC)
      assert.equal(res.operation, 'record')
      assert.equal(res.found, false)
      assert.match(String(res.error), /no readable transcript/)
      assert.equal(res.count, 0)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('removes one runId and reports a missing id without writing', async () => {
    const tool = captureTrendTool()
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-tool-'))
    try {
      writeManifest(root)
      await tool.execute({ operation: 'record', path: root }, EXEC)

      const blank = await tool.execute({ operation: 'remove', path: root }, EXEC)
      assert.equal(blank.removed, false)
      assert.match(String(blank.error), /runId is required/)

      const missing = await tool.execute({ operation: 'remove', runId: 'session:nope', path: root }, EXEC)
      assert.equal(missing.removed, false)
      assert.equal(missing.count, 1)

      const removed = await tool.execute({ operation: 'remove', runId: 'session:one', path: root }, EXEC)
      assert.equal(removed.removed, true)
      assert.equal(removed.count, 0)
      assert.equal(readTrendArchive(root).runs.length, 0)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('clears the archive and reports the number removed', async () => {
    const tool = captureTrendTool()
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-tool-'))
    try {
      writeManifest(root)
      await tool.execute({ operation: 'record', path: root }, EXEC)
      const cleared = await tool.execute({ operation: 'clear', path: root }, EXEC)
      assert.equal(cleared.operation, 'clear')
      assert.equal(cleared.existed, true)
      assert.equal(cleared.dropped, 1)
      assert.equal(cleared.count, 0)
      assert.equal((cleared.summary as { count: number }).count, 0)
      assert.equal(readTrendArchive(root).runs.length, 0)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('honours the output limit without losing the true count', async () => {
    const tool = captureTrendTool()
    const root = mkdtempSync(join(tmpdir(), 'iterate-trend-tool-'))
    try {
      mkdirSync(iterateDir(root), { recursive: true })
      for (let i = 0; i < 5; i += 1) {
        const row = buildTrendRunPointFromManifest(
          manifest({
            runId: `session:s${i}`,
            updatedAt: `2026-01-0${i + 1}T00:00:00.000Z`,
          }),
        )
        recordTrendRun(root, row)
      }
      const res = await tool.execute({ operation: 'list', path: root, limit: 2 }, EXEC)
      assert.equal(res.count, 5)
      const summary = res.summary as { count: number; runs: unknown[] }
      assert.equal(summary.count, 5)
      assert.equal(summary.runs.length, 2)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('returns a structured error instead of throwing for an unusable project root', async () => {
    const tool = captureTrendTool()
    const res = await tool.execute({ operation: 'list', path: '/' }, EXEC)
    assert.equal(res.operation, 'list')
    assert.equal(typeof res.error, 'string')
    assert.match(String(res.error), /root/i)
  })
})
