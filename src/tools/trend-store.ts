/**
 * src/tools/trend-store.ts — cross-session quality trend archive.
 *
 * `iterate_transcript capture` has always overwritten `.iterate/transcript.json`,
 * so the observatory could only ever show ONE run. A project that fell from
 * gate score 92 to 61 looked exactly as healthy as one that improved, because
 * the previous run was gone by the time the next capture landed.
 *
 * This store keeps one point per dsh session in `.iterate/runs.json` and
 * upserts it by `runId` (`session:<id>` whenever the host exposes a session).
 * Reads are normalized through the pure `trend-model` module; writes take the
 * shared `.iterate/trend` advisory lock and go through the atomic writer, so a
 * concurrent capture cannot lose the other run. A corrupt archive is copied to
 * `runs.corrupt-<timestamp>.json` before the next write instead of being
 * silently destroyed.
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { writeJsonAtomic } from '../atomic-fs.ts'
import { withProjectLock } from '../file-lock.ts'
import { iterateDir, trendArchiveBackupPath, trendArchivePath } from '../paths.ts'
import {
  MAX_TREND_RUNS,
  TREND_RUN_SCHEMA,
  TREND_SCHEMA,
  computeTrendSummary,
  legacyRunId,
  normalizeTrendRuns,
  trendTimeOf,
  type TrendDimension,
  type TrendRunPoint,
  type TrendSummary,
} from '../trend-model.ts'
import type { QualityGateSnapshot, TranscriptManifest } from '../types.ts'

/** On-disk archive envelope. */
export interface TrendArchiveFile {
  schema: typeof TREND_SCHEMA
  version: 1
  updatedAt: string
  runs: TrendRunPoint[]
}

export interface TrendArchiveRead {
  runs: TrendRunPoint[]
  /** True when the file existed but could not be parsed as an archive. */
  corrupt: boolean
  /** Present when the read itself failed (permissions, I/O). */
  error?: string
}

export interface TrendRecordResult {
  point: TrendRunPoint
  /** A new run identity entered the archive. */
  added: boolean
  /** An existing run identity was replaced. */
  replaced: boolean
  count: number
  /** Oldest points evicted to keep the archive bounded. */
  dropped: number
}

export interface TrendRemoveResult {
  removed: boolean
  count: number
}

export interface TrendClearResult {
  existed: boolean
  removed: number
}

/** Extract a dsh session id from the opaque session object (best effort). */
export function sessionIdOfSession(session: unknown): string | null {
  if (!session || typeof session !== 'object') return null
  const candidates: unknown[] = []
  try {
    const s = session as Record<string, unknown>
    candidates.push(s.id, s.sessionId, s.header, s.session)
  } catch {
    return null
  }
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate) return candidate
    if (candidate && typeof candidate === 'object') {
      try {
        const row = candidate as Record<string, unknown>
        if (typeof row.id === 'string' && row.id) return row.id
        if (typeof row.sessionId === 'string' && row.sessionId) return row.sessionId
      } catch {
        // hostile getter — keep probing the next candidate
      }
    }
  }
  return null
}

/** Read the archive without mutating it. Corrupt JSON is reported, not thrown. */
export function readTrendArchive(projectRoot: string): TrendArchiveRead {
  const file = trendArchivePath(projectRoot)
  if (!existsSync(file)) return { runs: [], corrupt: false }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf-8')) as unknown
    return { runs: normalizeTrendRuns(parsed), corrupt: false }
  } catch (err) {
    return {
      runs: [],
      corrupt: true,
      error: `unable to read ${file}: ${err instanceof Error ? err.message : String(err)}`,
    }
  }
}

/** Compute the normalized trend summary from the on-disk archive. */
export function readTrendSummary(projectRoot: string, limit = 20): TrendSummary {
  return computeTrendSummary(readTrendArchive(projectRoot).runs, { limit })
}

function numberOrNull(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : null
}

/** Count manifest findings by severity (unknown severities count as low). */
function manifestFindingCounts(findings: unknown): TrendRunPoint['findings'] {
  const counts = { total: 0, critical: 0, high: 0, medium: 0, low: 0 }
  if (!Array.isArray(findings)) return counts
  for (const raw of findings) {
    if (!raw || typeof raw !== 'object') continue
    const severity = (raw as { severity?: unknown }).severity
    counts.total += 1
    if (severity === 'critical') counts.critical += 1
    else if (severity === 'high') counts.high += 1
    else if (severity === 'medium') counts.medium += 1
    else counts.low += 1
  }
  return counts
}

