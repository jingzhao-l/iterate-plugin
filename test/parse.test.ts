import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  SEVERITY_ORDER,
  SEVERITY_LABEL,
  SEVERITY_COLOR,
  isReviewReport,
  isTranscriptManifest,
  findReportInObject,
  scanSessionForReport,
  isRunSummary,
  findRunSummaryInObject,
  scanSessionForRunSummary,
  extractVerdict,
  normalizeReport,
  computeConvergenceProgress,
  getCurrentRound,
  getTotalRounds,
  severityStats,
  groupByDimension,
  buildTriageState,
  hashReport,
  toKnownIntentionalYaml,
  buildApplyInstruction,
  buildRemoveInstruction,
  buildClearInstruction,
  buildTriageExport,
  buildValidationApplyInstruction,
  collectIgnoredEntries,
  normalizeFindingFilter,
  findingMatches,
  filterFindings,
  filterFindingsWithIndices,
  buildFilterOptions,
  countVerdicts,
  batchSetVerdict,
  setAllVerdicts,
  buildRoundHistory,
  buildFindingTrend,
  computeTrendMetrics,
  trendMax,
  buildCompletionSummary,
  buildConfigEditGuide,
  buildConfigEditInstruction,
  keyToVerdict,
  allVerdictKeys,
  RUNTIME_ARTIFACTS,
  buildRuntimeStatusGuide,
  scanSessionForResume,
  countSessionImages,
  scanSessionForTranscript,
  normalizeTranscript,
  scanSessionForQualityGate,
  scanSessionForExperienceBank,
  scanSessionForExperienceMatch,
  isExperienceMatchResult,
  normalizeExperienceMatchResult,
  normalizeExperienceEntry,
  scanSessionForDefenseEvents,
  scanSessionForPreflight,
  normalizePreflightReport,
  isPreflightReport,
  filterLiveEntries,
  filterTimelineEntries,
  serializeObservatoryExport,
  latestPhase,
  stoppedReasonLabel,
  TRIAGE_VERDICTS,
  VERDICT_SHORTCUTS,
  isQualityGateSnapshot,
  findFirstInObject,
  latestToolResultNode,
  currentRoundNumber,
  attachLive,
  extractTranscript,
  computeSummaryFromFindings,
  normalizeQualityGateSnapshot,
  normalizeExperienceBankResult,
  normalizeDefenseEventsResult,
  // gap-fix helpers
  START_INSTRUCTION_FULL,
  START_INSTRUCTION_REVIEW_ONLY,
  START_INSTRUCTIONS,
  buildScopedReviewInstruction,
  dashboardRunState,
  composerHintState,
  sessionRunIndicator,
  buildRoundComparison,
  serializeObservatoryExport as serializeExportWithExtras,
  EXPORT_EXTRA_KEYS,
  buildDiskSnapshotInstruction,
  DISK_SNAPSHOT_SOURCES,
  diskEmptyStateText,
  toolCalledInSession,
  buildFixInstruction,
  buildAssignFixesInstruction,
  buildArchitecturalFixInstruction,
  buildCheckpointResumeInstruction,
  buildCheckpointClearInstruction,
  buildQualityGateQueryInstruction,
  buildQualityGateClearInstruction,
  buildQualityGateComputeInstruction,
  deriveQualityGateComputeInput,
  buildRollbackInstruction,
  buildExperienceListInstruction,
  buildExperienceMatchInstruction,
  buildDefenseEventsListInstruction,
  buildTriageReadbackInstruction,
  buildConfigFieldInstruction,
  configFieldByKey,
  CONFIG_EDIT_FIELDS,
  CONFIG_VALUE_PLACEHOLDER,
  normalizeValidations,
  buildConfigReadInstruction,
  isEffectiveConfig,
  scanSessionForConfigRead,
  configValueByPath,
  // v3.20 — evidence viewers
  capEvidenceText,
  capOutputTail,
  renderHunksText,
  parseDiffLines,
  collectSessionValidationOutputs,
  mapValidationOutputsByCommand,
  collectSessionDiffs,
  buildDiffInstruction,
  // v3.23 — cross-session quality trend (F12)
  isTrendSummary,
  isTrendResult,
  extractTrendSummary,
  scanSessionForTrend,
  buildTrendListInstruction,
  buildTrendRecordInstruction,
  buildTrendClearInstruction,
  buildTrendRemoveInstruction,
  // v3.27 — inline tool-call annotations
  findToolCallResultById,
  deriveToolCallAnnotation,
  toolCallAnnotationFromSession,
  toolCallAnnotationFromSessions,
} from '../lib/parse.js'

// ─── Fixtures ────────────────────────────────────────────────────────────────

function makeFinding(overrides: Record<string, unknown> = {}) {
  return {
    dimension: 'correctness',
    file: 'src/app.ts',
    line: 12,
    severity: 'high',
    summary: 'Null deref on optional input',
    failure_scenario: 'undefined input crashes',
    suggested_fix: 'Guard the input',
    is_atomic: true,
    ...overrides,
  }
}

function makeReport() {
  const f1 = makeFinding()
  const f2 = makeFinding({
    dimension: 'security',
    file: 'src/auth.ts',
    severity: 'critical',
    summary: 'Missing auth check',
  })
  return {
    mode: 'dry-run',
    goal: 'Improve code quality',
    dimensions: ['correctness', 'security'],
    maxReviewRounds: 3,
    rounds: [
      { round: 1, findings: [f1] },
      { round: 2, findings: [f2] },
    ],
    findings: [f1, f2],
    convergence: {
      totalRounds: 3,
      findingsByRound: [1, 1, 0],
      converged: true,
      stoppedReason: 'converged',
    },
    summary: {
      totalFindings: 2,
      critical: 1,
      high: 1,
      medium: 0,
      low: 0,
      byDimension: { correctness: 1, security: 1 },
    },
  }
}

// ─── isReviewReport ──────────────────────────────────────────────────────────

describe('isReviewReport', () => {
  it('accepts an object with convergence/findings/rounds', () => {
    assert.equal(isReviewReport(makeReport()), true)
  })

  it('rejects null, non-objects, and partial shapes', () => {
    assert.equal(isReviewReport(null), false)
    assert.equal(isReviewReport('report'), false)
    assert.equal(isReviewReport(42), false)
    assert.equal(isReviewReport({}), false)
    assert.equal(isReviewReport({ convergence: {}, findings: [] }), false)
    assert.equal(isReviewReport({ convergence: {}, findings: [], rounds: [] }), true)
  })

  it('rejects a TranscriptManifest, whose convergence is the count SERIES', () => {
    // Regression: a manifest also carries `convergence`/`rounds`/`findings`,
    // and `typeof [] === 'object'` made the old predicate accept it. The
    // client dashboard then rendered an in-flight run as a degenerate
    // "Round 0 / 0" report strip instead of its running state.
    const manifest = {
      version: 1,
      project: '/srv/proj',
      updatedAt: '2026-10-11T00:00:00.000Z',
      active: true,
      mode: 'normal',
      goal: 'ship it',
      phases: ['review'],
      round: 2,
      maxRounds: 3,
      rounds: [],
      convergence: [3, 0],
      findings: [],
      fixes: [],
    }
    assert.equal(isTranscriptManifest(manifest), true)
    assert.equal(isReviewReport(manifest), false, 'a manifest is never a report')

    // …and the reverse direction stays clean: a real report is not a manifest.
    assert.equal(isTranscriptManifest(makeReport()), false)

    // An empty (pre-round) manifest is the exact state a freshly started run
    // is in — it must not read as "a report with zero findings" either.
    const fresh = { ...manifest, round: 1, convergence: [], phases: [] }
    assert.equal(isReviewReport(fresh), false)
    assert.equal(isTranscriptManifest(fresh), true)
  })
})

// ─── findReportInObject ──────────────────────────────────────────────────────

describe('findReportInObject', () => {
  it('finds a report nested inside tool-call results', () => {
    const report = makeReport()
    const session = { messages: [{ content: 'x' }], latest: { result: { report } } }
    assert.equal(findReportInObject(session), report)
  })

  it('returns null for objects without a report', () => {
    assert.equal(findReportInObject({ a: { b: [1, 2, 3] } }), null)
    assert.equal(findReportInObject(null), null)
    assert.equal(findReportInObject('nope'), null)
  })

  it('handles circular references without infinite recursion', () => {
    const node: Record<string, unknown> = { name: 'root', child: null as unknown }
    node.child = node
    assert.equal(findReportInObject(node), null)
  })

  it('respects maxDepth', () => {
    const report = makeReport()
    const deep = { a: { b: { c: { d: { e: report } } } } }
    assert.equal(findReportInObject(deep, undefined, 2), null)
    assert.equal(findReportInObject(deep, undefined, 10), report)
  })
})

// ─── scanSessionForReport ────────────────────────────────────────────────────

describe('scanSessionForReport', () => {
  it('finds a report in session.toolCalls from the most recent iterate_review call', () => {
    const report = makeReport()
    const session = {
      toolCalls: [
        { tool: 'other', result: { value: 1 } },
        { tool: 'iterate_review', result: { report } },
      ],
    }
    assert.equal(scanSessionForReport(session), report)
  })

  it('returns null when no iterate_review result exists', () => {
    assert.equal(scanSessionForReport({ toolCalls: [{ tool: 'other', result: {} }] }), null)
    assert.equal(scanSessionForReport(null), null)
  })

  it('rejects a junk result.report and keeps scanning deeper in the same result', () => {
    // Regression: an unvalidated `result.report` was returned as-is (feeding
    // normalizeReport) AND shadowed a valid report nested in the same result.
    const deeper = makeReport()
    const session = {
      toolCalls: [
        { tool: 'iterate_review', result: { report: { junk: true }, payload: { review: deeper } } },
      ],
    }
    assert.equal(scanSessionForReport(session), deeper)
  })

  it('returns null when the only result.report is junk', () => {
    const session = {
      toolCalls: [{ tool: 'iterate_review', result: { report: { junk: true } } }],
      messages: [{ tool_calls: [{ function: { name: 'iterate_review', arguments: '{"report":{"junk":true}}' } }] }],
    }
    assert.equal(scanSessionForReport(session), null)
  })

  it('falls back to an OLDER valid call when the newest report is junk', () => {
    const olderValid = makeReport()
    const session = {
      toolCalls: [
        { tool: 'iterate_review', result: { report: olderValid } },
        { tool: 'iterate_review', result: { report: { junk: true } } },
      ],
    }
    assert.equal(scanSessionForReport(session), olderValid)
  })
})

// ─── normalizeReport ─────────────────────────────────────────────────────────

describe('normalizeReport', () => {
  it('fills missing convergence/summary fields from the rounds and findings', () => {
    const minimal = {
      convergence: {},
      rounds: [{ round: 1, findings: [makeFinding()] }],
      findings: [makeFinding()],
    }
    const norm = normalizeReport(minimal)
    const conv = norm.convergence as { totalRounds: number; findingsByRound: number[] }
    const sum = norm.summary as { totalFindings: number; high: number }
    assert.equal(conv.totalRounds, 1)
    assert.deepEqual(conv.findingsByRound, [1])
    assert.equal(sum.totalFindings, 1)
    assert.equal(sum.high, 1)
    assert.equal(norm.mode, 'dry-run')
  })

  it('preserves explicitly provided convergence and summary', () => {
    const report = makeReport()
    const norm = normalizeReport(report)
    const conv = norm.convergence as { totalRounds: number; converged: boolean }
    const sum = norm.summary as { critical: number; byDimension: Record<string, number> }
    assert.equal(conv.totalRounds, 3)
    assert.equal(conv.converged, true)
    assert.equal(sum.critical, 1)
    assert.equal(sum.byDimension.security, 1)
  })

  it('does not mutate the input', () => {
    const report = makeReport()
    const snapshot = JSON.stringify(report)
    normalizeReport(report)
    assert.equal(JSON.stringify(report), snapshot)
  })

  it('does not mutate a partially-populated summary object', () => {
    const report = makeReport()
    report.summary = { totalFindings: 2 } as {
      totalFindings: number
      critical: number
      high: number
      medium: number
      low: number
      byDimension: { correctness: number; security: number }
    } // partial: severity counts missing
    const snapshot = JSON.stringify(report)
    const norm = normalizeReport(report)
    // The input summary object must be left untouched…
    assert.equal(JSON.stringify(report), snapshot)
    // …while the normalized summary still carries the full computed fields.
    const sum = norm.summary as { totalFindings: number; high: number; byDimension: Record<string, number> }
    assert.equal(sum.totalFindings, 2)
    assert.equal(sum.high, 1)
    assert.equal(sum.byDimension.security, 1)
  })

  it('coerces non-array findings / rounds instead of throwing', () => {
    // Regression: `{findings:{a:1},rounds:{}}` (arbitrary session text) threw
    // `findings is not iterable` / `rounds.map is not a function` during render.
    const norm = normalizeReport({
      convergence: { findingsByRound: {} },
      findings: { a: 1 },
      rounds: {},
    })
    assert.deepEqual(norm.findings, [])
    assert.deepEqual(norm.rounds, [])
    const conv = norm.convergence as { totalRounds: number; findingsByRound: number[] }
    assert.equal(conv.totalRounds, 0)
    assert.deepEqual(conv.findingsByRound, []) // derived from the coerced rounds
    const sum = norm.summary as { totalFindings: number; byDimension: Record<string, number> }
    assert.equal(sum.totalFindings, 0)
    // byDimension is a null-prototype map (prototype-pollution guard), so the
    // comparison has to go through a plain-object copy.
    assert.deepEqual({ ...sum.byDimension }, {})
    // Junk scalar shapes must degrade the same way.
    const scalars = normalizeReport({ convergence: {}, findings: 'junk', rounds: 42 })
    assert.deepEqual(scalars.findings, [])
    assert.deepEqual(scalars.rounds, [])
  })

  it('derives stoppedReason only for FINISHED runs (in-progress stays null)', () => {
    // Regression: an in-progress run (1 of 5 rounds) was stamped 'converged'.
    const inProgress = normalizeReport({
      convergence: { totalRounds: 5 },
      rounds: [{ round: 1, findings: [] }],
      findings: [],
    })
    const inConv = inProgress.convergence as { stoppedReason: string | null }
    assert.equal(inConv.stoppedReason, null)

    const finished = normalizeReport({
      convergence: { totalRounds: 2 },
      rounds: [{ round: 1, findings: [] }, { round: 2, findings: [] }],
      findings: [],
    })
    assert.equal((finished.convergence as { stoppedReason: string | null }).stoppedReason, 'max_rounds_reached')

    const convergedEarly = normalizeReport({
      convergence: { totalRounds: 5, converged: true },
      rounds: [{ round: 1, findings: [] }],
      findings: [],
    })
    assert.equal((convergedEarly.convergence as { stoppedReason: string | null }).stoppedReason, 'converged')

    const explicit = normalizeReport({
      convergence: { totalRounds: 5, stoppedReason: 'aborted_by_validation' },
      rounds: [{ round: 1, findings: [] }],
      findings: [],
    })
    assert.equal((explicit.convergence as { stoppedReason: string | null }).stoppedReason, 'aborted_by_validation')

    // A junk (non-string) explicit reason must not survive either.
    const junkReason = normalizeReport({
      convergence: { totalRounds: 5, stoppedReason: 42 },
      rounds: [{ round: 1, findings: [] }],
      findings: [],
    })
    assert.equal((junkReason.convergence as { stoppedReason: string | null }).stoppedReason, null)
  })
})

// ─── Convergence helpers ─────────────────────────────────────────────────────

describe('convergence helpers', () => {
  it('computes progress, current round, and total rounds', () => {
    const report = makeReport()
    assert.equal(getCurrentRound(report), 2)
    assert.equal(getTotalRounds(report), 3)
    assert.equal(computeConvergenceProgress(report), Math.round((2 / 3) * 100))
  })

  it('clamps progress to 100', () => {
    const report = normalizeReport({
      convergence: { totalRounds: 1 },
      rounds: [{ round: 1, findings: [] }],
      findings: [],
    })
    assert.equal(computeConvergenceProgress(report), 100)
  })

  it('returns 0 (not NaN) when total rounds is missing or 0', () => {
    const empty = normalizeReport({ convergence: {}, rounds: [], findings: [] })
    assert.equal(computeConvergenceProgress(empty), 0)
    const zero = normalizeReport({ convergence: { totalRounds: 0 }, rounds: [], findings: [] })
    assert.equal(computeConvergenceProgress(zero), 0)
    assert.ok(Number.isFinite(computeConvergenceProgress(empty)))
  })

  it('reads the actual round number from a normal-mode single-round report', () => {
    // Normal-mode aggregates ship ONLY the live round: rounds.length is 1, but
    // the run may be on round 3. The round number must win over array length.
    const report = normalizeReport({
      convergence: { totalRounds: 5, findingsByRound: [4, 3, 2] },
      rounds: [{ round: 3, findings: [{ dimension: 'x' }] }],
      findings: [],
    })
    assert.equal(getCurrentRound(report), 3)
    assert.equal(computeConvergenceProgress(report), Math.round((3 / 5) * 100))
  })

  it('uses the highest round number when a cumulative report has gaps', () => {
    const report = normalizeReport({
      convergence: { totalRounds: 5 },
      rounds: [{ round: 1, findings: [] }, { round: 3, findings: [] }],
      findings: [],
    })
    assert.equal(getCurrentRound(report), 3)
    assert.equal(computeConvergenceProgress(report), Math.round((3 / 5) * 100))
  })

  it('falls back to array length when round numbers are missing', () => {
    const report = normalizeReport({
      convergence: { totalRounds: 5 },
      rounds: [{ findings: [] }, { findings: [] }],
      findings: [],
    })
    assert.equal(getCurrentRound(report), 2)
    assert.equal(computeConvergenceProgress(report), Math.round((2 / 5) * 100))
  })

  it('tolerates non-array rounds / findings on a RAW (un-normalized) report', () => {
    // Regression: `rounds: {}` made computeConvergenceProgress throw
    // `report.rounds is not iterable` when a raw scan result reached render.
    const raw = { convergence: { totalRounds: 5 }, rounds: {}, findings: {} }
    assert.equal(computeConvergenceProgress(raw), 0)
    assert.equal(getCurrentRound(raw), 0)
    assert.equal(computeConvergenceProgress(normalizeReport(raw)), 0)
    // Junk scalar shapes degrade to the same empty state.
    assert.equal(getCurrentRound({ rounds: 'nope' }), 0)
    assert.equal(getCurrentRound({}), 0)
  })
})

// ─── severityStats / groupByDimension ────────────────────────────────────────

describe('severityStats / groupByDimension', () => {
  it('counts findings by severity', () => {
    const stats = severityStats(makeReport())
    assert.deepEqual(stats, { critical: 1, high: 1, medium: 0, low: 0 })
  })

  it('groups findings by dimension', () => {
    const groups = groupByDimension(makeReport())
    assert.equal(groups.correctness?.length, 1)
    assert.equal(groups.security?.length, 1)
  })

  it('skips null / non-object findings instead of crashing', () => {
    const report = { findings: [null, 42, 'x', { severity: 'high', dimension: 'correctness' }] }
    assert.deepEqual(severityStats(report), { critical: 0, high: 1, medium: 0, low: 0 })
    assert.deepEqual({ ...groupByDimension(report) }, { correctness: [{ severity: 'high', dimension: 'correctness' }] })
  })

  it('buildRoundHistory tolerates a null round element', () => {
    const history = buildRoundHistory({ rounds: [null, { round: 2, findings: [] }] })
    assert.deepEqual(history, [
      { round: 0, count: 0, critical: 0, high: 0, medium: 0, low: 0 },
      { round: 2, count: 0, critical: 0, high: 0, medium: 0, low: 0 },
    ])
  })

  it('tolerates a non-array findings value instead of throwing', () => {
    // Regression: `findings: {}` threw `findings is not iterable` in both.
    const report = { findings: {} }
    assert.deepEqual(severityStats(report), { critical: 0, high: 0, medium: 0, low: 0 })
    assert.deepEqual({ ...groupByDimension(report) }, {})
    // …and in the summary / triage / hash consumers of the same field.
    assert.equal(computeSummaryFromFindings([] as unknown as Record<string, unknown>[]).totalFindings, 0)
  })
})

// ─── buildTriageState / hashReport ───────────────────────────────────────────

describe('buildTriageState / hashReport', () => {
  it('initializes every finding to keep', () => {
    const report = makeReport()
    assert.deepEqual(buildTriageState(report), { '0': 'keep', '1': 'keep' } as Record<string, 'keep' | 'skip' | 'ignore'>)
  })

  it('produces a deterministic hash', () => {
    const report = makeReport()
    assert.equal(hashReport(report), hashReport(makeReport()))
    assert.ok(hashReport(report).startsWith('iterate-triage-'))
  })

  it('tolerates a non-array findings value', () => {
    // Regression: `findings: {}` must not throw in the triage-state builders.
    assert.deepEqual(buildTriageState({ findings: {} }), {})
    assert.ok(hashReport({ mode: 'dry-run', findings: {} }).startsWith('iterate-triage-'))
    // A string findings value must never fabricate index keys from its length.
    assert.deepEqual(buildTriageState({ findings: 'ab' }), {})
  })
})