/** Derive a gate-shaped view from the transcript when no gate file exists. */
function gateFromManifest(manifest: TranscriptManifest): {
  status: 'pass' | 'fail' | 'pending' | null
  score: number | null
  verificationPassRate: number | null
  dimensions: TrendDimension[]
} {
  const findings = Array.isArray(manifest.findings) ? manifest.findings : []
  const stats = new Map<string, { score: number; status: 'pass' | 'warn' | 'fail' }>()
  for (const raw of findings) {
    if (!raw || typeof raw !== 'object') continue
    const f = raw as { dimension?: unknown; severity?: unknown }
    const dimension = typeof f.dimension === 'string' && f.dimension ? f.dimension : 'review'
    const current = stats.get(dimension) ?? { score: 100, status: 'pass' as const }
    const severity = f.severity
    const penalty = severity === 'critical' ? 30 : severity === 'high' ? 15 : severity === 'medium' ? 5 : 1
    const score = Math.max(0, current.score - penalty)
    const status: 'pass' | 'warn' | 'fail' =
      severity === 'critical' || score < 50 ? 'fail' : score < 80 ? 'warn' : 'pass'
    stats.set(dimension, { score, status })
  }
  const validations = Array.isArray(manifest.validations)
    ? manifest.validations.filter((v) => v && typeof v.exitCode === 'number')
    : []
  const totalChecks = validations.length
  const passedChecks = validations.filter((v) => v.exitCode === 0).length
  const verificationPassRate =
    totalChecks > 0 ? Math.round((passedChecks / totalChecks) * 100) : null
  const dimensions: TrendDimension[] = []
  for (const [dimension, value] of stats) {
    dimensions.push({ dimension, score: value.score, status: value.status, convergenceRate: 0 })
  }
  dimensions.sort((a, b) => a.dimension.localeCompare(b.dimension))
  const critical = findings.some(
    (f) => !!f && typeof f === 'object' && (f as { severity?: unknown }).severity === 'critical',
  )
  const hasFail = dimensions.some((d) => d.status === 'fail')
  const verificationFails = totalChecks > 0 && passedChecks < totalChecks
  const status: 'pass' | 'fail' | 'pending' | null =
    dimensions.length === 0 && totalChecks === 0
      ? null
      : critical || hasFail || verificationFails
        ? 'fail'
        : 'pass'
  const score =
    dimensions.length > 0
      ? Math.round(dimensions.reduce((sum, d) => sum + d.score, 0) / dimensions.length)
      : null
  return { status, score, verificationPassRate, dimensions }
}

/**
 * Build one archived point from a captured manifest + the persisted quality
 * gate. Pure (besides the fallback timestamp), so the capture path and the
 * explicit `iterate_trend record` operation produce identical rows.
 */
export function buildTrendRunPointFromManifest(
  manifest: TranscriptManifest,
  gate: QualityGateSnapshot | null = null,
  opts: { runId?: string | null; sessionId?: string | null; now?: string } = {},
): TrendRunPoint {
  const sessionId = opts.sessionId ?? null
  const runId =
    (typeof opts.runId === 'string' && opts.runId.trim() ? opts.runId.trim() : '') ||
    (typeof manifest.runId === 'string' && manifest.runId.trim() ? manifest.runId.trim() : '') ||
    (sessionId ? `session:${sessionId}` : legacyRunId(manifest.project, manifest.goal, manifest.updatedAt))
  const findings = manifestFindingCounts(manifest.findings)
  const fixedCount = Array.isArray(manifest.fixes)
    ? manifest.fixes.filter((f) => f && f.success !== false).length
    : 0

  const gateSnapshot =
    gate && Array.isArray(gate.dimensions) && (gate.dimensions.length > 0 || gate.totalChecks > 0)
      ? {
          status: gate.overallStatus,
          score: numberOrNull(gate.overallScore, 0, 100),
          verificationPassRate:
            gate.totalChecks > 0 ? numberOrNull(gate.verificationPassRate, 0, 100) : null,
          dimensions: gate.dimensions
            .filter((d) => d && typeof d.dimension === 'string' && d.dimension)
            .map((d) => ({
              dimension: d.dimension.slice(0, 120),
              score: numberOrNull(d.score, 0, 100) ?? 0,
              status: d.status === 'pass' || d.status === 'warn' || d.status === 'fail' ? d.status : 'warn',
              convergenceRate: numberOrNull(d.convergenceRate, 0, 100) ?? 0,
            })),
        }
      : gateFromManifest(manifest)

  const round =
    typeof manifest.round === 'number' && Number.isFinite(manifest.round)
      ? Math.max(0, Math.min(1000, Math.floor(manifest.round)))
      : 0
  const maxRounds =
    typeof manifest.maxRounds === 'number' && Number.isFinite(manifest.maxRounds)
      ? Math.max(0, Math.min(1000, Math.floor(manifest.maxRounds)))
      : 0
  const convergence = Array.isArray(manifest.convergence)
    ? manifest.convergence
        .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0)
        .slice(0, 1000)
        .map((n) => Math.floor(n))
    : []

  return {
    schema: TREND_RUN_SCHEMA,
    runId: runId.slice(0, 200),
    sessionId: sessionId ?? (runId.startsWith('session:') ? runId.slice(8) : null),
    recordedAt:
      typeof manifest.updatedAt === 'string' && manifest.updatedAt
        ? manifest.updatedAt
        : opts.now ?? new Date().toISOString(),
    project: typeof manifest.project === 'string' ? manifest.project.slice(0, 2000) : '',
    goal: typeof manifest.goal === 'string' ? manifest.goal.slice(0, 2000) : '',
    mode: manifest.mode === 'dry-run' || manifest.mode === 'normal' ? manifest.mode : null,
    taskMode: manifest.taskMode === 'code' || manifest.taskMode === 'iterate' ? manifest.taskMode : null,
    round,
    maxRounds,
    active: manifest.active === true,
    stoppedReason:
      typeof manifest.stoppedReason === 'string' && manifest.stoppedReason
        ? manifest.stoppedReason.slice(0, 120)
        : null,
    findings,
    fixedCount,
    gate: gateSnapshot,
    convergence,
  }
}