// ─── toKnownIntentionalYaml / buildApplyInstruction / collectIgnoredEntries ──

describe('triage serialization helpers', () => {
  it('renders entries as known_intentional YAML with optional line', () => {
    const yamlText = toKnownIntentionalYaml([
      { file: 'src/a.ts', line: 5, dimension: 'security', reason: 'test only' },
      { file: 'src/b.ts', dimension: 'style', reason: 'legacy' },
    ])
    assert.match(yamlText, /known_intentional:/)
    assert.match(yamlText, /file: "src\/a.ts"/)
    assert.match(yamlText, /line: 5/)
    assert.match(yamlText, /file: "src\/b.ts"/)
    assert.ok(!yamlText.includes('line: undefined'))
  })

  it('returns empty string for no entries', () => {
    assert.equal(toKnownIntentionalYaml([]), '')
  })

  it('builds an apply instruction that names iterate_triage', () => {
    const text = buildApplyInstruction([
      { file: 'src/a.ts', dimension: 'security', reason: 'r' },
    ])
    assert.match(text, /iterate_triage/)
    assert.match(text, /"operation": "apply"/)
    assert.match(text, /"file": "src\/a.ts"/)
  })

  it('builds a remove instruction that names iterate_triage and omits reason', () => {
    const text = buildRemoveInstruction([
      { file: 'src/a.ts', dimension: 'security' },
    ])
    assert.match(text, /iterate_triage/)
    assert.match(text, /"operation": "remove"/)
    assert.match(text, /"file": "src\/a.ts"/)
    assert.ok(!text.includes('"reason"'), 'reason is not part of the remove identity')
  })

  it('builds a remove instruction with the optional line preserved', () => {
    const text = buildRemoveInstruction([
      { file: 'src/a.ts', line: 7, dimension: 'security' },
    ])
    assert.match(text, /"line": 7/)
  })

  it('returns empty string for a remove instruction with no entries', () => {
    assert.equal(buildRemoveInstruction([]), '')
  })

  it('builds a clear instruction that names iterate_triage clear', () => {
    const text = buildClearInstruction()
    assert.match(text, /iterate_triage/)
    assert.match(text, /"operation": "clear"/)
  })

  it('collects ignored entries from triage state', () => {
    const report = makeReport()
    const state: Record<string, 'keep' | 'skip' | 'ignore'> = { '0': 'keep', '1': 'ignore' }
    const entries = collectIgnoredEntries(state, report.findings)
    assert.equal(entries.length, 1)
    assert.equal(entries[0]!.file, 'src/auth.ts')
    assert.equal(entries[0]!.dimension, 'security')
    assert.equal(entries[0]!.line, 12)
  })

  it('ignores a non-array findings value (never indexes string characters)', () => {
    const state: Record<string, 'keep' | 'skip' | 'ignore'> = { '0': 'ignore' }
    assert.deepEqual(collectIgnoredEntries(state, 'junk' as unknown as Record<string, unknown>[]), [])
    assert.deepEqual(collectIgnoredEntries(state, {} as unknown as Record<string, unknown>[]), [])
  })
})