/** Back up a corrupt archive once (never throws; the write below is primary). */
function backupCorruptArchive(projectRoot: string): void {
  const file = trendArchivePath(projectRoot)
  try {
    if (!existsSync(file)) return
    mkdirSync(iterateDir(projectRoot), { recursive: true })
    copyFileSync(file, trendArchiveBackupPath(projectRoot, new Date().toISOString()))
  } catch {
    // A backup is best-effort; the atomic replace still protects the archive.
  }
}

/**
 * Upsert one point into the archive under the shared `trend` lock.
 *
 * Identity is `runId`. A point older than the one already archived under the
 * same id does not overwrite newer data (a late/duplicate capture is ignored),
 * and the archive is capped at {@link MAX_TREND_RUNS} oldest-first.
 */
export function recordTrendRun(
  projectRoot: string,
  point: TrendRunPoint,
  now: string = new Date().toISOString(),
): TrendRecordResult {
  return withProjectLock(projectRoot, 'trend', () => {
    const read = readTrendArchive(projectRoot)
    if (read.corrupt) backupCorruptArchive(projectRoot)
    const existing = read.runs
    const byId = new Map<string, TrendRunPoint>()
    for (const row of existing) byId.set(row.runId, row)
    const prev = byId.get(point.runId)
    let added = false
    let replaced = false
    if (!prev) {
      byId.set(point.runId, point)
      added = true
    } else if (trendTimeOf(prev.recordedAt) <= trendTimeOf(point.recordedAt)) {
      byId.set(point.runId, point)
      replaced = true
    }
    const ascending = Array.from(byId.values()).sort((a, b) => {
      const ta = trendTimeOf(a.recordedAt)
      const tb = trendTimeOf(b.recordedAt)
      return ta !== tb ? ta - tb : a.runId.localeCompare(b.runId)
    })
    const dropped = Math.max(0, ascending.length - MAX_TREND_RUNS)
    const runs = dropped > 0 ? ascending.slice(dropped) : ascending
    const stored = byId.get(point.runId) ?? point
    const archive: TrendArchiveFile = {
      schema: TREND_SCHEMA,
      version: 1,
      updatedAt: now,
      runs,
    }
    mkdirSync(iterateDir(projectRoot), { recursive: true })
    writeJsonAtomic(trendArchivePath(projectRoot), archive)
    return { point: stored, added, replaced, count: runs.length, dropped }
  })
}

/** Remove one run identity from the archive. */
export function removeTrendRun(projectRoot: string, runId: string): TrendRemoveResult {
  const id = typeof runId === 'string' ? runId.trim() : ''
  if (!id) return { removed: false, count: readTrendArchive(projectRoot).runs.length }
  return withProjectLock(projectRoot, 'trend', () => {
    const read = readTrendArchive(projectRoot)
    const runs = read.runs.filter((r) => r.runId !== id)
    const removed = runs.length !== read.runs.length
    if (!removed) return { removed: false, count: read.runs.length }
    if (read.corrupt) backupCorruptArchive(projectRoot)
    const archive: TrendArchiveFile = {
      schema: TREND_SCHEMA,
      version: 1,
      updatedAt: new Date().toISOString(),
      runs,
    }
    writeJsonAtomic(trendArchivePath(projectRoot), archive)
    return { removed: true, count: runs.length }
  })
}

/** Clear the whole archive (the next capture starts a fresh history). */
export function clearTrendArchive(projectRoot: string): TrendClearResult {
  return withProjectLock(projectRoot, 'trend', () => {
    const file = trendArchivePath(projectRoot)
    const existed = existsSync(file)
    const count = existed ? readTrendArchive(projectRoot).runs.length : 0
    if (existed) {
      try {
        rmSync(file, { force: true })
      } catch {
        // A failed removal must surface to the caller, not look like success.
        throw new Error(`unable to remove ${file}`)
      }
    }
    return { existed, removed: count }
  })
}