describe('buildTriageExport', () => {
  it('includes every verdict (keep, skip, ignore) with counts and 1-based rows', () => {
    const findings = [
      { file: 'src/a.ts', line: 12, dimension: 'security', severity: 'high', summary: 'bad input' },
      { file: 'src/b.ts', dimension: 'style', severity: 'low', summary: 'skipped nit' },
      { file: 'src/c.ts', line: 3, dimension: 'correctness', severity: 'medium', summary: 'intentional' },
    ]
    const state: Record<string, 'keep' | 'skip' | 'ignore'> = { '0': 'keep', '1': 'skip', '2': 'ignore' }
    const md = buildTriageExport(state, findings, 'zh')
    assert.match(md, /^# 分诊报告/)
    assert.match(md, /共 3 项：修复 \(keep\) 1 · 跳过 \(skip\) 1 · 已知有意 \(ignore\) 1/)
    assert.match(md, /\| 1 \| 修复 \(keep\) \| src\/a\.ts:12 \| security \| high \| bad input \|/)
    assert.match(md, /\| 2 \| 跳过 \(skip\) \| src\/b\.ts \| style \| low \| skipped nit \|/)
    assert.match(md, /\| 3 \| 已知有意 \(ignore\) \| src\/c\.ts:3 \| correctness \| medium \| intentional \|/)
  })

  it('localizes the report headers and verdicts to English', () => {
    const md = buildTriageExport(
      { '0': 'skip' },
      [{ file: 'src/a.ts', line: 1, dimension: 'security', severity: 'high', summary: 'later' }],
      'en',
    )
    assert.match(md, /^# Triage report/)
    assert.match(md, /Total 1: fix \(keep\) 0 · skip \(skip\) 1 · known intentional \(ignore\) 0/)
    assert.match(md, /\| 1 \| skip \(skip\) \| src\/a\.ts:1 \| security \| high \| later \|/)
  })

  it('escapes pipes and newlines so the Markdown table cannot break', () => {
    const md = buildTriageExport(
      { '0': 'skip' },
      [{ file: 'src/a|b.ts', dimension: 'security', summary: 'line one\nline | two' }],
    )
    assert.match(md, /src\/a\\\|b\.ts/)
    assert.match(md, /line one line \\\| two/)
    assert.equal(md.split('\n').filter((l) => l.startsWith('| 1 |')).length, 1)
  })

  it('returns an empty string when there are no findings', () => {
    assert.equal(buildTriageExport({}, []), '')
    assert.equal(buildTriageExport({}, 'junk' as unknown as Record<string, unknown>[]), '')
  })

  it('degrades malformed state/findings safely (invalid verdict defaults to keep)', () => {
    const mdZh = buildTriageExport(
      { '0': 'bogus' as 'keep' } as unknown as Record<string, 'keep' | 'skip' | 'ignore'>,
      [null as unknown as Record<string, unknown>, { file: 'src/x.ts' }],
    )
    assert.match(mdZh, /共 2 项：修复 \(keep\) 2/)
    assert.match(mdZh, /\| 1 \| 修复 \(keep\) \| \? \| — \| low \| — \|/)
    const mdBad = buildTriageExport('junk' as unknown as Record<string, 'keep'>, [{}])
    assert.match(mdBad, /修复 \(keep\) 1/)
  })
})

// ─── Constants ───────────────────────────────────────────────────────────────

describe('constants', () => {
  it('defines a consistent severity taxonomy', () => {
    assert.deepEqual(SEVERITY_ORDER, ['critical', 'high', 'medium', 'low'])
    for (const sev of SEVERITY_ORDER) {
      const key = sev as keyof typeof SEVERITY_LABEL
      assert.ok(typeof SEVERITY_LABEL[key] === 'string')
      assert.match(SEVERITY_COLOR[key], /^#/)
    }
  })
})

// ─── Finding filtering ───────────────────────────────────────────────────────

describe('finding filtering', () => {
  it('normalizes filters (drops unknown severities, trims search)', () => {
    assert.deepEqual(
      normalizeFindingFilter({ severities: ['high', 'bogus'], dimensions: ['', 'security'], search: '  Guard  ' }),
      { severities: ['high'], dimensions: ['security'], search: 'guard' },
    )
    assert.deepEqual(normalizeFindingFilter(null), { severities: [], dimensions: [], search: '' })
    assert.deepEqual(normalizeFindingFilter(undefined), { severities: [], dimensions: [], search: '' })
  })

  it('findingMatches respects severity, dimension, and search filters', () => {
    const f = makeFinding()
    assert.equal(findingMatches(f, { severities: ['high'], dimensions: [], search: '' }), true)
    assert.equal(findingMatches(f, { severities: ['critical'], dimensions: [], search: '' }), false)
    assert.equal(findingMatches(f, { severities: [], dimensions: ['correctness'], search: '' }), true)
    assert.equal(findingMatches(f, { severities: [], dimensions: ['security'], search: '' }), false)
    assert.equal(findingMatches(f, { severities: [], dimensions: [], search: 'null deref' }), true)
    assert.equal(findingMatches(f, { severities: [], dimensions: [], search: 'zzz' }), false)
  })

  it('filterFindings returns matches only', () => {
    const report = makeReport()
    const criticalOnly = filterFindings(report.findings, { severities: ['critical'], dimensions: [], search: '' })
    assert.equal(criticalOnly.length, 1)
    assert.equal(criticalOnly[0]!.dimension, 'security')
  })

  it('filterFindingsWithIndices keeps original indices for batch ops', () => {
    const report = makeReport() // findings[0]=correctness/high, findings[1]=security/critical
    const { filtered, indices } = filterFindingsWithIndices(report.findings, {
      severities: [],
      dimensions: ['security'],
      search: '',
    })
    assert.equal(filtered.length, 1)
    assert.deepEqual(indices, [1])
  })
})

// ─── Filter options / verdicts / batch ops ───────────────────────────────────

describe('filter options & batch verdicts', () => {
  it('buildFilterOptions counts severities and dimensions', () => {
    const report = makeReport()
    const opts = buildFilterOptions(report.findings)
    assert.equal(opts.severities.find((s) => s.value === 'critical')!.count, 1)
    assert.equal(opts.severities.find((s) => s.value === 'high')!.count, 1)
    assert.equal(opts.dimensions.find((d) => d.value === 'security')!.count, 1)
  })

  it('buildFilterOptions skips null / non-object findings instead of crashing', () => {
    // Regression: ONE null finding killed the whole TriagePanel filter bar
    // with `Cannot read properties of null (reading 'severity')`.
    assert.doesNotThrow(() => buildFilterOptions([null] as unknown as Record<string, unknown>[]))
    const opts = buildFilterOptions(
      [null, 42, 'x', { severity: 'high', dimension: 'security' }] as unknown as Record<string, unknown>[],
    )
    assert.equal(opts.severities.find((s) => s.value === 'high')!.count, 1)
    assert.equal(opts.severities.find((s) => s.value === 'low')!.count, 0)
    assert.deepEqual(opts.dimensions, [{ value: 'security', count: 1 }])
  })

  it('countVerdicts tallies each verdict', () => {
    assert.deepEqual(countVerdicts({ '0': 'keep', '1': 'ignore', '2': 'skip' }), { keep: 1, skip: 1, ignore: 1 })
    assert.deepEqual(countVerdicts({}), { keep: 0, skip: 0, ignore: 0 })
  })

  it('batchSetVerdict returns a NEW state without mutating the input', () => {
    const state: Record<string, 'keep' | 'skip' | 'ignore'> = { '0': 'keep', '1': 'keep', '2': 'keep' }
    const snapshot = JSON.stringify(state)
    const next = batchSetVerdict(state, [1, 2], 'ignore')
    assert.equal(state[1], 'keep')
    assert.equal(JSON.stringify(state), snapshot)
    assert.deepEqual(next, { '0': 'keep', '1': 'ignore', '2': 'ignore' })
  })

  it('batchSetVerdict ignores invalid verdicts / indices', () => {
    const state: Record<string, 'keep' | 'skip' | 'ignore'> = { '0': 'keep' }
    assert.equal(batchSetVerdict(state, [0], 'bogus' as 'keep' | 'skip' | 'ignore'), state)
    assert.equal(batchSetVerdict(state, [], 'ignore'), state)
    assert.deepEqual(batchSetVerdict(state, [0, -1, 1.5], 'skip'), { '0': 'skip' })
  })

  it('setAllVerdicts can target the whole state or a whitelist', () => {
    const state: Record<string, 'keep' | 'skip' | 'ignore'> = { '0': 'keep', '1': 'keep' }
    assert.deepEqual(setAllVerdicts(state, 'skip'), { '0': 'skip', '1': 'skip' })
    assert.deepEqual(setAllVerdicts(state, 'ignore', [0]), { '0': 'ignore', '1': 'keep' })
  })

  it('setAllVerdicts rejects verdicts outside TRIAGE_VERDICTS (via batchSetVerdict)', () => {
    const state: Record<string, 'keep' | 'skip' | 'ignore'> = { '0': 'keep', '1': 'keep' }
    assert.equal(setAllVerdicts(state, 'bogus' as 'keep' | 'skip' | 'ignore'), state)
    assert.deepEqual(state, { '0': 'keep', '1': 'keep' })
  })
})

// ─── History & trend ─────────────────────────────────────────────────────────

describe('history & trend', () => {
  it('buildRoundHistory produces per-round counts with severity breakdown', () => {
    const report = makeReport()
    const history = buildRoundHistory(report)
    assert.equal(history.length, 2)
    assert.deepEqual(history[0], { round: 1, count: 1, critical: 0, high: 1, medium: 0, low: 0 })
    assert.deepEqual(history[1], { round: 2, count: 1, critical: 1, high: 0, medium: 0, low: 0 })
  })

  it('buildFindingTrend prefers convergence.findingsByRound', () => {
    const report = makeReport()
    assert.deepEqual(buildFindingTrend(report), [
      { round: 1, count: 1 },
      { round: 2, count: 1 },
      { round: 3, count: 0 },
    ])
  })

  it('computeTrendMetrics derives reduction and convergence', () => {
    const report = makeReport()
    const metrics = computeTrendMetrics(report)
    assert.equal(metrics.total, 2)
    assert.equal(metrics.firstRound, 1)
    assert.equal(metrics.lastRound, 0)
    assert.equal(metrics.reductionPercent, 100)
    assert.equal(metrics.converged, true)
  })

  it('computeTrendMetrics handles an empty trend without division by zero', () => {
    const metrics = computeTrendMetrics(normalizeReport({ convergence: {}, rounds: [], findings: [] }))
    assert.equal(metrics.firstRound, 0)
    assert.equal(metrics.reductionPercent, 0)
  })

  it('trendMax returns a positive baseline even for an empty / all-zero series', () => {
    assert.equal(trendMax([]), 1)
    assert.equal(trendMax([{ round: 1, count: 0 }]), 1)
    assert.equal(trendMax([{ round: 1, count: 3 }, { round: 2, count: 7 }]), 7)
  })

  it('computeTrendMetrics degrades for non-array rounds / findingsByRound', () => {
    // Regression: `rounds: {}` + `convergence.findingsByRound: {}` threw
    // inside the trend derivation during render.
    const metrics = computeTrendMetrics({ rounds: {}, convergence: { findingsByRound: {} } })
    assert.deepEqual(metrics.points, [])
    assert.equal(metrics.total, 0)
    assert.equal(metrics.firstRound, 0)
    assert.equal(metrics.reductionPercent, 0)
    assert.equal(metrics.converged, false)
    assert.deepEqual(buildRoundHistory({ rounds: 'junk' }), [])
  })
})

// ─── Completion summary / config guide / shortcuts ───────────────────────────

describe('completion & guidance helpers', () => {
  it('buildCompletionSummary describes convergence or max rounds', () => {
    const report = makeReport()
    assert.match(buildCompletionSummary(report), /2\/3 轮/)
    assert.match(buildCompletionSummary(report), /已收敛/)
    const notConverged = normalizeReport({
      convergence: { totalRounds: 3, converged: false },
      rounds: [{ round: 1, findings: [makeFinding()] }],
      findings: [makeFinding()],
    })
    assert.match(buildCompletionSummary(notConverged), /已达最大轮数 3/)
    // English UI: same numbers, English chrome (the dashboard renders this line).
    const en = buildCompletionSummary(report, 'en')
    assert.match(en, /iterate review complete/)
    assert.match(en, /2\/3 rounds/)
    assert.match(en, /converged$/)
    assert.match(buildCompletionSummary(notConverged, 'en'), /reached the round limit 3/)
  })

  it('buildCompletionSummary reports the real stopped reason, not a blanket "max rounds"', () => {
    // A validation abort must NOT be described as reaching the round limit.
    const aborted = normalizeReport({
      convergence: { totalRounds: 3, converged: false, stoppedReason: 'aborted_by_validation' },
      rounds: [{ round: 1, findings: [makeFinding()] }],
      findings: [makeFinding()],
    })
    assert.match(buildCompletionSummary(aborted), /验证失败后回滚/)
    assert.doesNotMatch(buildCompletionSummary(aborted), /已达最大轮数/)
    assert.match(buildCompletionSummary(aborted, 'en'), /rolled back after a validation failure/)
    assert.doesNotMatch(buildCompletionSummary(aborted, 'en'), /reached the round limit/)
    // A config abort and a schema failure get distinct phrasing too.
    const cfg = normalizeReport({
      convergence: { totalRounds: 2, converged: false, stoppedReason: 'aborted_by_config' },
      rounds: [{ round: 1, findings: [] }],
      findings: [],
    })
    assert.match(buildCompletionSummary(cfg), /验证命令未在白名单/)
    // An unknown reason degrades to its raw value instead of collapsing to max rounds.
    const unknown = normalizeReport({
      convergence: { totalRounds: 2, converged: false, stoppedReason: 'some_future_reason' },
      rounds: [{ round: 1, findings: [] }],
      findings: [],
    })
    assert.match(buildCompletionSummary(unknown), /some_future_reason/)
  })

  it('buildConfigEditGuide lists the editable fields', () => {
    const guide = buildConfigEditGuide()
    assert.match(guide, /iterate.config.yaml/)
    assert.match(guide, /max_rounds/)
    assert.match(guide, /atomic.max_lines/)
    assert.match(guide, /iterate_config/)
  })

  it('buildConfigEditGuide surfaces the reasoning_effort field', () => {
    const guide = buildConfigEditGuide()
    assert.match(guide, /reasoning_effort/)
    assert.match(guide, /"low" \/ "medium" \/ "high"/)
  })

  it('buildConfigEditInstruction serializes the desired update', () => {
    const text = buildConfigEditInstruction({ max_rounds: 5, dimensions: ['correctness'] })
    assert.match(text, /iterate_config/)
    assert.match(text, /"operation": "write"/)
    assert.match(text, /"max_rounds": 5/)
  })

  it('keyToVerdict maps y/n/a shortcuts and returns null otherwise', () => {
    assert.equal(keyToVerdict('y'), 'keep')
    assert.equal(keyToVerdict('Y'), 'keep')
    assert.equal(keyToVerdict('n'), 'skip')
    assert.equal(keyToVerdict('a'), 'ignore')
    assert.equal(keyToVerdict('ArrowDown'), null)
    assert.equal(keyToVerdict('x'), null)
  })
})

// ─── Select-all keys & runtime status guide ──────────────────────────────────

describe('select-all keys & runtime status guide', () => {
  it('allVerdictKeys returns all numeric indices sorted ascending', () => {
    assert.deepEqual(allVerdictKeys({ 3: 'keep', 0: 'skip', 1: 'ignore' }), [0, 1, 3])
  })

  it('allVerdictKeys ignores non-numeric and negative keys', () => {
    assert.deepEqual(allVerdictKeys({ '-1': 'keep', foo: 'skip', 2: 'ignore' }), [2])
  })

  it('allVerdictKeys handles null / undefined / non-object input', () => {
    assert.deepEqual(allVerdictKeys(null), [])
    assert.deepEqual(allVerdictKeys(undefined), [])
    assert.deepEqual(allVerdictKeys({} as Record<string, 'keep' | 'skip' | 'ignore'>), [])
  })

  it('RUNTIME_ARTIFACTS covers the four expected artifacts', () => {
    const keys = RUNTIME_ARTIFACTS.map((a) => a.key)
    assert.deepEqual(keys, ['decision-log.jsonl', 'checkpoint.json', 'fixes/registry.json', 'fixes/*.bak'])
    for (const a of RUNTIME_ARTIFACTS) {
      assert.equal(typeof a.label, 'string')
      assert.ok(a.label.length > 0)
      assert.equal(typeof a.hint, 'string')
      assert.ok(a.hint.length > 0)
    }
  })

  it('buildRuntimeStatusGuide mentions artifacts and inspect/prune tools', () => {
    const guide = buildRuntimeStatusGuide()
    assert.match(guide, /\.iterate\//)
    assert.match(guide, /decision-log\.jsonl/)
    assert.match(guide, /checkpoint\.json/)
    assert.match(guide, /iterate_status/)
    assert.match(guide, /iterate_history/)
    assert.match(guide, /iterate_prune/)
    assert.match(guide, /dry-run/)
  })
})

// ─── Run-summary / meta-review verdict ───────────────────────────────────────

describe('run-summary / meta-review verdict detection', () => {
  function makeRunSummary(overrides = {}) {
    return {
      mode: 'dry-run',
      goal: 'Improve code quality',
      rounds: 3,
      converged: true,
      totalFindings: 2,
      report: makeReport(),
      metaReview: { verdict: 'approved', issues: [], checksRun: 6 },
      finalReport: {
        verdict: 'approved',
        source: {},
        metaReview: { verdict: 'approved', checksRun: 6, issues: [] },
        summary: { totalFindings: 2, converged: true, totalRounds: 3, reportIssues: 0, verdict: 'approved' },
      },
      ...overrides,
    }
  }

  it('isRunSummary recognizes the closing dry-run object', () => {
    assert.equal(isRunSummary(makeRunSummary()), true)
    assert.equal(isRunSummary(null), false)
    assert.equal(isRunSummary(makeReport()), false) // ReviewReport ≠ run-summary
    const needsRevision = makeRunSummary({ finalReport: { verdict: 'needs_revision' } })
    assert.equal(isRunSummary(needsRevision), true)
    const bogus = makeRunSummary({ finalReport: { verdict: 'pending' } })
    assert.equal(isRunSummary(bogus), false)
  })

  it('findRunSummaryInObject finds a run-summary nested in the session tree', () => {
    const run = makeRunSummary()
    const session = { latest: { result: { run } } }
    assert.equal(findRunSummaryInObject(session), run)
    assert.equal(findRunSummaryInObject({ a: { b: [1, 2, 3] } }), null)
    assert.equal(findRunSummaryInObject(null), null)
  })

  it('scanSessionForRunSummary finds the run-summary from a workflow result', () => {
    const run = makeRunSummary()
    const session = { toolCalls: [{ tool: 'workflow', result: run }] }
    assert.equal(scanSessionForRunSummary(session), run)
    assert.equal(scanSessionForRunSummary({ toolCalls: [{ tool: 'iterate_review', result: { report: makeReport() } }] }), null)
    assert.equal(scanSessionForRunSummary(null), null)
  })

  it('extractVerdict yields an approved verdict summary', () => {
    const v = extractVerdict(makeRunSummary())
    assert.equal(v?.verdict, 'approved')
    assert.equal(v?.totalRounds, 3)
    assert.equal(v?.totalFindings, 2)
    assert.equal(v?.checksRun, 6)
    assert.equal(v?.reportIssues, 0)
    assert.equal(v?.converged, true)
  })

  it('extractVerdict reports needs_revision with issue counts', () => {
    const v = extractVerdict(makeRunSummary({
      converged: false,
      finalReport: {
        verdict: 'needs_revision',
        metaReview: { verdict: 'revise', checksRun: 6, issues: [{ code: 'SEVERITY_SUM' }] },
      },
    }))
    assert.equal(v?.verdict, 'needs_revision')
    assert.equal(v?.reportIssues, 1)
    assert.equal(v?.converged, false)
  })

  it('extractVerdict returns null for non-run-summary input', () => {
    assert.equal(extractVerdict(null), null)
    assert.equal(extractVerdict(makeReport()), null)
  })
})

// ─── fixedCount threading through normalization ─────────────────────────────

describe('normalizeReport preserves normal-mode fixedCount', () => {
  it('carries fixedCount through when the summary provides it', () => {
    const report = makeReport()
    report.mode = 'normal'
    report.summary = {
      ...(report.summary as Record<string, unknown>),
      fixedCount: 7,
    } as typeof report.summary & { fixedCount: number }
    const norm = normalizeReport(report)
    const sum = norm.summary as { fixedCount?: number }
    assert.equal(sum.fixedCount, 7)
  })

  it('leaves fixedCount absent when the summary does not provide it', () => {
    const norm = normalizeReport(makeReport())
    const sum = norm.summary as { fixedCount?: number }
    assert.equal(sum.fixedCount, undefined)
  })
})

// ─── scanSessionForResume ────────────────────────────────────────────────────

describe('scanSessionForResume', () => {
  it('returns 0 for non-object / empty input', () => {
    assert.equal(scanSessionForResume(null), 0)
    assert.equal(scanSessionForResume(undefined), 0)
    assert.equal(scanSessionForResume('x'), 0)
    assert.equal(scanSessionForResume({}), 0)
  })

  it('finds a direct resume marker with its resumeCount', () => {
    const session = { type: 'resume', data: { resumedFromRound: 2, resumeCount: 3 } }
    assert.equal(scanSessionForResume(session), 3)
  })

  it('finds a nested decision-log resume entry', () => {
    const session = {
      entries: [
        { type: 'review_result', round: 2 },
        { entry: { type: 'resume', data: { resumedFromRound: 1, resumeCount: 2 } } },
      ],
    }
    assert.equal(scanSessionForResume(session), 2)
  })

  it('returns the highest resumeCount observed across the tree', () => {
    const session = {
      a: { entry: { type: 'resume', data: { resumeCount: 1 } } },
      b: [{ type: 'resume', data: { resumeCount: 4 } }, { type: 'resume', data: { resumeCount: 2 } }],
    }
    assert.equal(scanSessionForResume(session), 4)
  })

  it('treats non-numeric resumeCount as 0', () => {
    assert.equal(scanSessionForResume({ type: 'resume', data: { resumeCount: 'x' } }), 0)
  })
})

// ─── countSessionImages ──────────────────────────────────────────────────────

describe('countSessionImages', () => {
  it('returns 0 for non-object / empty input', () => {
    assert.equal(countSessionImages(null), 0)
    assert.equal(countSessionImages('x'), 0)
    assert.equal(countSessionImages({}), 0)
  })

  it('counts dsh image blocks with an attachment ref', () => {
    const session = {
      messages: [
        { role: 'user', content: [{ type: 'image', attachment: { attachmentId: 'img-1', mediaType: 'image/png' } }] },
      ],
    }
    assert.equal(countSessionImages(session), 1)
  })

  it('counts raw attachment references by mediaType', () => {
    const session = { attachments: [{ mediaType: 'image/png', width: 800, height: 600 }] }
    assert.equal(countSessionImages(session), 1)
  })

  it('dedupes the same attachmentId across multiple blocks', () => {
    const session = {
      messages: [
        { content: [{ type: 'image', attachment: { attachmentId: 'img-1' } }] },
        { content: [{ type: 'image', attachment: { attachmentId: 'img-1' } }] },
      ],
    }
    assert.equal(countSessionImages(session), 1)
  })

  it('counts distinct attachmentIds separately', () => {
    const session = {
      content: [
        { type: 'image', attachment: { attachmentId: 'a' } },
        { type: 'image', attachment: { attachmentId: 'b' } },
        { type: 'image', attachment: { attachmentId: 'a' } },
      ],
    }
    assert.equal(countSessionImages(session), 2)
  })

  it('ignores non-image media types', () => {
    const session = { attachments: [{ mediaType: 'application/pdf' }] }
    assert.equal(countSessionImages(session), 0)
  })
})

// ─── Transcript live-feed bridge (attachLive + normalizeTranscript) ────────

const LIVE_SAMPLE = [
  { ts: '2026-01-01T00:00:00.000Z', type: 'read', tool: 'read_file', target: 'src/a.ts' },
  { ts: 1780123456789, type: 'fix', tool: 'iterate_fix', target: 'src/b.ts' },
]

/** A valid TranscriptManifest (isTranscriptManifest requires version+rounds+convergence-array). */
function makeTranscriptManifest() {
  return {
    version: 1,
    project: 'proj',
    mode: 'normal',
    goal: 'Improve code quality',
    maxRounds: 3,
    rounds: [{ round: 1, threads: [], findings: [], readFiles: [] }],
    convergence: [1, 0],
    findings: [],
    fixes: [],
    checkpoint: null,
    timeline: [],
    nudge: null,
  }
}

describe('transcript live bridge', () => {
  it('scanSessionForTranscript surfaces the sibling live array on the manifest', () => {
    const transcript = makeTranscriptManifest()
    const session = {
      toolCalls: [
        {
          tool: 'iterate_transcript',
          result: { operation: 'capture', found: true, live: LIVE_SAMPLE, transcript },
        },
      ],
    }
    const manifest = scanSessionForTranscript(session) as Record<string, unknown> | null
    assert.ok(manifest)
    assert.deepEqual(safeLiveOf(manifest), LIVE_SAMPLE.map((e) => ({ ...e })))
  })

  it('does not mutate the found manifest when attaching live (shallow copy)', () => {
    const transcript = makeTranscriptManifest()
    const session = {
      toolCalls: [{ tool: 'iterate_transcript', result: { operation: 'capture', live: LIVE_SAMPLE, transcript } }],
    }
    const snapshot = JSON.stringify(transcript)
    const manifest = scanSessionForTranscript(session) as Record<string, unknown> | null
    assert.ok(manifest)
    assert.notEqual(manifest, transcript) // not the same reference
    assert.equal(JSON.stringify(transcript), snapshot) // input untouched
  })

  it('keeps the manifest unchanged when the source has no live array', () => {
    const transcript = makeTranscriptManifest()
    const session = { toolCalls: [{ tool: 'iterate_transcript', result: { operation: 'capture', transcript } }] }
    const manifest = scanSessionForTranscript(session) as Record<string, unknown> | null
    assert.ok(manifest)
    assert.equal(safeLiveOf(manifest), undefined)
  })

  it('normalizeTranscript maps live entries into strings and tolerates missing live', () => {
    const normWithLive = normalizeTranscript({
      ...makeTranscriptManifest(),
      live: LIVE_SAMPLE,
    }) as unknown as { live: Array<{ ts?: string; type?: string; tool?: string; target?: string }> }
    assert.ok(Array.isArray(normWithLive.live))
    assert.equal(normWithLive.live.length, 2)
    // Numeric epoch ms is stringified; ISO string is preserved as-is.
    assert.equal(normWithLive.live[0]!.ts, '2026-01-01T00:00:00.000Z')
    assert.equal(normWithLive.live[1]!.ts, String(1780123456789))
    assert.equal(normWithLive.live[1]!.type, 'fix')
    assert.equal(normWithLive.live[1]!.target, 'src/b.ts')

    const normNoLive = normalizeTranscript(makeTranscriptManifest()) as unknown as { live: unknown[] }
    assert.ok(Array.isArray(normNoLive.live))
    assert.equal(normNoLive.live.length, 0)
  })

  it('drops malformed live entries that lack a ts string', () => {
    const norm = normalizeTranscript({
      ...makeTranscriptManifest(),
      live: [
        { type: 'read', tool: 'read_file', target: 'ok.ts' }, // no ts -> asStr -> ''
        { ts: 'bad-ts', type: 'fix', tool: 'iterate_fix', target: 'x.ts' },
      ],
    }) as unknown as { live: Array<{ ts?: string }> }
    assert.equal(norm.live.length, 2)
    // Entries without a usable ts degrade to '' rather than throwing.
    assert.equal(norm.live[0]!.ts, '')
  })

  it('normalizeTranscript passes taskMode through (code/iterate) and tolerates absence/junk', () => {
    const clean = normalizeTranscript(makeTranscriptManifest()) as unknown as { taskMode: string | null }
    assert.equal(clean.taskMode, null)

    const iterate = normalizeTranscript({
      ...makeTranscriptManifest(),
      taskMode: 'iterate',
    }) as unknown as { taskMode: string | null }
    assert.equal(iterate.taskMode, 'iterate')

    const code = normalizeTranscript({
      ...makeTranscriptManifest(),
      taskMode: 'code',
    }) as unknown as { taskMode: string | null }
    assert.equal(code.taskMode, 'code')

    const junk = normalizeTranscript({
      ...makeTranscriptManifest(),
      taskMode: 'review-session',
    }) as unknown as { taskMode: string | null }
    assert.equal(junk.taskMode, null)
  })

  it('normalizeTranscript passes stoppedReason through so the observatory badge renders it', () => {
    // Regression: normalizeTranscript dropped `stoppedReason`, so the
    // observatory badge always fell back to a bare "已结束" instead of the
    // actual stop reason (converged / max_rounds_reached / aborted_by_*).
    const conv = normalizeTranscript({
      ...makeTranscriptManifest(),
      stoppedReason: 'converged',
    }) as unknown as { stoppedReason: string | null }
    assert.equal(conv.stoppedReason, 'converged')

    const config = normalizeTranscript({
      ...makeTranscriptManifest(),
      stoppedReason: 'aborted_by_config',
    }) as unknown as { stoppedReason: string | null }
    assert.equal(config.stoppedReason, 'aborted_by_config')

    // Absent / null / empty values all normalize to null (badge shows "已结束").
    const missing = normalizeTranscript(makeTranscriptManifest()) as unknown as { stoppedReason: string | null }
    assert.equal(missing.stoppedReason, null)
    const empty = normalizeTranscript({
      ...makeTranscriptManifest(),
      stoppedReason: '',
    }) as unknown as { stoppedReason: string | null }
    assert.equal(empty.stoppedReason, null)
  })

  it('stoppedReasonLabel renders a Chinese badge for every known stop reason', () => {
    assert.match(stoppedReasonLabel('converged'), /已收敛/)
    assert.match(stoppedReasonLabel('max_rounds_reached'), /轮数上限/)
    assert.match(stoppedReasonLabel('aborted_by_validation'), /验证失败/)
    assert.match(stoppedReasonLabel('aborted_by_config'), /白名单/)
    // v3.5.5 schema-retry batch — these must NOT fall through to raw English.
    assert.match(stoppedReasonLabel('schema_invalid'), /schema 校验失败/)
    assert.match(stoppedReasonLabel('no_usable_reviewer_output'), /无可用审查输出/)
    assert.match(stoppedReasonLabel('inconclusive'), /结论不明/)
  })

  it('stoppedReasonLabel falls back safely for unknown/no values', () => {
    assert.equal(stoppedReasonLabel('some_other_reason'), '已结束 · some_other_reason')
    assert.equal(stoppedReasonLabel(null), '已结束')
    assert.equal(stoppedReasonLabel(undefined), '已结束')
    assert.equal(stoppedReasonLabel(''), '已结束')
  })

  it('stoppedReasonLabel renders English badges for every known stop reason', () => {
    assert.equal(stoppedReasonLabel('converged', 'en'), 'Done \u00b7 converged (no new findings)')
    assert.equal(stoppedReasonLabel('max_rounds_reached', 'en'), 'Done \u00b7 reached the round limit')
    assert.equal(stoppedReasonLabel('aborted_by_validation', 'en'), 'Done \u00b7 rolled back after a validation failure')
    assert.match(stoppedReasonLabel('aborted_by_config', 'en'), /not allow-listed/)
    assert.match(stoppedReasonLabel('inconclusive', 'en'), /inconclusive/)
    assert.match(stoppedReasonLabel('schema_invalid', 'en'), /schema validation failures/)
    assert.match(stoppedReasonLabel('no_usable_reviewer_output', 'en'), /no usable review output/)
    // Unknown / absent values degrade instead of leaking "undefined".
    assert.equal(stoppedReasonLabel('some_other_reason', 'en'), 'Done \u00b7 some_other_reason')
    assert.equal(stoppedReasonLabel(null, 'en'), 'Done')
    assert.equal(stoppedReasonLabel('', 'en'), 'Done')
    // zh and en must never collapse into each other.
    assert.notEqual(stoppedReasonLabel('converged', 'en'), stoppedReasonLabel('converged'))
  })

  it('scanSessionForQualityGate returns the latest normalized snapshot (reverse chronological)', () => {
    const session = {
      toolCalls: [
        {
          tool: 'iterate_quality_gate',
          result: { ok: true, kind: 'quality_gate', operation: 'read', snapshot: snap('pass') },
        },
        {
          tool: 'iterate_quality_gate',
          result: { ok: true, kind: 'quality_gate', operation: 'compute', snapshot: snap('fail') },
        },
      ],
    }
    const out = scanSessionForQualityGate(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.overallStatus, 'fail') // latest call wins
    assert.equal(out.overallScore, 72)
    assert.equal(out.verificationPassRate, 80)
    assert.equal(out.failReason, 'correctness 收敛度不足')
    assert.equal(out.dimensions.length, 2)
    assert.equal(out.dimensions[0].dimension, 'correctness')
    assert.equal(out.dimensions[0].score, 55)
    assert.deepEqual(session.toolCalls[1]!.result.snapshot, snap('fail')) // input untouched
  })

  it('scanSessionForQualityGate returns null when the session has no gate results', () => {
    assert.equal(scanSessionForQualityGate({ toolCalls: [] }), null)
    assert.equal(scanSessionForQualityGate({ toolCalls: [{ tool: 'iterate_experience', result: { entries: [], count: 0 } }] }), null)
    assert.equal(scanSessionForQualityGate(null), null)
  })

  it('scanSessionForQualityGate surfaces a result embedded in message.tool_calls', () => {
    // Assistant tool-call variant: the result lives on the call object inside
    // message.tool_calls, not on session.toolCalls. The scanner must find it
    // instead of falling back to the (non-JSON) content of the last message.
    const session = {
      messages: [
        { role: 'assistant', tool_calls: [{ name: 'iterate_quality_gate', result: { ok: true, kind: 'quality_gate', operation: 'compute', snapshot: snap('pass') } }] },
        { role: 'assistant', content: '门禁已刷新，一切正常。' },
      ],
    }
    const out = scanSessionForQualityGate(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.overallStatus, 'pass')
    assert.equal(out.dimensions.length, 2)
  })

  it('scanSessionForDefenseEvents reads message.tool_calls results too', () => {
    const session = {
      messages: [
        {
          role: 'assistant',
          tool_calls: [
            { name: 'iterate_defense_events', result: { ok: true, kind: 'defense_events', operation: 'list', language: 'zh', count: 1, events: [eventRec], counts: eventCounts } },
          ],
        },
      ],
    }
    const out = scanSessionForDefenseEvents(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.count, 1)
    assert.equal(out.events.length, 1)
    assert.equal(out.events[0].id, 'def-42')
    assert.equal(out.counts.rollback, 2)
  })

  it('scanSessionForPreflight returns the latest normalized report (reverse chronological)', () => {
    const report = (ready: boolean) => ({
      ok: true,
      ready,
      blocking: ready ? 0 : 1,
      warnings: 1,
      checks: [
        { id: 'validation', status: ready ? 'pass' : 'fail', detail: { commandCount: ready ? 2 : 0 } },
        { id: 'dirty-tree', status: 'warn', detail: { changedFiles: 1 } },
      ],
    })
    const session = {
      toolCalls: [
        { tool: 'iterate_preflight', result: report(true) },
        { tool: 'iterate_preflight', result: report(false) },
      ],
    }
    const out = scanSessionForPreflight(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.ready, false) // latest call wins
    assert.equal(out.blocking, 1)
    assert.equal(out.checks.length, 2)
    assert.equal(out.checks[0].id, 'validation')
    assert.equal(out.checks[0].status, 'fail')
    assert.deepEqual(out.checks[0].detail, { commandCount: 0 })
  })

  it('scanSessionForPreflight returns null when the session has no preflight result', () => {
    assert.equal(scanSessionForPreflight({ toolCalls: [] }), null)
    // A realistic quality-gate result (no ready/checks/blocking fields) must not
    // be mistaken for a preflight report.
    assert.equal(scanSessionForPreflight({ toolCalls: [{ tool: 'iterate_quality_gate', result: { ok: true, operation: 'read', snapshot: { overallStatus: 'pass', overallScore: 92, dimensions: [] } } }] }), null)
    assert.equal(scanSessionForPreflight(null), null)
  })

  it('scanSessionForPreflight reads message.tool_calls results too', () => {
    const session = {
      messages: [
        { role: 'assistant', tool_calls: [{ name: 'iterate_preflight', result: { ok: true, ready: true, blocking: 0, warnings: 1, checks: [{ id: 'git', status: 'warn', detail: { isRepo: false } }] } }] },
        { role: 'assistant', content: '预检通过。' },
      ],
    }
    const out = scanSessionForPreflight(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.ready, true)
    assert.equal(out.checks[0].id, 'git')
    assert.equal(out.checks[0].status, 'warn')
    assert.equal(out.checks[0].detail.isRepo, false)
  })

  it('normalizePreflightReport is defensive against partial / hand-edited data', () => {
    // Missing numeric fields degrade to 0; an unknown status degrades to warn;
    // a non-object detail degrades to {}; the error shape still normalizes.
    const out = normalizePreflightReport({ ok: true, checks: [{ id: 'stale-gate', status: 'BOGUS', detail: null }] })
    assert.equal(out.ready, false)
    assert.equal(out.blocking, 0)
    assert.equal((out.checks as Array<Record<string, unknown>>).length, 1)
    assert.equal((out.checks as Array<Record<string, unknown>>)[0]!.status, 'warn')
    assert.deepEqual((out.checks as Array<Record<string, unknown>>)[0]!.detail, {})
    const errorShape = normalizePreflightReport({ ok: false, ready: false, blocking: 0, warnings: 0, checks: [], error: 'root not found' })
    assert.equal(errorShape.ok, false)
    assert.equal(errorShape.error, 'root not found')
  })

  it('isPreflightReport discriminates the report shape without colliding with other objects', () => {
    assert.equal(isPreflightReport({ ok: true, ready: true, blocking: 0, warnings: 0, checks: [] }), true)
    // An error shape (empty checks) still matches so the panel renders failure.
    assert.equal(isPreflightReport({ ok: false, ready: false, blocking: 0, warnings: 0, checks: [], error: 'x' }), true)
    // A quality-gate snapshot is NOT a preflight report.
    assert.equal(isPreflightReport(snap('pass')), false)
    assert.equal(isPreflightReport(null), false)
    assert.equal(isPreflightReport({ ready: 'yes', checks: [] }), false)
  })

  it('scanSessionForExperienceBank folds get/add single entries into the entries array', () => {
    const listSession = { toolCalls: [{ tool: 'iterate_experience', result: listResult }] }
    const listOut = scanSessionForExperienceBank(listSession) as Record<string, any> | null
    assert.ok(listOut)
    assert.equal(listOut.operation, 'list')
    assert.equal(listOut.count, 2)
    assert.equal(listOut.totalHits, 4)
    assert.equal(listOut.entries.length, 2)
    assert.equal(listOut.entries[0].pattern, '请先解析 JSON')
    assert.equal(listOut.entries[0].hitCount, 2)

    const addSession = {
      toolCalls: [{ tool: 'iterate_experience', result: { ok: true, kind: 'experience', operation: 'add', added: true, entry: singleEntry } }],
    }
    const addOut = scanSessionForExperienceBank(addSession) as Record<string, any> | null
    assert.ok(addOut)
    assert.equal(addOut.added, true)
    assert.equal(addOut.entries.length, 1)
    assert.equal(addOut.entries[0].id, 'exp-9')
  })

  it('scanSessionForExperienceBank deep-finds nested result shapes and tolerates absence', () => {
    const nested = {
      toolCalls: [{
        tool: 'iterate_experience',
        // Wrapped; the list node lives one level down inside `details`.
        result: { ok: true, kind: 'experience', operation: 'list', details: listResult },
      }],
    }
    const out = scanSessionForExperienceBank(nested) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.count, 2)
    assert.equal(out.entries.length, 2)
    assert.equal(scanSessionForExperienceBank({ toolCalls: [] }), null)
    assert.equal(scanSessionForExperienceBank(null), null)
  })

  it('scanSessionForExperienceMatch reads match results and never confuses them with bank results', () => {
    const matchResult = {
      ok: true,
      kind: 'experience',
      operation: 'match',
      count: 1,
      considered: 4,
      findings: 1,
      totalHits: 4,
      matches: [{ findingIndex: 0, score: 84, reasons: ['dimension: correctness'], matchedFields: ['dimension'], entry: singleEntry }],
    }
    const session = { toolCalls: [{ tool: 'iterate_experience', result: matchResult }] }
    const out = scanSessionForExperienceMatch(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.operation, 'match')
    assert.equal(out.count, 1)
    assert.equal(out.considered, 4)
    assert.equal(out.findings, 1)
    assert.equal(out.matches.length, 1)
    assert.equal(out.matches[0].score, 84)
    assert.deepEqual(out.matches[0].reasons, ['dimension: correctness'])
    assert.equal(out.matches[0].entry.id, 'exp-9')

    // A list/add result is a bank result, not a match result — and vice versa.
    assert.equal(scanSessionForExperienceMatch({ toolCalls: [{ tool: 'iterate_experience', result: listResult }] }), null)
    assert.equal(scanSessionForExperienceBank(session), null)
    assert.equal(isExperienceMatchResult(matchResult), true)
    assert.equal(isExperienceMatchResult(listResult), false)
    assert.equal(isExperienceMatchResult({ operation: 'match', matches: [] }), false, 'count must be numeric')
    assert.equal(isExperienceMatchResult({ operation: 'match', count: 0 }), false, 'matches must be an array')
    assert.equal(isExperienceMatchResult(null), false)

    // Deep fallback + string-encoded result (same traversal as the other scanners).
    const nested = {
      toolCalls: [{ tool: 'iterate_experience', result: { ok: true, kind: 'experience', details: matchResult } }],
    }
    const loose = scanSessionForExperienceMatch(nested) as Record<string, any> | null
    assert.ok(loose)
    assert.equal(loose.matches[0].entry.pattern, singleEntry.pattern)
    const encoded = {
      toolCalls: [{ tool: 'iterate_experience', result: JSON.stringify(matchResult) }],
    }
    const decoded = scanSessionForExperienceMatch(encoded) as Record<string, any> | null
    assert.ok(decoded)
    assert.equal(decoded.matches[0].entry.id, 'exp-9')
    assert.equal(scanSessionForExperienceMatch({ toolCalls: [] }), null)
    assert.equal(scanSessionForExperienceMatch(null), null)
  })

  it('scanSessionForDefenseEvents merges record events and keeps type counts', () => {
    const session = {
      toolCalls: [
        {
          tool: 'iterate_defense_events',
          result: { ok: true, kind: 'defense_events', operation: 'record', language: 'zh', counts: eventCounts, event: eventRec },
        },
      ],
    }
    const out = scanSessionForDefenseEvents(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.operation, 'record')
    assert.equal(out.events.length, 1)
    assert.equal(out.events[0].type, 'rollback')
    assert.equal(out.events[0].description, '修复导致构建失败，回滚')
    assert.equal(out.counts.rollback, 2)
    assert.equal(out.counts.invariant_violated, 1)
    // Unknown/degenerate counts degrade to zero for every KNOWN type.
    assert.equal(out.counts.precondition_failed, 0)
    assert.equal(out.counts.assumption_falsified, 0)
  })

  it('scanSessionForDefenseEvents returns null when the session has none', () => {
    assert.equal(scanSessionForDefenseEvents({ toolCalls: [] }), null)
    assert.equal(scanSessionForDefenseEvents(null), null)
  })
})

function safeLiveOf(manifest: Record<string, unknown>): unknown[] | undefined {
  const v = manifest.live
  return Array.isArray(v) ? (v as unknown[]) : undefined
}

// ─── Malformed / cyclic input resilience (extractTranscript + countSessionImages) ─

describe('cyclic / malformed session resilience', () => {
  it('scanSessionForTranscript does not stack-overflow on a cyclic object', () => {
    const cyclic: Record<string, unknown> = { message: 'hi' }
    cyclic.self = cyclic
    const session = { toolCalls: [{ tool: 'iterate_transcript', result: { message: { inner: cyclic } } }] }
    const manifest = scanSessionForTranscript(session)
    // Must terminate (no RangeError) and find nothing meaningful.
    assert.equal(manifest, null)
  })

  it('countSessionImages counts a block once even when the attachment also matches the raw ref shape', () => {
    // An image block whose attachment carries mediaType would previously match
    // BOTH the block shape and the raw-ref shape, double-counting it to 2.
    const session = {
      content: [{ type: 'image', attachment: { mediaType: 'image/png', attachmentId: 'img-1' } }],
    }
    assert.equal(countSessionImages(session), 1)
  })

  it('countSessionImages does not double-count when attachmentId is absent', () => {
    const session = {
      content: [{ type: 'image', attachment: { mediaType: 'image/png' } }],
    }
    assert.equal(countSessionImages(session), 1)
  })
})

// ─── Quality command center fixtures (v3.1+) ────────────────────────────────

/** A realistic QualityGateSnapshot; overallStatus is parameterized externally. */
function snap(status: string) {
  return {
    timestamp: '2026-01-01T00:00:00.000Z',
    overallStatus: status,
    overallScore: 72,
    verificationPassRate: 80,
    totalChecks: 10,
    passedChecks: 8,
    failedChecks: 2,
    failReason: status === 'fail' ? 'correctness 收敛度不足' : null,
    totalFindings: 5,
    criticalCount: 0,
    highCount: 1,
    mediumCount: 2,
    lowCount: 2,
    dimensions: [
      { dimension: 'correctness', convergenceRate: 42, findingsCount: 3, fixedCount: 1, score: 55, status: 'fail' },
      { dimension: 'security', convergenceRate: 90, findingsCount: 2, fixedCount: 2, score: 85, status: 'pass' },
    ],
  }
}

const singleEntry = {
  id: 'exp-9',
  dimension: 'correctness',
  pattern: '解析前先校验输入',
  description: '反序列化 JSON 前校验字段存在性。',
  verifiedFix: '用 zod 校验后再使用 payload',
  findingSummary: '直接 JSON.parse 未校验结构',
  severity: 'high',
  hitCount: 1,
  lastHitAt: '2026-01-02T00:00:00.000Z',
  files: ['src/x.ts'],
  tags: ['json', 'robustness'],
}

const listResult = {
  ok: true,
  kind: 'experience',
  operation: 'list',
  count: 2,
  totalHits: 4,
  entries: [
    { ...singleEntry, id: 'exp-1', pattern: '请先解析 JSON', hitCount: 2 },
    { ...singleEntry, id: 'exp-2', pattern: '统一使用 option', hitCount: 2 },
  ],
}

const eventCounts = {
  precondition_failed: 0,
  rollback: 2,
  invariant_violated: 1,
  assumption_falsified: 0,
}

const eventRec = {
  id: 'def-42',
  timestamp: '2026-01-01T00:00:00.000Z',
  round: 2,
  type: 'rollback',
  description: '修复导致构建失败，回滚',
  defense: '验证守卫：构建必须通过才能进入下一轮',
  outcome: 'reverted',
  file: 'src/y.ts',
  line: 14,
  severity: 'high',
}

describe('hashReport (content digest)', () => {
  const base = {
    mode: 'dry-run',
    findings: [
      { dimension: 'correctness', file: 'a.ts', line: 1, summary: 'missing null check' },
      { dimension: 'security', file: 'b.ts', line: 0, summary: 'unpinned dep' },
    ],
  }
  it('is stable for identical reports', () => {
    const h1 = hashReport(JSON.parse(JSON.stringify(base)))
    const h2 = hashReport(JSON.parse(JSON.stringify(base)))
    assert.equal(h1, h2)
  })
  it('differs when a finding summary changes', () => {
    const other = JSON.parse(JSON.stringify(base))
    other.findings[0].summary = 'missing bounds check'
    assert.notEqual(hashReport(base), hashReport(other))
  })
  it('differs when only the first-20-chars collide (old weak signature)', () => {
    const a = JSON.parse(JSON.stringify(base))
    const b = JSON.parse(JSON.stringify(base))
    a.findings[0].summary = 'missing null check at line X'
    b.findings[0].summary = 'missing null check at line Y'
    // old key used mode+count+first 20 chars — these two collide under the old scheme
    assert.equal(String(a.findings[0].summary).slice(0, 20), String(b.findings[0].summary).slice(0, 20))
    assert.notEqual(hashReport(a), hashReport(b))
  })
  it('differs when a finding line changes', () => {
    const other = JSON.parse(JSON.stringify(base))
    other.findings[0].line = 2
    assert.notEqual(hashReport(base), hashReport(other))
  })
})

// ─── Runtime-observatory UI pure helpers ─────────────────────────────────────

describe('filterLiveEntries', () => {
  const entries = [
    { ts: 't1', type: 'read', tool: 'read_file', target: 'a.ts' },
    { ts: 't2', type: 'fix', tool: 'iterate_fix', target: 'b.ts' },
    { ts: 't3', type: 'rollback', tool: 'iterate_rollback', target: 'fix-1' },
    { ts: 't4', type: 'read', tool: 'read_file', target: 'c.ts' },
  ]
  it('returns a copy of all entries when type is empty', () => {
    const out = filterLiveEntries(entries, '')
    assert.deepEqual(out, entries)
    assert.notEqual(out, entries) // copy, not the same reference
  })
  it('filters by exact type', () => {
    const out = filterLiveEntries(entries, 'read')
    assert.deepEqual(out.map((e) => e.target), ['a.ts', 'c.ts'])
  })
  it('returns [] for an unknown type', () => {
    assert.deepEqual(filterLiveEntries(entries, 'prune'), [])
  })
  it('treats non-string / missing type as "match everything"', () => {
    assert.equal(filterLiveEntries(entries, undefined).length, 4)
    assert.equal(filterLiveEntries(entries, 5 as unknown as string).length, 4)
  })
  it('is defensive for non-array input', () => {
    assert.deepEqual(filterLiveEntries(null, 'read'), [])
    assert.deepEqual(filterLiveEntries({}, 'read'), [])
  })
  it('preserves the original (newest first) order', () => {
    const out = filterLiveEntries(entries, '')
    assert.deepEqual(out.map((e) => e.ts), ['t1', 't2', 't3', 't4'])
  })
})

describe('filterTimelineEntries', () => {
  const entries = [
    { timestamp: '2026-01-01T00:00:00.000Z', round: 2, type: 'atomic_fix', data: { file: 'b.ts' } },
    { timestamp: '2026-01-01T00:00:01.000Z', round: 1, type: 'round_start', data: { round: 1 } },
    { timestamp: '2026-01-01T00:00:02.000Z', round: 1, type: 'review_result', data: { count: 2 } },
    { timestamp: '2026-01-01T00:00:03.000Z', round: 2, type: 'revert', data: { id: 'f1' } },
  ]
  it('returns all entries newest first when no filters are set', () => {
    const out = filterTimelineEntries(entries, {})
    assert.deepEqual(out.map((e) => e.timestamp), [
      '2026-01-01T00:00:03.000Z',
      '2026-01-01T00:00:02.000Z',
      '2026-01-01T00:00:01.000Z',
      '2026-01-01T00:00:00.000Z',
    ])
  })
  it('filters by type', () => {
    const out = filterTimelineEntries(entries, { type: 'revert' })
    assert.equal(out.length, 1)
    assert.equal(out[0]!.type, 'revert')
  })
  it('filters by round (string-compared)', () => {
    const out = filterTimelineEntries(entries, { round: '1' })
    assert.equal(out.length, 2)
    for (const e of out) assert.equal(String(e.round), '1')
  })
  it('filters by case-insensitive search over type/round/data', () => {
    const out = filterTimelineEntries(entries, { search: 'b.ts' })
    assert.equal(out.length, 1)
    assert.equal(out[0]!.type, 'atomic_fix')
    const byType = filterTimelineEntries(entries, { search: 'REVIEW_RESULT' })
    assert.equal(byType.length, 1)
    assert.equal(byType[0]!.type, 'review_result')
  })
  it('combines type + round + search filters', () => {
    const out = filterTimelineEntries(entries, { type: 'round_start', round: '1', search: 'round_start' })
    assert.equal(out.length, 1)
    assert.equal(out[0]!.type, 'round_start')
  })
  it('returns [] when no entry matches', () => {
    assert.deepEqual(filterTimelineEntries(entries, { round: '9' }), [])
  })
  it('is defensive for non-array input and drops non-object entries', () => {
    assert.deepEqual(filterTimelineEntries(null, {}), [])
    assert.deepEqual(filterTimelineEntries([null, 42, 'x', ...entries], { type: 'revert' }), [
      entries[3],
    ])
  })
  it('still sorts newest first when timestamps are absent (localeCompare on "")', () => {
    const out = filterTimelineEntries(
      [{ type: 'a' }, { type: 'b', timestamp: '2026-01-01T00:00:00.000Z' }],
      {},
    )
    assert.equal(out.length, 2)
  })
  it('does not crash when a timeline entry data is circular during a search', () => {
    const cyclic: Record<string, unknown> = { file: 'b.ts' }
    cyclic.self = cyclic
    // The search must terminate without a RangeError/TypeError; the circular
    // data stringifies to "[object Object]" so it cannot match the query.
    const out = filterTimelineEntries([{ timestamp: 't', type: 'atomic_fix', data: cyclic }], { search: 'b.ts' })
    assert.deepEqual(out, [])
  })
  it('does not crash when data is a non-stringifiable primitive', () => {
    const out = filterTimelineEntries(
      [{ timestamp: 't', type: 'x', data: 42 }, { timestamp: 't2', type: 'x', data: 'plain' }],
      { search: 'plain' },
    )
    assert.equal(out.length, 1)
    assert.equal(out[0]!.data, 'plain')
  })
})

describe('serializeObservatoryExport', () => {
  it('produces valid JSON with exportedAt, manifest and live', () => {
    const manifest = { version: 1, goal: 'g', rounds: [] }
    const live = [{ type: 'read', target: 'a.ts' }]
    const parsed = JSON.parse(serializeObservatoryExport(manifest, live)) as {
      exportedAt: string
      manifest: Record<string, unknown>
      live: unknown[]
    }
    assert.equal(typeof parsed.exportedAt, 'string')
    assert.deepEqual(parsed.manifest, manifest)
    assert.deepEqual(parsed.live, live)
  })
  it('includes a parseable exportedAt stamp', () => {
    const before = Date.now()
    const parsed = JSON.parse(serializeObservatoryExport({}, [])) as { exportedAt: string }
    const stamp = Date.parse(parsed.exportedAt)
    assert.ok(Number.isFinite(stamp), 'exportedAt must be a parseable ISO timestamp')
    assert.ok(stamp >= before - 1000 && stamp <= Date.now() + 1000, 'exportedAt must be "now"')
  })
  it('guards a null manifest and non-array live', () => {
    const parsed = JSON.parse(serializeObservatoryExport(null, 'nope')) as {
      manifest: unknown
      live: unknown[]
    }
    assert.equal(parsed.manifest, null)
    assert.deepEqual(parsed.live, [])
  })
  it('never throws on a non-serializable manifest (cyclic)', () => {
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    const text = serializeObservatoryExport(cyclic, [])
    const parsed = JSON.parse(text) as { manifest: unknown }
    assert.equal(parsed.manifest, null)
  })
})

describe('latestPhase', () => {
  it('returns the last non-empty phase', () => {
    assert.equal(latestPhase(['plan', 'review', 'fix']), 'fix')
    assert.equal(latestPhase(['plan', 'review']), 'review')
  })
  it('skips blank / non-string entries', () => {
    assert.equal(latestPhase(['plan', '', '  review  ']), 'review')
    assert.equal(latestPhase(['', null, 42]), '')
  })
  it('returns "" for an empty or non-array input', () => {
    assert.equal(latestPhase([]), '')
    assert.equal(latestPhase(null), '')
    assert.equal(latestPhase('plan'), '')
  })
})

// ─── Exported core deep-scan helpers ─────────────────────────────────────────

describe('findFirstInObject', () => {
  const findGate = (o: Record<string, unknown>) => isQualityGateSnapshot(o)

  it('finds the first node satisfying the predicate', () => {
    const tree = { wrap: { nested: [{ nope: true }, { snapshot: snap('pass') }] } }
    const found = findFirstInObject(tree, findGate)
    assert.ok(found)
    assert.equal(found.overallStatus, 'pass')
  })

  it('sees through STRING-encoded JSON nodes (tool results / contents)', () => {
    const wrapped = findFirstInObject('  ' + JSON.stringify({ snapshot: snap('fail') }), findGate)
    assert.ok(wrapped)
    assert.equal(wrapped.overallStatus, 'fail')
    const asArray = findFirstInObject(JSON.stringify([{ snapshot: snap('pass') }]), findGate)
    assert.ok(asArray)
    assert.equal(asArray.overallStatus, 'pass')
  })

  it('returns null for plain / broken strings and primitives', () => {
    assert.equal(findFirstInObject('门禁已刷新', findGate), null)
    assert.equal(findFirstInObject('{"overallStatus":"pass"', findGate), null) // broken JSON text
    assert.equal(findFirstInObject('{"overallStatus":"pass"}', findGate), null) // parses, no match
    assert.equal(findFirstInObject(42, findGate), null)
    assert.equal(findFirstInObject(true, findGate), null)
    assert.equal(findFirstInObject(null, findGate), null)
  })

  it('keeps the circular-reference and depth guards', () => {
    const node: Record<string, unknown> = { name: 'root' }
    node.self = node
    assert.equal(findFirstInObject(node, findGate), null)
    const deep = { a: { b: { snapshot: snap('pass') } } }
    assert.equal(findFirstInObject(deep, findGate, undefined, 1), null)
    assert.ok(findFirstInObject(deep, findGate, undefined, 8))
  })
})

describe('latestToolResultNode', () => {
  const findGate = (n: unknown) => findFirstInObject(n, (o) => isQualityGateSnapshot(o))

  it('returns the newest matching toolCalls result (reverse chronological)', () => {
    const session = {
      toolCalls: [
        { tool: 'iterate_quality_gate', result: { snapshot: snap('pass') } },
        { tool: 'iterate_quality_gate', result: { snapshot: snap('fail') } },
      ],
    }
    const node = latestToolResultNode(session, 'iterate_quality_gate', findGate) as Record<string, any> | null
    assert.ok(node)
    assert.equal(node.snapshot.overallStatus, 'fail')
  })

  it('skips a junk LATEST result so an older valid one still surfaces', () => {
    const session = {
      toolCalls: [
        { tool: 'iterate_quality_gate', result: { snapshot: snap('pass') } },
        { tool: 'iterate_quality_gate', result: { error: 'boom' } },
      ],
    }
    const node = latestToolResultNode(session, 'iterate_quality_gate', findGate) as Record<string, any> | null
    assert.ok(node)
    assert.equal(node.snapshot.overallStatus, 'pass')
  })

  it('reads assistant message.tool_calls results too', () => {
    const session = {
      messages: [
        { role: 'assistant', tool_calls: [{ name: 'iterate_quality_gate', result: { snapshot: snap('pass') } }] },
      ],
    }
    const node = latestToolResultNode(session, 'iterate_quality_gate', findGate) as Record<string, any> | null
    assert.ok(node)
    assert.equal(node.snapshot.overallStatus, 'pass')
  })

  it('scans contents newest→oldest so a closing message never shadows an embedded payload', () => {
    const payload = JSON.stringify({ snapshot: snap('pass') })
    const session = { messages: [{ content: payload }, { content: '门禁已刷新，一切正常。' }] }
    assert.equal(latestToolResultNode(session, 'iterate_quality_gate', findGate), payload)
  })

  it('prefers the newest content when several messages embed a match', () => {
    const olderPayload = JSON.stringify({ snapshot: snap('pass') })
    const newerPayload = JSON.stringify({ snapshot: snap('fail') })
    const session = { messages: [{ content: olderPayload }, { content: newerPayload }] }
    assert.equal(latestToolResultNode(session, 'iterate_quality_gate', findGate), newerPayload)
  })

  it('returns null for non-object sessions or when nothing matches', () => {
    assert.equal(latestToolResultNode(null, 'iterate_quality_gate', findGate), null)
    assert.equal(latestToolResultNode('session', 'iterate_quality_gate', findGate), null)
    assert.equal(
      latestToolResultNode({ toolCalls: [{ tool: 'iterate_quality_gate', result: { error: 'boom' } }] }, 'iterate_quality_gate', findGate),
      null,
    )
    assert.equal(latestToolResultNode({ messages: [{ content: 'plain text' }] }, 'iterate_quality_gate', findGate), null)
  })
})

describe('currentRoundNumber', () => {
  it('reads the highest per-round number (normal-mode live-round aggregate)', () => {
    assert.equal(currentRoundNumber({ rounds: [{ round: 3 }, { round: 1 }] }), 3)
    assert.equal(currentRoundNumber({ rounds: [{ round: 2 }, { round: 5 }] }), 5)
  })

  it('falls back to the array length when round numbers are unusable', () => {
    assert.equal(currentRoundNumber({ rounds: [{}, {}] }), 2)
    assert.equal(currentRoundNumber({ rounds: [{ round: 0 }] }), 1)
    assert.equal(currentRoundNumber({ rounds: [null, 'x'] }), 2) // junk elements → length
  })

  it('returns 0 for non-array / missing rounds', () => {
    // Regression: `rounds: {}` threw `report.rounds is not iterable`.
    assert.equal(currentRoundNumber({ rounds: {} }), 0)
    assert.equal(currentRoundNumber({ rounds: 'junk' }), 0)
    assert.equal(currentRoundNumber({}), 0)
  })

  it('agrees with getCurrentRound on the same input', () => {
    const report = { rounds: [{ round: 4 }] }
    assert.equal(currentRoundNumber(report), getCurrentRound(report))
  })
})

// ─── Transcript extraction helpers (attachLive / extractTranscript) ─────────

describe('attachLive / extractTranscript', () => {
  it('attachLive copies the sibling live array without mutating the manifest', () => {
    const manifest = makeTranscriptManifest()
    const out = attachLive(manifest, { live: LIVE_SAMPLE })
    assert.ok(out)
    assert.notEqual(out, manifest) // defensive shallow copy
    assert.equal(safeLiveOf(out), LIVE_SAMPLE) // same array reference, copied on
    assert.equal((manifest as Record<string, unknown>).live, undefined) // input untouched
  })

  it('attachLive keeps the manifest unchanged when there is nothing to attach', () => {
    const manifest = makeTranscriptManifest()
    assert.equal(attachLive(manifest, {}), manifest)
    assert.equal(attachLive(manifest, { live: 'junk' }), manifest)
    assert.equal(attachLive(null, { live: LIVE_SAMPLE }), null)
    const withLive = { ...makeTranscriptManifest(), live: LIVE_SAMPLE }
    assert.equal(attachLive(withLive, { live: [{ ts: 'x' }] }), withLive) // already carries live
  })

  it('extractTranscript parses a STRING-wrapped manifest payload', () => {
    const manifest = makeTranscriptManifest()
    assert.deepEqual(extractTranscript(JSON.stringify(manifest)), manifest)
    assert.equal(extractTranscript(manifest), manifest) // raw object passes through
  })

  it('extractTranscript handles capture wrappers (live attached) and message wrappers', () => {
    const manifest = makeTranscriptManifest()
    const captured = extractTranscript({ operation: 'capture', transcript: manifest, live: LIVE_SAMPLE })
    assert.ok(captured)
    assert.equal(captured.version, manifest.version)
    assert.equal(safeLiveOf(captured), LIVE_SAMPLE)
    assert.equal(extractTranscript({ message: manifest }), manifest)
    assert.equal(extractTranscript({ content: [manifest] }), manifest)
  })

  it('extractTranscript returns null for non-JSON strings, primitives and cycles', () => {
    assert.equal(extractTranscript('plain text'), null)
    assert.equal(extractTranscript('{"broken'), null)
    assert.equal(extractTranscript(42), null)
    assert.equal(extractTranscript(null), null)
    const cycle: Record<string, unknown> = { name: 'root' }
    cycle.self = cycle
    assert.equal(extractTranscript(cycle), null)
  })
})

// ─── String-encoded session payloads (scanSessionFor* scanners) ─────────────

describe('string-encoded session payloads', () => {
  it('scanSessionForQualityGate reads a STRING-encoded tool result', () => {
    const session = { toolCalls: [{ tool: 'iterate_quality_gate', result: JSON.stringify({ snapshot: snap('pass') }) }] }
    const out = scanSessionForQualityGate(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.overallStatus, 'pass')
    assert.equal(out.dimensions.length, 2)
  })

  it('scanSessionForQualityGate reads STRING-encoded message content', () => {
    const session = { messages: [{ role: 'assistant', content: JSON.stringify({ snapshot: snap('fail') }) }] }
    const out = scanSessionForQualityGate(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.overallStatus, 'fail')
  })

  it('scanSessionForExperienceBank reads a STRING-encoded tool result', () => {
    const session = { toolCalls: [{ tool: 'iterate_experience', result: JSON.stringify(listResult) }] }
    const out = scanSessionForExperienceBank(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.count, 2)
    assert.equal(out.entries.length, 2)
  })

  it('scanSessionForDefenseEvents reads a STRING-encoded tool result', () => {
    const session = {
      toolCalls: [{
        tool: 'iterate_defense_events',
        result: JSON.stringify({ ok: true, kind: 'defense_events', operation: 'list', language: 'zh', count: 1, events: [eventRec], counts: eventCounts }),
      }],
    }
    const out = scanSessionForDefenseEvents(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.count, 1)
    assert.equal(out.counts.rollback, 2)
  })

  it('scanSessionForReport reads a STRING-encoded iterate_review result', () => {
    const report = makeReport()
    const session = { toolCalls: [{ tool: 'iterate_review', result: JSON.stringify({ report }) }] }
    // A string payload round-trips through JSON.parse, so assert deep equality
    // (the recovered report is a fresh object, not the original reference).
    assert.deepEqual(scanSessionForReport(session), report)
  })

  it('never false-positives on plain / broken non-JSON strings', () => {
    assert.equal(scanSessionForQualityGate({ toolCalls: [{ tool: 'iterate_quality_gate', result: '门禁已刷新' }] }), null)
    assert.equal(scanSessionForQualityGate({ messages: [{ content: '{"overallStatus":"pass"' }] }), null)
    assert.equal(scanSessionForReport({ toolCalls: [{ tool: 'iterate_review', result: 'not json at all' }] }), null)
  })
})

// ─── Message content fallback recency ────────────────────────────────────────

describe('message content fallback recency', () => {
  it('a conversational closing message does not shadow an earlier embedded result', () => {
    // Regression: [{content:'{"overallStatus":…}'},{content:'门禁已刷新'}] → null.
    const session = {
      messages: [
        { content: JSON.stringify({ snapshot: snap('pass') }) },
        { content: '门禁已刷新' },
      ],
    }
    const out = scanSessionForQualityGate(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.overallStatus, 'pass')
  })

  it('prefers the newest embedded result when several contents carry one', () => {
    const session = {
      messages: [
        { content: JSON.stringify({ snapshot: snap('pass') }) },
        { content: JSON.stringify({ snapshot: snap('fail') }) },
      ],
    }
    const out = scanSessionForQualityGate(session) as Record<string, any> | null
    assert.ok(out)
    assert.equal(out.overallStatus, 'fail')
  })
})

// ─── Parallel tool-call recency (within one assistant message) ──────────────

describe('parallel tool-call recency', () => {
  it('the NEWER of two parallel iterate_review calls wins', () => {
    // Regression: tool_calls were scanned forward, so the OLDER result won
    // ("Prefers the most recent one" was contradicted).
    const olderReport = { ...makeReport(), marker: 'OLD' }
    const newerReport = { ...makeReport(), marker: 'NEW' }
    const session = {
      messages: [{
        tool_calls: [
          { function: { name: 'iterate_review', arguments: JSON.stringify({ report: olderReport }) } },
          { function: { name: 'iterate_review', arguments: JSON.stringify({ report: newerReport }) } },
        ],
      }],
    }
    const found = scanSessionForReport(session) as { marker?: string } | null
    assert.ok(found)
    assert.equal(found.marker, 'NEW')
  })

  it('the NEWER of two parallel iterate_transcript calls wins', () => {
    const olderManifest = { ...makeTranscriptManifest(), marker: 'OLD' }
    const newerManifest = { ...makeTranscriptManifest(), marker: 'NEW' }
    const session = {
      messages: [{
        tool_calls: [
          { arguments: JSON.stringify({ operation: 'capture', transcript: olderManifest }) },
          { arguments: JSON.stringify({ operation: 'capture', transcript: newerManifest }) },
        ],
      }],
    }
    const found = scanSessionForTranscript(session) as { marker?: string } | null
    assert.ok(found)
    assert.equal(found.marker, 'NEW')
  })
})

// ─── TRIAGE_VERDICTS as the verdict source of truth ─────────────────────────

describe('TRIAGE_VERDICTS as the verdict source of truth', () => {
  it('lists exactly the three triage verdicts every shortcut maps into', () => {
    assert.deepEqual([...TRIAGE_VERDICTS], ['keep', 'skip', 'ignore'])
    for (const v of Object.values(VERDICT_SHORTCUTS)) {
      assert.ok(TRIAGE_VERDICTS.includes(v))
    }
  })

  it('keyToVerdict rejects shortcut entries outside TRIAGE_VERDICTS', () => {
    const shortcuts = VERDICT_SHORTCUTS as Record<string, string>
    shortcuts.bogus_key = 'bogus'
    try {
      assert.equal(keyToVerdict('bogus_key'), null)
    } finally {
      delete shortcuts.bogus_key
    }
    // The genuine mappings still resolve after the guard.
    assert.equal(keyToVerdict('y'), 'keep')
    assert.equal(keyToVerdict('n'), 'skip')
    assert.equal(keyToVerdict('a'), 'ignore')
    assert.equal(keyToVerdict('x'), null)
  })

  it('batchSetVerdict and setAllVerdicts share the same validation', () => {
    const state: Record<string, 'keep' | 'skip' | 'ignore'> = { '0': 'keep' }
    assert.equal(batchSetVerdict(state, [0], 'bogus' as 'keep' | 'skip' | 'ignore'), state)
    assert.equal(setAllVerdicts(state, 'bogus' as 'keep' | 'skip' | 'ignore'), state)
    assert.deepEqual(setAllVerdicts(state, 'skip'), { '0': 'skip' })
    assert.deepEqual(countVerdicts(setAllVerdicts(state, 'ignore')), { keep: 0, skip: 0, ignore: 1 })
  })
})

// ─── Command-center normalizers (edge inputs) ───────────────────────────────

describe('command-center normalizers (edge inputs)', () => {
  it('computeSummaryFromFindings tolerates empty, junk and non-array input', () => {
    // `byDimension` is a null-prototype map (prototype-pollution guard), so the
    // deep-equalities below compare plain-object copies of it.
    const empty = { totalFindings: 0, critical: 0, high: 0, medium: 0, low: 0, byDimension: {} }
    const plain = (s: any) => ({ ...s, byDimension: { ...s.byDimension } })
    assert.deepEqual(plain(computeSummaryFromFindings([] as unknown as Record<string, unknown>[])), empty)
    assert.deepEqual(plain(computeSummaryFromFindings({} as unknown as Record<string, unknown>[])), empty)

    const junk = computeSummaryFromFindings(
      [null, 42, 'x', { severity: 'high', dimension: 'security' }, { severity: 'blocker' }] as unknown as Record<string, unknown>[],
    )
    assert.equal(junk.totalFindings, 5) // length counts every element…
    assert.equal(junk.high, 1) // …while junk is skipped for severity
    assert.equal(junk.critical, 0)
    assert.deepEqual({ ...junk.byDimension }, { security: 1, unknown: 1 })
    // …and the map must not inherit Object.prototype keys (a `__proto__`
    // finding would otherwise have been able to write to it).
    assert.equal(Object.getPrototypeOf(junk.byDimension), null)
    assert.equal((junk.byDimension as any).constructor, undefined)
  })

  it('normalizeQualityGateSnapshot degrades null / junk fields to defaults', () => {
    const empty = normalizeQualityGateSnapshot(null) as Record<string, any>
    assert.equal(empty.overallStatus, 'pending')
    assert.equal(empty.overallScore, 0)
    assert.equal(empty.failReason, null)
    assert.deepEqual(empty.dimensions, [])

    const junk = normalizeQualityGateSnapshot({
      overallStatus: 'bogus',
      overallScore: 'high',
      verificationPassRate: Number.NaN,
      totalFindings: 7,
      dimensions: [null, 'x', { dimension: 'correctness', score: 3, status: 'bogus' }],
    }) as Record<string, any>
    assert.equal(junk.overallStatus, 'pending')
    assert.equal(junk.overallScore, 0)
    assert.equal(junk.verificationPassRate, 0)
    assert.equal(junk.totalFindings, 7)
    assert.equal(junk.dimensions.length, 3)
    assert.deepEqual(junk.dimensions[0], { dimension: '', convergenceRate: 0, findingsCount: 0, fixedCount: 0, score: 0, status: 'warn' })
    assert.equal(junk.dimensions[2].dimension, 'correctness')
    assert.equal(junk.dimensions[2].score, 3)
    assert.equal(junk.dimensions[2].status, 'warn') // unknown status degrades to warn
  })

  it('normalizeExperienceBankResult tolerates junk entries and field types', () => {
    const empty = normalizeExperienceBankResult(null) as Record<string, any>
    assert.equal(empty.operation, '')
    assert.equal(empty.count, 0)
    assert.equal(empty.added, false)
    assert.deepEqual(empty.entries, [])

    const junk = normalizeExperienceBankResult({
      operation: 'list',
      count: 'two',
      added: 1,
      entries: [null, 'x', { id: 'e1', hitCount: 'many', files: [1, 'a'], tags: null }],
    }) as Record<string, any>
    assert.equal(junk.count, 0)
    assert.equal(junk.added, false)
    assert.equal(junk.entries.length, 3)
    assert.deepEqual(junk.entries[0], {
      id: '', timestamp: '', dimension: '', pattern: '', description: '',
      verifiedFix: '', findingSummary: '', severity: '', hitCount: 0,
      lastHitAt: null, files: [], tags: [],
    })
    assert.equal(junk.entries[2].id, 'e1')
    assert.equal(junk.entries[2].hitCount, 0)
    assert.deepEqual(junk.entries[2].files, ['', 'a'])
    assert.deepEqual(junk.entries[2].tags, [])

    // A `get`/`add` result with a junk entry degrades to an empty list.
    const noEntry = normalizeExperienceBankResult({ operation: 'get', entry: null }) as Record<string, any>
    assert.deepEqual(noEntry.entries, [])

    // The shared entry normalizer backs both bank and match shapes.
    assert.deepEqual(normalizeExperienceEntry(null), {
      id: '', timestamp: '', dimension: '', pattern: '', description: '',
      verifiedFix: '', findingSummary: '', severity: '', hitCount: 0,
      lastHitAt: null, files: [], tags: [],
    })
  })

  it('normalizeExperienceMatchResult tolerates junk matches and clamps scores', () => {
    const empty = normalizeExperienceMatchResult(null) as Record<string, any>
    assert.equal(empty.operation, 'match')
    assert.equal(empty.count, 0)
    assert.equal(empty.considered, 0)
    assert.equal(empty.findings, 0)
    assert.equal(empty.totalHits, 0)
    assert.deepEqual(empty.matches, [])

    const junk = normalizeExperienceMatchResult({
      operation: 'match',
      count: 'many',
      considered: 7,
      findings: 'four',
      matches: [
        null,
        { findingIndex: 'x', score: -5, reasons: ['ok', 3], matchedFields: [null], entry: null },
        { findingIndex: 2, score: 999, reasons: 'bad', matchedFields: ['text'], entry: { id: 'e1', pattern: 'p', hitCount: 'x' } },
      ],
    }) as Record<string, any>
    assert.equal(junk.count, 0)
    assert.equal(junk.considered, 7)
    assert.equal(junk.findings, 0)
    assert.equal(junk.matches.length, 3)
    assert.equal(junk.matches[0].score, 0)
    assert.deepEqual(junk.matches[0].reasons, [])
    assert.equal(junk.matches[0].entry.id, '')
    assert.equal(junk.matches[1].score, 0, 'negative scores clamp to 0')
    assert.deepEqual(junk.matches[1].reasons, ['ok', ''])
    assert.deepEqual(junk.matches[1].matchedFields, [''])
    assert.equal(junk.matches[2].findingIndex, 2)
    assert.equal(junk.matches[2].score, 100, 'scores above 100 clamp to 100')
    assert.deepEqual(junk.matches[2].reasons, [])
    assert.deepEqual(junk.matches[2].matchedFields, ['text'])
    assert.equal(junk.matches[2].entry.id, 'e1')
    assert.equal(junk.matches[2].entry.hitCount, 0)
  })

  it('normalizeDefenseEventsResult tolerates junk counts and event elements', () => {
    const empty = normalizeDefenseEventsResult(null) as Record<string, any>
    assert.equal(empty.operation, '')
    assert.equal(empty.count, 0)
    assert.deepEqual(empty.counts, { precondition_failed: 0, rollback: 0, invariant_violated: 0, assumption_falsified: 0 })
    assert.deepEqual(empty.events, [])

    const junk = normalizeDefenseEventsResult({
      operation: 'list',
      count: 'many',
      counts: { rollback: -1, invariant_violated: 'x', precondition_failed: 2, bogus_type: 9 },
      events: [null, 'x', { id: 'd1', round: '2', type: 'rollback', line: 0 }],
    }) as Record<string, any>
    assert.equal(junk.count, 0)
    // Negative / non-numeric counts degrade to 0; unknown keys are dropped.
    assert.deepEqual(junk.counts, { precondition_failed: 2, rollback: 0, invariant_violated: 0, assumption_falsified: 0 })
    assert.equal(junk.events.length, 3)
    assert.equal(junk.events[0].type, '')
    assert.equal(junk.events[2].round, 0)
    assert.equal(junk.events[2].line, null) // line 0 is not a usable position
  })
})

// ═══ Gap-fix helpers ═══════════════════════════════════════════════════════
//
// These lock the copy-to-instruction contract: every paste-able payload the
// client generates must match the target tool's parameter schema, and the
// startup text must be an instruction (dsh exposes NO command API to plugins,
// so a `/iterate` slash command can never exist).

/** Extract the first ```json fenced block from an instruction, if any. */
function jsonBlockOf(text: string): Record<string, unknown> | null {
  const m = /```json\n([\s\S]*?)```/.exec(text)
  if (!m) return null
  try {
    const parsed = JSON.parse(m[1]!)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

// ─── #1 startup instructions ────────────────────────────────────────────────

describe('startup instructions (gap #1)', () => {
  it('are natural-language instructions, never slash commands', () => {
    // `src/index.ts` registers 17 tools + a system prompt only; there is no
    // command registry, so a copied `/iterate` would paste into a command that
    // does not exist.
    for (const text of [START_INSTRUCTION_FULL, START_INSTRUCTION_REVIEW_ONLY]) {
      assert.ok(text.trim().length > 0)
      assert.ok(!text.startsWith('/'), `startup copy must not look like a slash command: ${text.slice(0, 40)}`)
      assert.match(text, /workflow/, 'must route through the `workflow` tool the skill prompt teaches')
    }
  })

  it('the registered set exposes both modes', () => {
    assert.equal(START_INSTRUCTIONS.full, START_INSTRUCTION_FULL)
    assert.equal(START_INSTRUCTIONS.reviewOnly, START_INSTRUCTION_REVIEW_ONLY)
    assert.match(START_INSTRUCTION_FULL, /"normal"/)
    assert.match(START_INSTRUCTION_REVIEW_ONLY, /"dry-run"/)
  })

  it('the full instruction preflights validation.commands', () => {
    // The full-loop CTA is the one place a first-time user is guaranteed to
    // read; it must surface the zero-verification hazard (gap #2's client half).
    assert.match(START_INSTRUCTION_FULL, /validation\.commands/)
    assert.match(START_INSTRUCTION_FULL, /iterate_config/)
  })
})

// ─── v3.14 scoped dry-run review (right-click menu) ─────────────────────────

describe('buildScopedReviewInstruction (v3.14)', () => {
  it('narrows a dry-run to one file and names the line when given', () => {
    const text = buildScopedReviewInstruction({ file: 'src/app.ts', line: 42 })
    assert.match(text, /仅评审/)
    assert.match(text, /dry-run/)
    assert.match(text, /src\/app\.ts/)
    assert.match(text, /第 42 行/)
    assert.match(text, /workflow/)
    assert.match(text, /不要调用 `iterate_fix`/)
  })

  it('narrows a dry-run to one directory', () => {
    const text = buildScopedReviewInstruction({ dir: 'packages/core' })
    assert.match(text, /packages\/core/)
    assert.match(text, /目录/)
    assert.ok(!text.includes('第 '), 'a directory scope has no line clause')
  })

  it('returns an empty string for an empty scope (never a partial instruction)', () => {
    assert.equal(buildScopedReviewInstruction({}), '')
    assert.equal(buildScopedReviewInstruction(undefined as unknown as Record<string, unknown>), '')
    assert.equal(buildScopedReviewInstruction({ file: '' }), '')
    assert.equal(buildScopedReviewInstruction({ dir: '' }), '')
    assert.match(buildScopedReviewInstruction({ file: 'a.ts', dir: 'b' }), /a\.ts/, 'a non-empty file scope wins over a directory scope')
  })

  it('file wins over directory when both are present', () => {
    assert.match(buildScopedReviewInstruction({ file: 'a.ts', dir: 'b' }), /a\.ts/)
  })

  it('a zero / negative line is omitted', () => {
    assert.ok(!buildScopedReviewInstruction({ file: 'a.ts', line: 0 }).includes('第'))
    assert.ok(!buildScopedReviewInstruction({ file: 'a.ts', line: -1 }).includes('第'))
  })
})

// ─── #5 dashboard run state ─────────────────────────────────────────────────

describe('dashboardRunState (gap #5)', () => {
  it('reports empty when there is no manifest at all', () => {
    assert.deepEqual(dashboardRunState(null), { state: 'empty', round: 0, phase: '', stoppedReason: '' })
    assert.equal(dashboardRunState(undefined).state, 'empty')
    assert.equal(dashboardRunState('junk').state, 'empty')
  })

  it('reports running (with round + phase) while the run is active', () => {
    const state = dashboardRunState({ active: true, round: 2, maxRounds: 5, phases: ['plan', 'review'] })
    assert.equal(state.state, 'running')
    assert.equal(state.round, 2)
    assert.equal(state.phase, 'review')
    assert.equal(state.stoppedReason, '')
  })

  it('reports done once the run is no longer active', () => {
    const state = dashboardRunState({ active: false, round: 3, phases: ['report'], stoppedReason: 'converged' })
    assert.equal(state.state, 'done')
    assert.equal(state.round, 3)
    assert.equal(state.stoppedReason, 'converged')
    assert.equal(state.phase, 'report')
  })

  it('clamps a junk round to 1 instead of rendering Round 0', () => {
    assert.equal(dashboardRunState({ active: true, round: 'nope' }).round, 1)
    assert.equal(dashboardRunState({ active: true, round: -4 }).round, 1)
  })
})

// ─── #6 validations normalization ───────────────────────────────────────────

describe('validations contract (gap #6)', () => {
  it('keeps only well-formed rows and drops junk', () => {
    const rows = normalizeValidations([
      { round: 2, command: 'npm test', exitCode: 1, allowed: false, rejectReason: 'unit failures' },
      { round: '3', command: 'npm run lint', exitCode: 0, allowed: true },
      { round: 0, command: '', allowed: false }, // no command → dropped
      null,
      'junk',
      { round: 1, command: 'npm run build', exitCode: 'x', allowed: false }, // exitCode → null
    ])
    assert.equal(rows.length, 3)
    assert.deepEqual(rows[0], { round: 2, command: 'npm test', exitCode: 1, allowed: false, rejectReason: 'unit failures' })
    assert.deepEqual(rows[1], { round: 3, command: 'npm run lint', exitCode: 0, allowed: true })
    assert.deepEqual(rows[2], { round: 1, command: 'npm run build', exitCode: null, allowed: false })
  })

  it('non-array input degrades to []', () => {
    assert.deepEqual(normalizeValidations(null), [])
    assert.deepEqual(normalizeValidations({}), [])
    assert.deepEqual(normalizeValidations('x'), [])
  })

  it('normalizeTranscript exposes the rows on the manifest', () => {
    const t = normalizeTranscript({
      active: true,
      validations: [{ round: 1, command: 'npm test', exitCode: 0, allowed: true }],
    }) as { validations: Array<Record<string, unknown>> }
    assert.equal(t.validations.length, 1)
    assert.equal(t.validations[0]!.command, 'npm test')
    // Absent field still yields an array (the UI branches on length, not null).
    assert.deepEqual((normalizeTranscript({}) as { validations: unknown[] }).validations, [])
  })

  it('an aborted_by_validation manifest keeps its reason so the UI can highlight', () => {
    const t = normalizeTranscript({ stoppedReason: 'aborted_by_validation' }) as { stoppedReason: string }
    assert.equal(t.stoppedReason, 'aborted_by_validation')
  })
})

// ─── #7 triage write-back loop ──────────────────────────────────────────────

describe('triage readback instruction (gap #7)', () => {
  it('names iterate_triage with operation list', () => {
    const text = buildTriageReadbackInstruction()
    assert.match(text, /iterate_triage/)
    assert.deepEqual(jsonBlockOf(text), { operation: 'list' })
  })

  it('the apply instruction still drives a validated write', () => {
    const text = buildApplyInstruction([{ file: 'src/a.ts', dimension: 'security', reason: 'r' }])
    assert.deepEqual(jsonBlockOf(text)?.operation, 'apply')
    assert.match(text, /iterate_triage/)
  })
})

// ─── #8 config fields + field instruction ───────────────────────────────────

describe('config field picker (gap #8)', () => {
  it('CONFIG_EDIT_FIELDS includes validation.commands with an explicit empty warning', () => {
    const field = configFieldByKey('validation.commands')
    assert.ok(field, 'validation.commands must be selectable in the settings UI')
    assert.match(field!.hint.zh, /npm test/)
    assert.match(field!.hint.zh, /不验证/)
    // The settings picker renders the hint in the UI language, so the en copy
    // must carry the same empty-array warning (the P0 this field exists for).
    assert.match(field!.hint.en, /npm test/)
    assert.match(field!.hint.en, /no verification/)
  })

  it('CONFIG_EDIT_FIELDS is fully bilingual (label + hint, both languages)', () => {
    assert.ok(CONFIG_EDIT_FIELDS.length >= 10, 'field list must not shrink silently')
    const CJK = /[\u4e00-\u9fff]/
    for (const f of CONFIG_EDIT_FIELDS) {
      for (const part of ['label', 'hint'] as const) {
        for (const lang of ['zh', 'en'] as const) {
          const value = f[part][lang]
          assert.ok(value.trim().length > 0, `${f.key}.${part}.${lang} must be non-empty`)
        }
        // The en half must be actually English: no Chinese may leak through.
        assert.ok(!CJK.test(f[part].en), `${f.key}.${part}.en still contains Chinese: ${f[part].en}`)
      }
      // Labels are words in both languages; hints may be language-neutral
      // tokens ("true / false"), so only labels must differ AND stay Chinese.
      assert.ok(CJK.test(f.label.zh), `${f.key}.label.zh must stay Chinese`)
      assert.notEqual(f.label.zh, f.label.en, `${f.key}.label must actually be translated`)
    }
  })

  it('buildConfigReadInstruction asks the model to echo a full read', () => {
    const text = buildConfigReadInstruction()
    assert.match(text, /iterate_config/)
    assert.match(text, /"operation": "read"/)
    assert.match(text, /config/)
    // Model-facing contract text — stays Chinese like every other builder.
    assert.match(text, /回读当前生效配置/)
  })

  it('isEffectiveConfig accepts a real config and rejects impostors', () => {
    assert.equal(isEffectiveConfig(null), false)
    assert.equal(isEffectiveConfig([1, 2, 3]), false)
    assert.equal(isEffectiveConfig({ goal: 'x' }), false, 'one stray key is not a config')
    assert.equal(isEffectiveConfig({ operation: 'write', updates: { max_rounds: 5 } }), false, 'a write payload is not a config')
    assert.equal(
      isEffectiveConfig({ goal: 'x', dimensions: ['correctness'], max_rounds: 3, language: 'zh' }),
      true,
      'the effective config (defaults + file) carries several known sections',
    )
  })

  it('scanSessionForConfigRead returns the newest full iterate_config result', () => {
    const cfgA = { goal: 'old', dimensions: [], max_rounds: 3 }
    const cfgB = { goal: 'new', dimensions: ['correctness'], max_rounds: 5, validation: { commands: ['npm test'] } }
    const session = {
      toolCalls: [
        { tool: 'iterate_config', result: { found: true, config: cfgA } },
        { tool: 'iterate_config', result: { found: true, config: cfgB } },
      ],
    }
    assert.deepEqual(scanSessionForConfigRead(session), cfgB, 'newest read wins')
    // A write result reports the post-write config — that is the read-back too.
    assert.deepEqual(
      scanSessionForConfigRead({ toolCalls: [{ tool: 'iterate_config', result: { operation: 'write', ok: true, config: cfgA } }] }),
      cfgA,
    )
  })

  it('scanSessionForConfigRead falls back to a deep scan without the envelope', () => {
    const cfg = { goal: 'g', dimensions: ['security'], max_rounds: 4, language: 'en' }
    assert.deepEqual(scanSessionForConfigRead({ snapshot: cfg }), cfg)
    assert.equal(scanSessionForConfigRead({}), null)
    assert.equal(scanSessionForConfigRead(null), null)
  })

  it('scanSessionForConfigRead ignores section-only reads (a slice is not the config)', () => {
    const session = {
      toolCalls: [
        { tool: 'iterate_config', result: { found: true, section: 'validation', data: { commands: ['npm test'] } } },
      ],
    }
    assert.equal(scanSessionForConfigRead(session), null)
  })

  it('configValueByPath resolves dotted field keys and reports misses', () => {
    const config = { validation: { commands: ['npm test'] }, review: { scope: 'full' }, max_rounds: 5 }
    assert.deepEqual(configValueByPath(config, 'validation.commands'), { resolved: true, value: ['npm test'] })
    assert.deepEqual(configValueByPath(config, 'review.scope'), { resolved: true, value: 'full' })
    assert.deepEqual(configValueByPath(config, 'max_rounds'), { resolved: true, value: 5 })
    assert.deepEqual(configValueByPath(config, 'atomic.max_lines'), { resolved: false, value: undefined })
    // Non-object intermediate, null config and prototype keys never resolve.
    assert.equal(configValueByPath({ review: 'full' }, 'review.scope').resolved, false)
    assert.equal(configValueByPath(null, 'goal').resolved, false)
    assert.equal(configValueByPath({}, '__proto__').resolved, false)
  })

  it('also lists language and personalization.known_intentional', () => {
    assert.ok(configFieldByKey('language'))
    assert.ok(configFieldByKey('personalization.known_intentional'))
    assert.equal(configFieldByKey('nope'), null)
    assert.equal(configFieldByKey(''), null)
  })

  it('the guide warns about running with no verification commands', () => {
    const guide = buildConfigEditGuide()
    assert.match(guide, /validation\.commands/)
    assert.match(guide, /不被保护|不受任何测试保护/)
    assert.match(guide, /选字段/)
  })

  it('buildConfigFieldInstruction emits an iterate_config write payload', () => {
    const text = buildConfigFieldInstruction('max_rounds', 5)
    const payload = jsonBlockOf(text)
    assert.ok(payload)
    assert.equal(payload!.operation, 'write')
    assert.deepEqual((payload!.updates as Record<string, unknown>).max_rounds, 5)
    assert.match(text, /iterate_config/)
    assert.match(text, /备份/)
  })

  it('omitted values become an explicit model-filled placeholder', () => {
    const payload = jsonBlockOf(buildConfigFieldInstruction('validation.commands'))
    assert.deepEqual(payload!.updates, { 'validation.commands': CONFIG_VALUE_PLACEHOLDER })
    assert.match(CONFIG_VALUE_PLACEHOLDER, /由模型填写/)
  })

  it('every listed field round-trips through the instruction builder', () => {
    for (const f of CONFIG_EDIT_FIELDS) {
      const payload = jsonBlockOf(buildConfigFieldInstruction(f.key))
      assert.ok(payload, `no payload for ${f.key}`)
      assert.deepEqual(Object.keys(payload!.updates as object), [f.key])
      assert.match(buildConfigFieldInstruction(f.key), new RegExp(f.key.replace(/\./g, '\\.')))
    }
  })
})

// ─── #10 instruction payloads vs tool schemas ───────────────────────────────

describe('instruction payloads match tool schemas (gap #10)', () => {
  const requiredFixParams = ['file', 'content', 'finding', 'round']

  it('buildFixInstruction carries all four required iterate_fix params', () => {
    const text = buildFixInstruction(makeFinding())
    const payload = jsonBlockOf(text)
    assert.ok(payload, 'must emit a JSON call block')
    for (const p of requiredFixParams) assert.ok(p in payload!, `missing required param ${p}`)
    // …and the two model-supplied ones are explicitly placeholders.
    assert.match(String(payload!.content), /由模型填写/)
    assert.deepEqual(payload!.round, '<由模型填写：当前迭代轮次（≥1 的整数）>')
    assert.match(text, /iterate_fix/)
    assert.match(text, /force/)
  })

  it('buildFixInstruction fills round when the UI knows it', () => {
    const payload = jsonBlockOf(buildFixInstruction(makeFinding(), { round: 3 }))
    assert.equal(payload!.round, 3)
  })

  it('buildFixInstruction refuses a finding without a file', () => {
    assert.equal(buildFixInstruction({ summary: 'x' }), '')
  })

  it('buildAssignFixesInstruction says one call per finding (no array param)', () => {
    const text = buildAssignFixesInstruction([makeFinding(), makeFinding({ file: 'src/b.ts' })])
    assert.match(text, /iterate_fix/)
    assert.match(text, /一次/)
    assert.match(text, /一个/, 'must state that iterate_fix takes exactly one finding')
    const block = jsonBlockOf(text)
    assert.ok(Array.isArray(block), 'the payload is a LIST of findings, not a fake single call')
    assert.equal((block as unknown as unknown[]).length, 2)
    assert.ok(!('content' in (block as object)), 'an array payload cannot carry content — hence the staged text')
  })

  it('buildAssignFixesInstruction returns empty for no findings', () => {
    assert.equal(buildAssignFixesInstruction([]), '')
    assert.equal(buildAssignFixesInstruction([null] as never), '')
  })

  it('buildArchitecturalFixInstruction keeps force:true but lists required params', () => {
    const text = buildArchitecturalFixInstruction([makeFinding()])
    assert.match(text, /force/)
    for (const p of requiredFixParams) assert.ok(text.includes(p), `missing ${p}`)
    assert.match(text, /iterate_fix/)
  })

  it('checkpoint resume/clear payloads carry ONLY the operation', () => {
    // `maxRounds`/`mode`/`round` are save-side inputs; `maxRounds: null` was
    // an invalid-integer field on a positive-integer schema.
    assert.deepEqual(jsonBlockOf(buildCheckpointResumeInstruction()), { operation: 'resume' })
    assert.deepEqual(jsonBlockOf(buildCheckpointClearInstruction()), { operation: 'clear' })
    assert.match(buildCheckpointResumeInstruction(), /iterate_checkpoint/)
  })

  it('quality-gate query/clear payloads carry an operation enum value', () => {
    assert.deepEqual(jsonBlockOf(buildQualityGateQueryInstruction()), { operation: 'read' })
    assert.deepEqual(jsonBlockOf(buildQualityGateClearInstruction()), { operation: 'clear' })
    assert.match(buildQualityGateQueryInstruction(), /iterate_quality_gate/)
  })

  it('rollback payload is exactly { id }', () => {
    assert.deepEqual(jsonBlockOf(buildRollbackInstruction('fix-7')), { id: 'fix-7' })
    assert.match(buildRollbackInstruction('fix-7'), /iterate_rollback/)
  })

  it('experience / defense-events list payloads use their operations', () => {
    assert.deepEqual(jsonBlockOf(buildExperienceListInstruction()), { operation: 'list' })
    assert.deepEqual(jsonBlockOf(buildDefenseEventsListInstruction()), { operation: 'list' })
    assert.match(buildExperienceListInstruction(), /iterate_experience/)
    assert.match(buildDefenseEventsListInstruction(), /iterate_defense_events/)
  })

  it('buildExperienceMatchInstruction carries the findings as JSON and never emits an invalid payload', () => {
    const findings = [
      { file: 'src/a.ts', line: 12, dimension: 'correctness', severity: 'high', summary: 'null deref' },
      { file: 'src/b.ts', dimension: 'security', summary: 'header injection' },
    ]
    const text = buildExperienceMatchInstruction(findings)
    assert.match(text, /iterate_experience/)
    assert.match(text, /match/)
    assert.deepEqual(jsonBlockOf(text), { operation: 'match', findings })

    // Empty / non-array findings degrade to an empty array, still valid JSON.
    assert.deepEqual(jsonBlockOf(buildExperienceMatchInstruction([])), { operation: 'match', findings: [] })
    assert.deepEqual(jsonBlockOf(buildExperienceMatchInstruction(undefined)), { operation: 'match', findings: [] })
    assert.deepEqual(jsonBlockOf(buildExperienceMatchInstruction('bad' as unknown as unknown[])), { operation: 'match', findings: [] })
  })
})

// ─── #11 export extras ──────────────────────────────────────────────────────

describe('serializeObservatoryExport extras (gap #11)', () => {
  it('includes the four on-disk artifacts when supplied', () => {
    const extras = {
      qualityGate: { overallStatus: 'pass' },
      experienceBank: { entries: [] },
      defenseEvents: { counts: {} },
      report: { findings: [] },
    }
    const parsed = JSON.parse(serializeExportWithExtras({ version: 1 }, [], extras)) as Record<string, unknown>
    for (const key of EXPORT_EXTRA_KEYS) assert.ok(key in parsed, `missing ${key} in export`)
    assert.deepEqual(parsed.qualityGate, extras.qualityGate)
    assert.deepEqual(parsed.report, extras.report)
  })

  it('stays shape-stable when extras are absent / partial / undefined', () => {
    const bare = JSON.parse(serializeExportWithExtras({ version: 1 }, [])) as Record<string, unknown>
    for (const key of EXPORT_EXTRA_KEYS) assert.ok(!(key in bare), `${key} must be omitted, not null, when unknown`)
    const partial = JSON.parse(
      serializeExportWithExtras(null, [], { qualityGate: null, report: undefined, experienceBank: 'junk' } as never),
    ) as Record<string, unknown>
    assert.ok('qualityGate' in partial, 'explicit null is preserved')
    assert.ok(!('report' in partial), 'undefined is dropped')
    assert.equal(partial.experienceBank, 'junk')
    assert.ok(!('defenseEvents' in partial))
  })

  it('ignores unknown extra keys and non-object extras', () => {
    const parsed = JSON.parse(
      serializeExportWithExtras({}, [], { evil: 1, qualityGate: { ok: true } } as never),
    ) as Record<string, unknown>
    assert.ok(!('evil' in parsed))
    // exportedAt is a wall-clock stamp — two calls can straddle a millisecond
    // boundary, so compare the shape sans the timestamp (regression: flaky).
    const stripExportedAt = (raw: string): Record<string, unknown> => {
      const o = JSON.parse(raw) as Record<string, unknown>
      delete o.exportedAt
      return o
    }
    assert.deepEqual(
      stripExportedAt(serializeExportWithExtras({}, [], 'junk' as never)),
      stripExportedAt(serializeExportWithExtras({}, [], undefined)),
    )
  })

  it('keeps the cyclic fallback', () => {
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    const parsed = JSON.parse(serializeExportWithExtras(cyclic, [], { report: cyclic })) as { manifest: unknown }
    assert.equal(parsed.manifest, null)
  })
})

// ─── #13 cross-round comparison ─────────────────────────────────────────────

describe('buildRoundComparison (gap #13)', () => {
  const report = {
    findings: [
      { round: 1, severity: 'high' },
      { round: 1, severity: 'critical' },
      { round: 2, severity: 'high' },
      { severity: 'low' }, // round 0 → dropped
    ],
  }

  it('builds one sorted row per round', () => {
    const rows = buildRoundComparison(report, [])
    assert.deepEqual(rows.map((r) => r.round), [1, 2])
    assert.equal(rows[0]!.findings, 2)
    // Findings carry no `status` — `fixed` comes only from the fixes argument.
    assert.equal(rows[0]!.fixed, 0)
    assert.deepEqual(rows[0]!.severities, { high: 1, critical: 1 })
    assert.deepEqual(rows[1]!.severities, { high: 1 })
    assert.deepEqual(rows[0]!.validations, [])
  })

  it('counts successful fixes per round from the fixes argument', () => {
    const fixes = [
      { round: 1, success: true },
      { round: 1, success: false }, // failed fix does not count
      { round: 2, success: true },
      { round: 2, success: true },
      { round: 9, success: true }, // a round with no findings still gets a row
      null, // junk row dropped
      { round: 'x', success: true }, // non-numeric round dropped
    ]
    const rows = buildRoundComparison(report, [], fixes)
    const byRound = Object.fromEntries(rows.map((r) => [r.round, r]))
    assert.equal(byRound[1]!.fixed, 1)
    assert.equal(byRound[2]!.fixed, 2)
    assert.equal(byRound[9]!.fixed, 1)
    // No status-based fallback: a finding never contributes to `fixed`.
    const noFixes = buildRoundComparison({ findings: [{ round: 1, status: 'fixed' }] }, [], [])
    assert.equal(noFixes[0]!.fixed, 0)
  })

  it('merges validation rows into the matching round', () => {
    const rows = buildRoundComparison(report, [
      { round: 1, command: 'npm test', exitCode: 1, allowed: false },
      { round: 2, command: 'npm test', exitCode: 0, allowed: true },
      { round: 4, command: 'npm run lint', exitCode: 0, allowed: true },
    ])
    assert.deepEqual(rows.map((r) => r.round), [1, 2, 4])
    assert.equal(rows[0]!.validations[0]!.allowed, false)
    assert.equal(rows[1]!.validations[0]!.allowed, true)
    assert.equal(rows[2]!.findings, 0)
    assert.equal(rows[2]!.fixed, 0)
  })

  it('tolerates junk report / validations / fixes', () => {
    assert.deepEqual(buildRoundComparison(null, null), [])
    assert.deepEqual(buildRoundComparison({}, 'x' as never), [])
    assert.deepEqual(buildRoundComparison(null, null, 'x' as never), [])
    const rows = buildRoundComparison({ findings: [null, 42, 'x'] } as never, [null, 'y'] as never)
    // Junk findings still count (length semantics match the summary builder)
    // but no round>0 rows are produced without a usable round.
    assert.deepEqual(rows, [])
  })
})

// ─── #4 disk snapshot pull ──────────────────────────────────────────────────

describe('disk snapshot pull instruction (gap #4)', () => {
  it('lists every read-side tool with its JSON args', () => {
    const text = buildDiskSnapshotInstruction()
    for (const src of DISK_SNAPSHOT_SOURCES) {
      assert.ok(text.includes(src.tool), `${src.tool} missing from the pull instruction`)
      assert.ok(text.includes(JSON.stringify(src.args)), `args missing for ${src.tool}`)
    }
    assert.match(text, /完整返回结果/)
  })

  it('covers the four panel data sources plus status + history', () => {
    const tools = DISK_SNAPSHOT_SOURCES.map((s) => s.tool)
    for (const t of [
      'iterate_status',
      'iterate_transcript',
      'iterate_quality_gate',
      'iterate_experience',
      'iterate_defense_events',
      'iterate_history',
    ]) assert.ok(tools.includes(t as never), `${t} must be pullable`)
  })

  it('separates "not pulled" from "pulled and empty"', () => {
    assert.match(diskEmptyStateText(false, '质量门禁证书'), /尚未从磁盘拉取质量门禁证书/)
    assert.match(diskEmptyStateText(false, '质量门禁证书'), /拉取磁盘快照/)
    assert.match(diskEmptyStateText(true, '质量门禁证书'), /已从磁盘拉取/)
    assert.match(diskEmptyStateText(true, '质量门禁证书'), /磁盘无数据/)
    assert.match(diskEmptyStateText(true, ''), /已从磁盘拉取：数据/)
  })

  it('diskEmptyStateText localizes the wrapper (topic arrives already translated)', () => {
    assert.match(diskEmptyStateText(false, 'Breakpoint', 'en'), /Not pulled from disk yet: Breakpoint/)
    assert.match(diskEmptyStateText(false, 'Breakpoint', 'en'), /Pull disk snapshot/)
    assert.match(diskEmptyStateText(true, 'Breakpoint', 'en'), /Pulled from disk: Breakpoint has no records/)
    assert.match(diskEmptyStateText(true, '', 'en'), /Pulled from disk: data has no records/)
    // zh output is unchanged by the new parameter.
    assert.equal(diskEmptyStateText(false, '断点'), diskEmptyStateText(false, '断点', 'zh'))
  })

  it('toolCalledInSession detects a tool call in either session shape', () => {
    assert.equal(toolCalledInSession({ toolCalls: [{ tool: 'iterate_quality_gate' }] }, 'iterate_quality_gate'), true)
    assert.equal(toolCalledInSession({ toolCalls: [{ tool: 'other' }] }, 'iterate_quality_gate'), false)
    assert.equal(
      toolCalledInSession({ messages: [{ tool_calls: [{ function: { name: 'iterate_experience' } }] }] }, 'iterate_experience'),
      true,
    )
    assert.equal(
      toolCalledInSession({ messages: [{ tool_calls: [{ name: 'iterate_defense_events' }] }] }, 'iterate_defense_events'),
      true,
    )
    assert.equal(toolCalledInSession(null, 'iterate_status'), false)
    assert.equal(toolCalledInSession({}, ''), false)
    assert.equal(toolCalledInSession('junk', 'iterate_status'), false)
  })
})

// ─── prototype-pollution guards ─────────────────────────────────────────────

describe('dimension maps are prototype-pollution safe', () => {
  it('groupByDimension uses a null-prototype map', () => {
    const groups = groupByDimension({ findings: [{ dimension: 'constructor', severity: 'high' }] })
    assert.equal(Object.getPrototypeOf(groups), null)
    // A dimension literally named `constructor` is an OWN bucket, not
    // Object.prototype.constructor — `.constructor` returns the findings list.
    assert.deepEqual((groups as unknown as Record<string, unknown>).constructor, [
      { dimension: 'constructor', severity: 'high' },
    ])
    // A `__proto__` dimension becomes an own key, not a setter call.
    const proto = groupByDimension({ findings: [{ dimension: '__proto__', severity: 'low' }] })
    assert.deepEqual({ ...proto }, { ['__proto__']: [{ dimension: '__proto__', severity: 'low' }] })
  })

  it('computeSummaryFromFindings ignores inherited severity keys', () => {
    const sum = computeSummaryFromFindings([{ severity: 'constructor' }] as never)
    assert.equal(sum.critical, 0)
    assert.equal(sum.high, 0)
    assert.equal(Object.getPrototypeOf(sum.byDimension), null)
  })
})

// ─── buildValidationApplyInstruction ────────────────────────────────────────

describe('buildValidationApplyInstruction', () => {
  it('emits a ready-to-run iterate_config write payload', () => {
    const text = buildValidationApplyInstruction(['npm test', 'npm run lint'])
    assert.match(text, /iterate_config/)
    assert.match(text, /"operation": "write"/)
    assert.match(text, /"default": \[/)
    assert.match(text, /"npm test"/)
    assert.match(text, /"npm run lint"/)
    // The instruction is a fenced JSON block the model can copy verbatim.
    assert.match(text, /```json\n[\s\S]*\n```/)
  })

  it('drops empty / non-string entries instead of emitting an invalid payload', () => {
    const text = buildValidationApplyInstruction(['npm test', '', 42 as unknown as string, null as unknown as string])
    const json = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(text)![1]!) as {
      updates: { validation: { commands: { default: string[] } } }
    }
    assert.deepEqual(json.updates.validation.commands.default, ['npm test'])
  })

  it('tolerates a non-array input', () => {
    const text = buildValidationApplyInstruction('junk' as unknown as string[])
    const json = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(text)![1]!) as {
      updates: { validation: { commands: { default: string[] } } }
    }
    assert.deepEqual(json.updates.validation.commands.default, [])
  })
})

// ─── buildQualityGateComputeInstruction / deriveQualityGateComputeInput ──────

describe('buildQualityGateComputeInstruction', () => {
  it('emits a compute payload with every derived field', () => {
    const text = buildQualityGateComputeInstruction({
      dimensions: ['correctness', 'security'],
      findings: [{ dimension: 'security', severity: 'high', file: 'src/a.ts', line: 3 }],
      validationResults: [{ command: 'npm test', exitCode: 0 }],
      findingsByRound: { security: [2, 1, 0] },
      fixedByDimension: { security: 2 },
    })
    const payload = jsonBlockOf(text)!
    assert.equal(payload.operation, 'compute')
    assert.deepEqual(payload.dimensions, ['correctness', 'security'])
    assert.deepEqual(payload.findings, [
      { dimension: 'security', severity: 'high', file: 'src/a.ts', line: 3 },
    ])
    assert.deepEqual(payload.validationResults, [{ command: 'npm test', exitCode: 0 }])
    assert.deepEqual(payload.findingsByRound, { security: [2, 1, 0] })
    assert.deepEqual(payload.fixedByDimension, { security: 2 })
    assert.match(text, /iterate_quality_gate/)
  })

  it('omits empty fields and keeps a bare {operation:compute} legal', () => {
    const text = buildQualityGateComputeInstruction({ dimensions: [], findings: [], validationResults: [] })
    assert.deepEqual(jsonBlockOf(text), { operation: 'compute' })
  })

  it('tolerates a null / junk input without throwing', () => {
    assert.deepEqual(jsonBlockOf(buildQualityGateComputeInstruction(null)), { operation: 'compute' })
    assert.deepEqual(jsonBlockOf(buildQualityGateComputeInstruction(undefined)), { operation: 'compute' })
    assert.deepEqual(jsonBlockOf(buildQualityGateComputeInstruction('junk' as never)), { operation: 'compute' })
  })

  it('sanitizes a malformed field instead of shipping NaN / bad shapes', () => {
    const text = buildQualityGateComputeInstruction({
      dimensions: ['', 'correctness', 42 as unknown as string],
      findings: [
        { dimension: 'correctness', severity: 'high', file: '', line: -1 },
        { dimension: '', severity: 'high', file: 'src/x.ts' },
        { dimension: 'correctness', severity: 'high', file: 'src/x.ts', line: 7 },
      ] as never,
      validationResults: [{ command: '', exitCode: 0 }, { command: 't', exitCode: Number.NaN }] as never,
      findingsByRound: { correctness: [1, 'x' as unknown as number, -2, 3], empty: [] } as never,
      fixedByDimension: { correctness: -1, security: 2 } as never,
    })
    const payload = jsonBlockOf(text)!
    assert.deepEqual(payload.dimensions, ['correctness'])
    assert.deepEqual(payload.findings, [{ dimension: 'correctness', severity: 'high', file: 'src/x.ts', line: 7 }])
    assert.equal(payload.validationResults, undefined, 'empty after sanitizing → omitted, not []')
    assert.deepEqual(payload.findingsByRound, { correctness: [1, 3] })
    assert.deepEqual(payload.fixedByDimension, { security: 2 })
  })
})

describe('deriveQualityGateComputeInput', () => {
  it('derives dimensions / findings / validationResults / findingsByRound / fixedByDimension from a manifest', () => {
    const manifest = {
      rounds: [
        {
          round: 1,
          threads: [
            { dimension: 'security', findings: [{ dimension: 'security', severity: 'high', file: 'src/a.ts', line: 3 }] },
            { dimension: 'correctness', findings: [{ dimension: 'correctness', severity: 'medium', file: 'src/b.ts' }] },
          ],
        },
        {
          round: 2,
          threads: [
            { dimension: 'security', findings: [] },
            { dimension: 'correctness', findings: [{ dimension: 'correctness', severity: 'low', file: 'src/b.ts' }] },
          ],
        },
      ],
      findings: [
        { dimension: 'security', severity: 'high', file: 'src/a.ts', line: 3 },
        { dimension: 'correctness', severity: 'medium', file: 'src/b.ts' },
        { dimension: 'correctness', severity: 'low', file: 'src/b.ts' },
      ],
      validations: [{ command: 'npm test', exitCode: 0 }, { command: 'npm run lint', exitCode: 1 }],
      fixes: [
        { file: 'src/a.ts', line: 3, success: true },
        { file: 'src/b.ts', success: false },
        { file: 'src/untracked.ts', success: true },
      ],
    }
    const input = deriveQualityGateComputeInput(manifest, null)
    assert.deepEqual(input.dimensions, ['security', 'correctness'])
    assert.equal(input.findings.length, 3)
    assert.equal(input.validationResults.length, 2)
    assert.deepEqual(input.findingsByRound, {
      security: [1, 0],
      correctness: [1, 1],
    })
    // The successful fix on src/a.ts attributes to security (matched by file+line);
    // the failed fix is skipped; the unmatched fix is left unattributed.
    assert.deepEqual(input.fixedByDimension, { security: 1 })
  })

  it('falls back to the persisted gate dimensions when the manifest has no threads', () => {
    const input = deriveQualityGateComputeInput(
      { rounds: [], findings: [], validations: [], fixes: [] },
      { dimensions: [{ dimension: 'correctness' }, { dimension: 'performance' }] },
    )
    assert.deepEqual(input.dimensions, ['correctness', 'performance'])
    assert.deepEqual(input.findingsByRound, { correctness: [], performance: [] })
    assert.deepEqual(input.fixedByDimension, {})
  })

  it('records every round (including a 0 for a dimension absent that round)', () => {
    const input = deriveQualityGateComputeInput(
      {
        rounds: [
          { round: 1, threads: [{ dimension: 'security', findings: [{ dimension: 'security' }] }] },
          { round: 2, threads: [{ dimension: 'security', findings: [] }] },
          { round: 3, threads: [] },
        ],
        findings: [], validations: [], fixes: [],
      },
      null,
    )
    assert.deepEqual(input.findingsByRound, { security: [1, 0, 0] })
  })

  it('never throws on a malformed manifest', () => {
    const input = deriveQualityGateComputeInput(null as never, 'junk' as never)
    assert.deepEqual(input.dimensions, [])
    assert.deepEqual(input.findings, [])
    assert.deepEqual(input.validationResults, [])
    assert.deepEqual(input.findingsByRound, {})
    assert.deepEqual(input.fixedByDimension, {})
  })
})

// ─── v3.20: evidence viewers (inline diff + validation output) ──────────────

describe('evidence viewers', () => {
  it('capEvidenceText bounds and marks the cut', () => {
    const short = 'abc'
    assert.equal(capEvidenceText(short), short)
    const capped = capEvidenceText('x'.repeat(6000 + 5))
    assert.equal(capped.length, 6000 + '\n… (truncated, 5 more chars)'.length)
    assert.equal(capEvidenceText(''), '')
    assert.equal(capEvidenceText(undefined), '')
  })

  it('capOutputTail keeps the tail (failure summary) and announces the cut', () => {
    assert.equal(capOutputTail('short'), 'short')
    const out = capOutputTail('a'.repeat(4000 + 9))
    assert.equal(out.length, 4000 + '… (truncated, showing last 4000 of 4009 chars)\n'.length)
    assert.ok(out.endsWith('a'.repeat(4000)))
  })

  it('renderHunksText mirrors the server unified-diff renderer', () => {
    const text = renderHunksText([
      { oldStart: 1, oldLines: 2, newStart: 1, newLines: 3, content: '+guard\n context' },
    ])
    assert.match(text, /^@@ -1,2 \+1,3 @@/)
    assert.match(text, /\+guard/)
    assert.equal(renderHunksText(null), '')
    assert.equal(renderHunksText([{ content: 'x' }]), '@@\nx')
  })

  it('parseDiffLines classifies add/del/hunk/meta/context lines', () => {
    const lines = parseDiffLines('@@ -1 +1 @@\n-old\n+new\n context\n\\ No newline at end of file')
    assert.deepEqual(lines, [
      { kind: 'hunk', text: '@@ -1 +1 @@' },
      { kind: 'del', text: '-old' },
      { kind: 'add', text: '+new' },
      { kind: 'context', text: ' context' },
      { kind: 'meta', text: '\\ No newline at end of file' },
    ])
    assert.equal(parseDiffLines('').length, 0)
    assert.equal(parseDiffLines(undefined).length, 0)
    // +++ / --- file headers are meta, never an added/removed line.
    assert.equal(parseDiffLines('--- a/x\n+++ b/x')[0]!.kind, 'meta')
  })

  it('collectSessionValidationOutputs finds iterate_validate results and dedupes', () => {
    const session = {
      toolCalls: [
        { tool: 'iterate_validate', result: { allowed: true, command: 'npm test', exitCode: 0, stdout: 'ok', stderr: '', timedOut: false, canceled: false, durationMs: 5 } },
        { tool: 'other', result: { command: 'npm test' } },
        { tool: 'iterate_validate', result: { allowed: false, command: 'npm test', exitCode: 1, stdout: '', stderr: 'boom', timedOut: false, canceled: false, durationMs: 7, rejectReason: 'not configured' } },
      ],
    }
    const rows = collectSessionValidationOutputs(session)
    assert.equal(rows.length, 2)
    assert.equal(rows[0]!.allowed, true)
    assert.equal(rows[1]!.allowed, false)
    assert.equal(rows[1]!.rejectReason, 'not configured')
    const byCmd = mapValidationOutputsByCommand(session)
    assert.equal(byCmd['npm test']!.stderr, 'boom')
    assert.equal(collectSessionValidationOutputs(null).length, 0)
    assert.deepEqual(mapValidationOutputsByCommand(null), {})
  })

  it('collectSessionDiffs maps the latest diffText per file, hunks fallback included', () => {
    const session = {
      toolCalls: [
        { tool: 'iterate_diff', result: { ok: true, file: 'src/a.ts', diffText: '@@ -1 +1 @@\n+new\n' } },
        { tool: 'iterate_diff', result: { ok: true, file: 'src/b.ts', diff: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, content: '-old\n+new\n' }] } },
      ],
    }
    const diffs = collectSessionDiffs(session)
    assert.equal(diffs['src/a.ts'], '@@ -1 +1 @@\n+new\n')
    assert.match(diffs['src/b.ts'] ?? '', /^@@ -1,1 \+1,1 @@/)
    assert.deepEqual(collectSessionDiffs(null), {})
  })

  it('buildDiffInstruction carries the file, degrades to summary mode for an empty path', () => {
    assert.match(buildDiffInstruction('src/a.ts'), /"file": "src\/a.ts"/)
    assert.match(buildDiffInstruction('src/a.ts'), /iterate_diff/)
    assert.doesNotMatch(buildDiffInstruction(''), /"file"/)
    assert.doesNotMatch(buildDiffInstruction(undefined), /"file"/)
  })
})

// ─── composerHintState / sessionRunIndicator (v3.21, dsh 0.2.3-alpha.1) ──────

describe('composerHintState (empty-composer run hint)', () => {
  it('declines (null) for no session / junk / no iterate context', () => {
    assert.equal(composerHintState(null), null)
    assert.equal(composerHintState(undefined), null)
    assert.equal(composerHintState(42), null)
    assert.equal(composerHintState({ toolCalls: [{ tool: 'other', result: {} }] }), null)
    assert.equal(composerHintState('junk'), null)
  })

  it('prefers a live transcript (running) over an aggregated report', () => {
    const transcript = { ...makeTranscriptManifest(), active: true, round: 2, phases: ['review'] }
    const session = { toolCalls: [{ tool: 'iterate_transcript', result: { operation: 'capture', transcript } }] }
    assert.deepEqual(composerHintState(session), { kind: 'running', round: 2, phase: 'review' })
  })

  it('reports a stopped run with its stop reason (done)', () => {
    const transcript = {
      ...makeTranscriptManifest(),
      active: false,
      round: 3,
      phases: ['report'],
      stoppedReason: 'max_rounds_reached',
    }
    const session = { toolCalls: [{ tool: 'iterate_transcript', result: { operation: 'capture', transcript } }] }
    assert.deepEqual(composerHintState(session), { kind: 'done', round: 3, reason: 'max_rounds_reached' })
  })

  it('reports a converged run from the aggregated report', () => {
    const report = makeReport() // convergence.converged = true, 2 findings
    const session = { toolCalls: [{ tool: 'iterate_review', result: { report } }] }
    assert.deepEqual(composerHintState(session), { kind: 'converged', round: 2, total: 3, findings: 2 })
  })

  it('reports an in-flight run without convergence as active', () => {
    const report = makeReport()
    report.convergence = { ...report.convergence, converged: false }
    const session = { toolCalls: [{ tool: 'iterate_review', result: { report } }] }
    assert.deepEqual(composerHintState(session), { kind: 'active', round: 2, findings: 2 })
  })

  it('declines when a transcript exists but the run never started and no report landed', () => {
    // dashboardRunState maps an active transcript to running even at round 1.
    const transcript = { ...makeTranscriptManifest(), active: true, round: 1, phases: [] }
    const session = { toolCalls: [{ tool: 'iterate_transcript', result: { operation: 'capture', transcript } }] }
    const state = composerHintState(session)
    assert.ok(state && state.kind === 'running')
    assert.equal(state.round, 1)
  })
})

describe('sessionRunIndicator (session panel-toggle dot)', () => {
  it('returns running for a live transcript', () => {
    const transcript = { ...makeTranscriptManifest(), active: true, round: 2 }
    const session = { toolCalls: [{ tool: 'iterate_transcript', result: { operation: 'capture', transcript } }] }
    assert.equal(sessionRunIndicator(session), 'running')
  })

  it('returns converged for a converged report', () => {
    const session = { toolCalls: [{ tool: 'iterate_review', result: { report: makeReport() } }] }
    assert.equal(sessionRunIndicator(session), 'converged')
  })

  it('returns active for a non-converged report', () => {
    const report = makeReport()
    report.convergence = { ...report.convergence, converged: false }
    const session = { toolCalls: [{ tool: 'iterate_review', result: { report } }] }
    assert.equal(sessionRunIndicator(session), 'active')
  })

  it('returns null without iterate context', () => {
    assert.equal(sessionRunIndicator(null), null)
    assert.equal(sessionRunIndicator({ toolCalls: [{ tool: 'other', result: {} }] }), null)
    // A stopped transcript with no report has no live state to badge.
    const transcript = { ...makeTranscriptManifest(), active: false, round: 3 }
    const session = { toolCalls: [{ tool: 'iterate_transcript', result: { operation: 'capture', transcript } }] }
    assert.equal(sessionRunIndicator(session), null)
  })
})

describe('cross-session trend detection (F12, v3.23)', () => {
  function trendSummary() {
    return {
      schema: 'iterate-trend/1',
      count: 2,
      runs: [
        { runId: 'session:a', recordedAt: '2026-01-01T00:00:00.000Z', gate: { status: 'pass', score: 92, dimensions: [] } },
        { runId: 'session:b', recordedAt: '2026-01-02T00:00:00.000Z', gate: { status: 'fail', score: 61, dimensions: [] } },
      ],
      latest: { runId: 'session:b' },
      deltas: [],
    }
  }

  it('recognizes a trend summary by schema or count plus runs', () => {
    assert.equal(isTrendSummary(trendSummary()), true)
    assert.equal(isTrendSummary({ count: 0, runs: [] }), true)
    assert.equal(isTrendSummary({ runs: [] }), false, 'no schema/count discriminator')
    assert.equal(isTrendSummary({ runs: 'nope', count: 1 }), false)
    assert.equal(isTrendSummary(makeReport()), false)
    assert.equal(isTrendSummary(null), false)
  })

  it('recognizes an iterate_trend result wrapper', () => {
    assert.equal(isTrendResult({ operation: 'list', summary: { runs: [] } }), true)
    assert.equal(isTrendResult({ operation: 'record', summary: {} }), true)
    assert.equal(isTrendResult({ operation: 'remove', error: 'nope' }), true)
    assert.equal(isTrendResult({ operation: 'clear', markdown: 'x' }), true)
    assert.equal(isTrendResult({ operation: 'unknown' }), false)
    assert.equal(isTrendResult(null), false)
  })

  it('extracts the summary from a wrapper, a raw summary, or nothing', () => {
    const summary = trendSummary()
    assert.deepEqual(extractTrendSummary({ operation: 'list', summary }), summary)
    assert.deepEqual(extractTrendSummary(summary), summary)
    assert.equal(extractTrendSummary({ operation: 'list', summary: { nope: true } }), null)
    assert.equal(extractTrendSummary(null), null)
  })

  it('scans the latest iterate_trend tool result from the session', () => {
    const old = { schema: 'iterate-trend/1', count: 1, runs: [{ runId: 'session:old' }] }
    const latest = trendSummary()
    const session = {
      toolCalls: [
        { tool: 'iterate_trend', result: { operation: 'list', summary: old } },
        { tool: 'iterate_trend', result: { operation: 'list', summary: latest, markdown: '# t' } },
        { tool: 'other', result: {} },
      ],
    }
    assert.deepEqual(scanSessionForTrend(session), latest)
    assert.equal(scanSessionForTrend({ toolCalls: [] }), null)
    assert.equal(scanSessionForTrend(null), null)
  })

  it('finds a trend embedded in a capture/report result', () => {
    const summary = trendSummary()
    const session = {
      toolCalls: [
        { tool: 'iterate_transcript', result: { operation: 'capture', updated: true, trend: summary } },
      ],
    }
    assert.deepEqual(scanSessionForTrend(session), summary)
  })

  it('builds instructions whose JSON payload matches the tool schema', () => {
    const list = buildTrendListInstruction()
    assert.match(list, /iterate_trend/)
    assert.match(list, /"operation": "list"/)
    assert.match(list, /"limit": 20/)

    const record = buildTrendRecordInstruction()
    assert.match(record, /"operation": "record"/)

    const clear = buildTrendClearInstruction()
    assert.match(clear, /"operation": "clear"/)

    const remove = buildTrendRemoveInstruction('session:abc')
    assert.match(remove, /"operation": "remove"/)
    assert.match(remove, /"runId": "session:abc"/)

    const blank = buildTrendRemoveInstruction('   ')
    assert.match(blank, /"operation": "list"/, 'a blank id degrades to list instead of an invalid remove')
    assert.doesNotMatch(blank, /"operation": "remove"/)
  })

  it('pulls iterate_trend in the disk snapshot', () => {
    const trend = DISK_SNAPSHOT_SOURCES.find((s) => s.tool === 'iterate_trend')
    assert.ok(trend, 'iterate_trend is part of the snapshot pull')
    assert.deepEqual(trend.args, { operation: 'list', limit: 20 })
    assert.match(buildDiskSnapshotInstruction(), /iterate_trend/)
  })
})

// ─── Tool-call annotations (v3.27, dsh 0.4.1-alpha.1) ───────────────────────

describe('findToolCallResultById', () => {
  it('finds a call by id in toolCalls (newest match wins) and reports its tool', () => {
    const session = {
      toolCalls: [
        { callId: 'c1', tool: 'iterate_review', result: { old: true } },
        { callId: 'c1', tool: 'iterate_review', result: { report: makeReport() } },
        { call_id: 'c2', name: 'iterate_validate', output: { allowed: true, exitCode: 0 } },
      ],
    }
    const hit = findToolCallResultById(session, 'c1')
    assert.ok(hit)
    assert.equal(hit.tool, 'iterate_review')
    assert.deepEqual(hit.result, { report: makeReport() })
    const second = findToolCallResultById(session, 'c2')
    assert.ok(second)
    assert.equal(second.tool, 'iterate_validate')
    assert.deepEqual(second.result, { allowed: true, exitCode: 0 })
    assert.equal(findToolCallResultById(session, 'missing'), null)
  })

  it('finds tool-result messages by tool_call_id / callId and unwraps JSON text', () => {
    const session = {
      messages: [
        { role: 'user', content: 'hi' },
        {
          role: 'tool',
          tool_call_id: 'm1',
          tool: 'iterate_quality_gate',
          content: JSON.stringify({ snapshot: snap('pass') }),
        },
        { role: 'tool', id: 'm2', content: [{ type: 'text', text: '{"ok":true}' }] },
      ],
    }
    const hit = findToolCallResultById(session, 'm1')
    assert.ok(hit)
    assert.equal(hit.tool, 'iterate_quality_gate')
    assert.match(String(hit.result), /"overallStatus":"pass"/)
    const second = findToolCallResultById(session, 'm2')
    assert.ok(second)
    assert.deepEqual(second.result, [{ type: 'text', text: '{"ok":true}' }])
  })

  it('finds inline results on assistant tool_calls[] entries', () => {
    const session = {
      messages: [
        {
          role: 'assistant',
          tool_calls: [
            { id: 'a1', name: 'iterate_fix', result: { ok: true, file: 'src/a.ts', linesAdded: 2, linesRemoved: 1 } },
            { toolCallId: 'a2', tool: 'iterate_triage', result: { operation: 'list', entries: [] } },
          ],
        },
      ],
    }
    const hit = findToolCallResultById(session, 'a1')
    assert.ok(hit)
    assert.equal(hit.tool, 'iterate_fix')
    assert.equal((hit.result as { ok: boolean }).ok, true)
    assert.ok(findToolCallResultById(session, 'a2'))
  })

  it('falls back to a bounded deep scan for nested event logs', () => {
    const session = {
      events: [
        { kind: 'tool', payload: { nodes: [{ callId: 'deep-1', toolName: 'iterate_rollback', response: { ok: true } }] } },
      ],
    }
    const hit = findToolCallResultById(session, 'deep-1')
    assert.ok(hit)
    assert.equal(hit.tool, 'iterate_rollback')
    assert.deepEqual(hit.result, { ok: true })
  })

  it('degrades on junk args, mismatched ids, and hostile proxies without throwing', () => {
    assert.equal(findToolCallResultById(null, 'x'), null)
    assert.equal(findToolCallResultById({ toolCalls: [] }, ''), null)
    assert.equal(findToolCallResultById({ toolCalls: [] }, 42 as unknown as string), null)
    const hostile = new Proxy({}, { get() { throw new Error('boom') }, ownKeys() { throw new Error('boom') } })
    assert.equal(findToolCallResultById(hostile, 'x'), null)
    assert.equal(findToolCallResultById({ toolCalls: [null, 42, 'x', { callId: 'x' }] }, 'x'), null)
  })
})

describe('deriveToolCallAnnotation', () => {
  it('returns null for unknown tools and non-structured payloads', () => {
    assert.equal(deriveToolCallAnnotation('read_file', { ok: true }), null)
    assert.equal(deriveToolCallAnnotation('', { ok: true }), null)
    assert.equal(deriveToolCallAnnotation('iterate_review', null), null)
    assert.equal(deriveToolCallAnnotation('iterate_review', 'plain conversational text'), null)
    assert.equal(deriveToolCallAnnotation('iterate_review', 42), null)
    assert.equal(deriveToolCallAnnotation('iterate_review', [{ type: 'text', text: 'not json' }]), null)
  })

  it('summarizes review reports with counts, convergence and severity-derived tone', () => {
    const report = makeReport()
    const ann = deriveToolCallAnnotation('iterate_review', { report })
    assert.ok(ann)
    assert.equal(ann.kind, 'review')
    assert.equal(ann.total, 2)
    assert.equal(ann.critical, 1)
    assert.equal(ann.high, 1)
    assert.equal(ann.tone, 'bad')
    assert.equal(ann.converged, true)

    const clean = deriveToolCallAnnotation('iterate_review', { report: { ...makeReport(), findings: [], rounds: [] } })
    assert.ok(clean)
    assert.equal(clean.total, 0)
    assert.equal(clean.tone, 'ok')

    const plan = deriveToolCallAnnotation('iterate_review', { operation: 'plan', plan: { reviewers: [] } })
    assert.ok(plan)
    assert.equal(plan.kind, 'review-plan')
    assert.equal(plan.tone, 'info')

    const failed = deriveToolCallAnnotation('iterate_review', { error: 'review blew up' })
    assert.deepEqual(failed, { kind: 'error', tone: 'bad', tool: 'review', message: 'review blew up' })
  })

  it('unwraps JSON-string and content-block encoded review results', () => {
    const payload = JSON.stringify({ finalReport: makeReport() })
    const blocks = [{ type: 'text', text: payload }]
    const ann = deriveToolCallAnnotation('iterate_review', blocks)
    assert.ok(ann)
    assert.equal(ann.kind, 'review')
    assert.equal(ann.total, 2)
  })

  it('summarizes quality gate snapshots, clear results and errors', () => {
    const fail = deriveToolCallAnnotation('iterate_quality_gate', { snapshot: snap('fail') })
    assert.ok(fail)
    assert.equal(fail.kind, 'gate')
    assert.equal(fail.status, 'fail')
    assert.equal(fail.tone, 'bad')
    assert.equal(fail.score, 72)
    assert.equal(fail.failedChecks, 2)
    assert.equal(fail.totalChecks, 10)
    assert.equal(fail.verificationPassRate, 80)
    assert.equal(fail.failReason, 'correctness 收敛度不足')

    const pass = deriveToolCallAnnotation('iterate_quality_gate', { snapshot: snap('pass') })
    assert.ok(pass)
    assert.equal(pass.tone, 'ok')
    assert.equal(pass.failReason, '')

    const pending = deriveToolCallAnnotation('iterate_quality_gate', { ok: true, snapshot: { ...snap('pass'), overallStatus: 'pending' } })
    assert.ok(pending)
    assert.equal(pending.tone, 'warn')

    const cleared = deriveToolCallAnnotation('iterate_quality_gate', { operation: 'clear' })
    assert.deepEqual(cleared, { kind: 'gate-clear', tone: 'info' })

    assert.deepEqual(deriveToolCallAnnotation('iterate_quality_gate', { error: 'disk' }), {
      kind: 'error', tone: 'bad', tool: 'gate', message: 'disk',
    })
    const direct = deriveToolCallAnnotation('iterate_quality_gate', snap('pass'))
    assert.ok(direct)
    assert.equal(direct.kind, 'gate')
  })

  it('summarizes validate outcomes (pass, fail, timeout, cancel, rejected, error)', () => {
    const base = { allowed: true, command: 'npm test', durationMs: 1230, timedOut: false, canceled: false, truncated: false }
    const passed = deriveToolCallAnnotation('iterate_validate', { ...base, exitCode: 0 })
    assert.ok(passed)
    assert.equal(passed.kind, 'validate')
    assert.equal(passed.ok, true)
    assert.equal(passed.tone, 'ok')
    assert.equal(passed.exitCode, 0)
    assert.equal(passed.durationMs, 1230)
    assert.equal(passed.command, 'npm test')

    const failed = deriveToolCallAnnotation('iterate_validate', { ...base, exitCode: 2 })
    assert.ok(failed)
    assert.equal(failed.ok, false)
    assert.equal(failed.tone, 'bad')

    const timedOut = deriveToolCallAnnotation('iterate_validate', { ...base, exitCode: 0, timedOut: true })
    assert.ok(timedOut)
    assert.equal(timedOut.ok, false)
    assert.equal(timedOut.timedOut, true)

    const canceled = deriveToolCallAnnotation('iterate_validate', { ...base, exitCode: 0, canceled: true })
    assert.ok(canceled)
    assert.equal(canceled.ok, false)
    assert.equal(canceled.canceled, true)

    const rejected = deriveToolCallAnnotation('iterate_validate', { allowed: false, rejectReason: 'not configured', command: 'rm -rf /' })
    assert.ok(rejected)
    assert.equal(rejected.allowed, false)
    assert.equal(rejected.ok, false)
    assert.equal(rejected.tone, 'bad')
    assert.equal(rejected.reason, 'not configured')

    assert.deepEqual(deriveToolCallAnnotation('iterate_validate', { error: 'spawn failed' }), {
      kind: 'error', tone: 'bad', tool: 'validate', message: 'spawn failed',
    })
    assert.equal(deriveToolCallAnnotation('iterate_validate', { allowed: true, exitCode: 'nope' }), null)
  })

  it('summarizes preflight reports and errors', () => {
    const report = {
      ok: true,
      ready: false,
      blocking: 2,
      warnings: 3,
      checks: [{ id: 'config', status: 'fail', detail: {} }, { id: 'deps', status: 'warn', detail: {} }],
    }
    const blocked = deriveToolCallAnnotation('iterate_preflight', report)
    assert.ok(blocked)
    assert.equal(blocked.kind, 'preflight')
    assert.equal(blocked.ready, false)
    assert.equal(blocked.blocking, 2)
    assert.equal(blocked.warnings, 3)
    assert.equal(blocked.checks, 2)
    assert.equal(blocked.tone, 'bad')

    const ready = deriveToolCallAnnotation('iterate_preflight', { ...report, ready: true, blocking: 0 })
    assert.ok(ready)
    assert.equal(ready.tone, 'ok')
    assert.equal(ready.blocking, 0)

    assert.deepEqual(deriveToolCallAnnotation('iterate_preflight', { error: 'missing config' }), {
      kind: 'error', tone: 'bad', tool: 'preflight', message: 'missing config',
    })
    assert.equal(deriveToolCallAnnotation('iterate_preflight', { ok: true }), null)
  })

  it('summarizes fix, rollback and triage operations plus their failures', () => {
    const fixed = deriveToolCallAnnotation('iterate_fix', {
      ok: true, file: 'src/a.ts', linesAdded: 4, linesRemoved: 2, diffSummary: 'guard added', warning: 'decision log not written',
    })
    assert.ok(fixed)
    assert.equal(fixed.kind, 'fix')
    assert.equal(fixed.tone, 'ok')
    assert.equal(fixed.file, 'src/a.ts')
    assert.equal(fixed.added, 4)
    assert.equal(fixed.removed, 2)
    assert.equal(fixed.diffSummary, 'guard added')
    assert.equal(fixed.warning, 'decision log not written')

    assert.deepEqual(deriveToolCallAnnotation('iterate_fix', { ok: false, error: 'stale context' }), {
      kind: 'error', tone: 'bad', tool: 'fix', message: 'stale context',
    })
    assert.deepEqual(deriveToolCallAnnotation('iterate_fix', { ok: false }), {
      kind: 'error', tone: 'bad', tool: 'fix', message: '',
    })

    const rolled = deriveToolCallAnnotation('iterate_rollback', { ok: true, record: { finding: { file: 'src/a.ts' } } })
    assert.ok(rolled)
    assert.equal(rolled.kind, 'rollback')
    assert.equal(rolled.tone, 'warn')
    assert.equal(rolled.file, 'src/a.ts')
    const rolledTop = deriveToolCallAnnotation('iterate_rollback', { ok: true, record: { file: 'src/b.ts' } })
    assert.ok(rolledTop)
    assert.equal(rolledTop.file, 'src/b.ts')
    assert.deepEqual(deriveToolCallAnnotation('iterate_rollback', { ok: false, error: 'no backup' }), {
      kind: 'error', tone: 'bad', tool: 'rollback', message: 'no backup',
    })

    assert.deepEqual(deriveToolCallAnnotation('iterate_triage', { operation: 'apply', added: 3 }), {
      kind: 'triage', tone: 'ok', op: 'apply', count: 3,
    })
    assert.deepEqual(deriveToolCallAnnotation('iterate_triage', { operation: 'remove', removed: 1 }), {
      kind: 'triage', tone: 'info', op: 'remove', count: 1,
    })
    assert.deepEqual(deriveToolCallAnnotation('iterate_triage', { operation: 'clear', cleared: 4 }), {
      kind: 'triage', tone: 'info', op: 'clear', count: 4,
    })
    assert.deepEqual(deriveToolCallAnnotation('iterate_triage', { operation: 'clear', count: 4 }), {
      kind: 'triage', tone: 'info', op: 'clear', count: 4,
    })
    assert.deepEqual(deriveToolCallAnnotation('iterate_triage', { operation: 'list', entries: [{}, {}] }), {
      kind: 'triage', tone: 'info', op: 'list', count: 2,
    })
    assert.deepEqual(deriveToolCallAnnotation('iterate_triage', { operation: 'list', count: 5 }), {
      kind: 'triage', tone: 'info', op: 'list', count: 5,
    })
    assert.deepEqual(deriveToolCallAnnotation('iterate_triage', { error: 'denied' }), {
      kind: 'error', tone: 'bad', tool: 'triage', message: 'denied',
    })
    assert.equal(deriveToolCallAnnotation('iterate_triage', { operation: 'other' }), null)
  })

  it('never throws on hostile/proxied result payloads', () => {
    const hostile = new Proxy({}, { get() { throw new Error('boom') }, ownKeys() { throw new Error('boom') } })
    assert.equal(deriveToolCallAnnotation('iterate_review', hostile), null)
    assert.equal(deriveToolCallAnnotation('iterate_quality_gate', hostile), null)
    assert.equal(deriveToolCallAnnotation('iterate_validate', hostile), null)
    assert.equal(deriveToolCallAnnotation('iterate_preflight', hostile), null)
    assert.equal(deriveToolCallAnnotation('iterate_fix', hostile), null)
    assert.equal(deriveToolCallAnnotation('iterate_rollback', hostile), null)
    assert.equal(deriveToolCallAnnotation('iterate_triage', hostile), null)
  })
})

describe('toolCallAnnotationFromSession / FromSessions', () => {
  const sessionWith = (id: string, tool: string, result: unknown, sessionId = 'ses_a') => ({
    id: sessionId,
    toolCalls: [{ callId: id, tool, result }],
  })

  it('joins the result by call id and falls back to the recorded tool name', () => {
    const session = sessionWith('call-1', 'iterate_validate', { allowed: true, exitCode: 0, durationMs: 5 })
    const ann = toolCallAnnotationFromSession(session, 'call-1')
    assert.ok(ann)
    assert.equal(ann.kind, 'validate')
    assert.equal(ann.ok, true)
    assert.equal(toolCallAnnotationFromSession(session, 'other'), null)
    assert.equal(toolCallAnnotationFromSession(null, 'call-1'), null)

    // An explicit wire tool name wins over the recorded one (host owns it).
    const overridden = toolCallAnnotationFromSession(session, 'call-1', 'iterate_triage')
    assert.equal(overridden, null, 'not a triage payload → honest null instead of a guessed verdict')
  })

  it('searches cached sessions in order and returns the first match', () => {
    const s1 = sessionWith('x', 'iterate_triage', { operation: 'list', entries: [{}] }, 'ses_1')
    const s2 = sessionWith('x', 'iterate_preflight', { ok: true, ready: true, blocking: 0, warnings: 1, checks: [] }, 'ses_2')
    const fromSecond = toolCallAnnotationFromSessions([s1, s2], 'missing')
    assert.equal(fromSecond, null)
    const ann = toolCallAnnotationFromSessions([{ id: 'empty' }, sessionWith('call-9', 'iterate_fix', { ok: true, linesAdded: 1 })], 'call-9')
    assert.ok(ann)
    assert.equal(ann.kind, 'fix')
    // first session wins when the same id exists in more than one snapshot
    const both = [sessionWith('dup', 'iterate_triage', { operation: 'apply', added: 1 }, 'ses_1'), sessionWith('dup', 'iterate_fix', { ok: true }, 'ses_2')]
    const first = toolCallAnnotationFromSessions(both, 'dup')
    assert.ok(first)
    assert.equal(first.kind, 'triage')
    assert.equal(toolCallAnnotationFromSessions(null, 'dup'), null)
    assert.equal(toolCallAnnotationFromSessions([null, 42], 'dup'), null)
  })
})
