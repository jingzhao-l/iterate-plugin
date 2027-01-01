/**
 * src/client/index.ts — iterate-plugin browser half.
 *
 * Built by `scripts/build-client.mjs` (esbuild) into `lib/client.js`, a
 * single-file artifact for the dsh web shell's GUI loader:
 *
 *   window.__ModuleLoader__.load({ id: "iterate-plugin", factory: (require) => {...} })
 *
 * The factory's injected `require` resolves externals (react and co) from the
 * shell's frozen platform module table. All local code — this module plus the
 * pure parse helpers imported from `lib/parse.js` — is bundled inline, so the
 * artifact has no relative imports at runtime. This mirrors the dsh-hooks
 * client contract exactly (see tsdown.config.ts in PeterBon/dsh-hooks).
 *
 * Module contract (same as dsh-hooks / task-board plugins):
 *   - `name`: loader id this module registers under.
 *   - `inject`: services the shell must have up before `apply` runs.
 *   - `apply(ctx)`: called by the client runtime with the ClientContext.
 *
 * Implements the §14.4 / §16 UI layer:
 *   1. Convergence dashboard  -> conversation.input.dock
 *   2. Findings triage panel   -> conversation.chat.turnTail
 *   3. Iteration stats card    -> conversation.chat.turnTail (same chain, empty-findings case)
 *   4. iterate theme skin      -> theme.overrideTokens
 *   5. Progress event linkage  -> ctx.on('slots/changed') + round-pulse + shell.overlay capsule
 *   6. Settings page section   -> settings.section
 *   7. Runtime observatory     -> conversation.input.dock (order 91, F1–F12 board)
 *
 * Design notes:
 *   - All styles are injected via one <style> tag; colors use dsh token
 *     variables (`--dsw-*`).
 *   - Defensive by design: every service lookup is optional and guarded, so a
 *     missing slot/theme degrades gracefully instead of crashing the UI.
 */

// dsh's __ModuleLoader__ provides require() to access platform modules.
// Using require() directly (not import) avoids esbuild's __toESM wrapper,
// which copies React's properties into a new object and can break internal
// bindings. Official dsh plugins (e.g. dsh-client-ui-goal) use the same pattern.
declare function require(name: string): unknown
const React = require('react') as typeof import('react')
import {
  findReportInObject,
  scanSessionForReport,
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
  collectIgnoredEntries,
  filterFindingsWithIndices,
  buildFilterOptions,
  countVerdicts,
  batchSetVerdict,
  setAllVerdicts,
  buildRoundHistory,
  computeTrendMetrics,
  trendMax,
  buildCompletionSummary,
  buildConfigEditGuide,
  keyToVerdict,
  allVerdictKeys,
  buildRuntimeStatusGuide,
  scanSessionForResume,
  countSessionImages,
  scanSessionForTranscript,
  normalizeTranscript,
  scanSessionForQualityGate,
  scanSessionForExperienceBank,
  scanSessionForExperienceMatch,
  scanSessionForDefenseEvents,
  scanSessionForPreflight,
  buildPreflightInstruction,
  scanSessionForTrend,
  buildTrendListInstruction,
  buildTrendRecordInstruction,
  buildTrendRemoveInstruction,
  buildValidationApplyInstruction,
  buildScopedReviewInstruction,
  filterLiveEntries,
  filterTimelineEntries,
  serializeObservatoryExport,
  latestPhase,
  SEVERITY_LABEL,
  SEVERITY_COLOR,
  stoppedReasonLabel,
  // ── gap fixes ──
  START_INSTRUCTIONS, // #1: registered instruction set (test-locked)
  dashboardRunState, // #5: running vs onboarding empty state
  composerHintState, // v3.21: empty-composer hint state machine
  sessionRunIndicator, // v3.21: session panel-toggle run indicator
  toolCallAnnotationFromSessions, // v3.27: inline tool-call verdict badges
  buildRoundComparison, // #13: cross-round comparison table
  buildDiskSnapshotInstruction, // #4: pull `.iterate/` artifacts into the stream
  diskEmptyStateText, // #4: "not pulled" vs "pulled and empty"
  toolCalledInSession, // #4: which read-side tools ran this session
  buildFixInstruction, // #10: single-finding fix payload w/ content + round
  buildAssignFixesInstruction, // #10: "one call per finding" batch wording
  buildArchitecturalFixInstruction, // #10: force:true still needs 4 required fields
  buildCheckpointResumeInstruction, // #10: resume takes {operation} only
  buildCheckpointClearInstruction, // #10: clear takes {operation} only
  buildRollbackInstruction, // #10: shared rollback payload
  buildDiffInstruction, // v3.20: pull a file's diff for fixes that predate persisted diffs
  parseDiffLines, // v3.20: unified diff text → renderable +/-/hunk lines
  collectSessionDiffs, // v3.20: iterate_diff results echoed into the session
  mapValidationOutputsByCommand, // v3.20: iterate_validate stdout/stderr per command
  buildQualityGateQueryInstruction, // #10: JSON-carrying query instruction
  buildQualityGateClearInstruction, // #10: JSON-carrying clear instruction
  buildQualityGateComputeInstruction, // v3.17: one-click recompute payload from THIS session
  deriveQualityGateComputeInput, // v3.17: manifest → compute input reducer
  buildTriageReadbackInstruction, // #7: close the write-back loop
  buildExperienceListInstruction, // #3/#10: JSON list payload for F9
  buildExperienceMatchInstruction, // v3.25: rank current findings against the bank
  buildDefenseEventsListInstruction, // #3/#10: JSON list payload for F10
  buildConfigFieldInstruction, // #8: field → iterate_config write instruction
  configFieldByKey, // #8: field lookup for the settings picker
  CONFIG_EDIT_FIELDS, // #8: field list incl. validation.commands
  buildConfigReadInstruction, // #8b: read instruction (write -> read-back loop)
  scanSessionForConfigRead, // #8b: latest config echoed into the session
  configValueByPath, // #8b: current value of the selected dotted key
  DISK_SNAPSHOT_SOURCES, // #4/#3: read-side tools listed by the pull instruction
} from '../../lib/parse.js'
// v3.9: report export — shared with the `iterate_report` tool so the button
// and the tool can never produce different reports.
import {
  renderRunReportMarkdown, // Markdown run report (PR-pasteable)
  renderRunReportSarif, // SARIF 2.1.0 log (CI / Code Scanning)
  renderRunReportJson, // full normalized run model (CI dashboards / PR bots)
  renderRunReportHtml, // self-contained single-file HTML report (browser / handoff)
  runReportFilename, // deterministic download filename
} from '../report-render.ts'
// v3.23: cross-session quality trend model — shared verbatim with the server
// `iterate_trend` tool so the F12 panel can never render a different trend.
import {
  normalizeTrendSummary, // recompute derived fields from the raw archive points
  renderTrendMarkdown, // copy-to-clipboard table (same text as the tool)
  trendMetricLabel, // localized delta metric names
  type TrendSummary,
} from '../trend-model.ts'
import {
  configureLangStorage,
  detectLang,
  getLang,
  setLang,
  t,
  tf,
  LANG_NAMES,
  LANG_STORAGE_KEY,
} from './i18n.ts'
import { useLang } from './lang.ts'
// v3.19: `iterate-report` chat Markdown-fence card (dsh 0.2.2-rc.2 keyed
// fence slot `conversation.chat.markdown.fence`) + the shared fence builder
// used by the observatory's "copy chat card" action.
import {
  registerReportFence,
  toIterateFence,
} from './fence.ts'
// v3.24: iterate actions on the user message that starts a turn (dsh
// 0.2.3-alpha.4 `conversation.chat.user-actions` list slot). Pure descriptor
// + instruction resolution are unit-tested in user-actions.test.ts; the
// component below renders the copy-able action buttons.
import { USER_ACTIONS, instructionForUserAction, type UserActionId } from './user-actions.ts'
import { noteSession, primeSession, readCachedSessions, readSession, readSessionById, readSessionVersion, subscribeSession } from './session-cache.ts'
// v3.14: right-click menu contributions (dsh 0.2.2-alpha.3 unified context menus).
import {
  openObservatory,
  OBS_OPEN_EVENT,
  registerIterateContextMenus,
  type ContextMenusService,
  type ObsOpenDetail,
} from './context-menu.ts'
// v3.15: keyboard-command contribution (dsh 0.2.2-rc.1 unified shortcuts).
import {
  registerIterateShortcuts,
  type ShortcutsService,
} from './shortcuts.ts'
// v3.16: cross-session run comparison — the F2 tab compares two iterations of
// the same project (save the current run as a baseline, then compare any later
// run against it), instead of the old export-two-JSONs-and-diff-by-hand chore.
import {
  buildRunBaseline,
  parseRunBaseline,
  compareRuns,
  buildRunCompareMarkdown,
  RUN_BASELINE_STORAGE_KEY,
  type RunBaseline,
  type RunCompareMetric,
} from './run-compare.ts'

// ─── Module contract ─────────────────────────────────────────────────────────

/** Loader id this client module registers under. */
export const name = 'iterate-plugin'

/** Required services: slots + theme must be up before this plugin applies. */
export const inject = ['slots', 'theme'] as const

// ─── Client context / service types ─────────────────────────────────────────

/** A single finding produced by the harness review. */
interface IterateFinding {
  [key: string]: unknown
  dimension?: string
  file?: string
  line?: number
  severity?: string
  summary?: string
  failure_scenario?: string
  suggested_fix?: string
}

/** Normalized review report consumed by the triage / dashboard components. */
interface ReviewReport {
  [key: string]: unknown
  mode?: string
  findings?: IterateFindings
  rounds?: unknown[]
  convergence?: {
    converged?: boolean
    totalRounds?: number
    findingsByRound?: number[]
    stoppedReason?: string
  }
  summary?: {
    totalFindings?: number
    critical?: number
    high?: number
    medium?: number
    low?: number
    fixedCount?: number
    byDimension?: Record<string, number>
  }
}

/** Non-null findings list (index-signature compatible). */
type IterateFindings = IterateFinding[]

/** Registration metadata handed to the slots `register` call. */
interface SlotsRegistrationMeta {
  name: string
  id: string
  order?: number
  /** Keyed hoc slots (dsh 0.2.2-rc.2+): the dispatch key this layer serves. */
  key?: string
  /** Chain/hoc ordering override (ascending; registration order otherwise). */
  priority?: number
  label?: () => string
  select?: (owner: SlotProps) => { matched: boolean } | null
}

/** Client slots service (same surface dsh-hooks relies on). */
interface SlotsService {
  inject(slot: string, getLayer?: () => void): void
  register(meta: SlotsRegistrationMeta, render: (props: SlotProps) => unknown): () => void
}

/** Client theme service exposing token overrides. */
interface ThemeService {
  overrideTokens(source: string, tokens: IterateTokenMap): () => void
}

// ─── Runtime observatory (transcript) types ─────────────────────────────────
// Mirrors src/types.ts Transcript* series, but every field is defensive/optional
// so the panel never crashes on a malformed or partial manifest.

interface ObsCheckpoint {
  mode?: string
  round?: number
  maxRounds?: number
  fixedCount?: number
  resumeCount?: number
  updatedAt?: string
}

interface ObsNudge {
  timestamp?: string
  text?: string
}

interface ObsApproval {
  active?: boolean
  policy?: string
}

interface ObsThread {
  dimension?: string
  attempt?: number
  messages?: string[]
  readFiles?: string[]
  findings?: ObsFinding[]
}

interface ObsRound {
  round?: number
  threads?: ObsThread[]
}

interface ObsFinding {
  dimension?: string
  file?: string
  line?: number
  severity?: string
  summary?: string
  failure_scenario?: string
  suggested_fix?: string
  is_atomic?: boolean
  acknowledged?: boolean
}

interface ObsFix {
  id?: string
  timestamp?: string
  round?: number
  file?: string
  summary?: string
  linesAdded?: number
  linesRemoved?: number
  success?: boolean
  /** v3.20: persisted unified diff (bounded server-side). */
  diff?: string
}

interface ObsEntry {
  timestamp?: string
  round?: number
  type?: string
  data?: Record<string, unknown>
}

interface ObsLive {
  ts?: string
  type?: string
  tool?: string
  target?: string
}

interface ObsManifest {
  version?: number
  project?: string
  updatedAt?: string
  active?: boolean
  mode?: string
  taskMode?: string | null
  goal?: string
  phases?: string[]
  round?: number
  maxRounds?: number
  rounds?: ObsRound[]
  convergence?: number[]
  findings?: ObsFinding[]
  fixes?: ObsFix[]
  live?: ObsLive[]
  checkpoint?: ObsCheckpoint | null
  timeline?: ObsEntry[]
  nudge?: ObsNudge | null
  approval?: ObsApproval
  /** Why the run ended: converged / max_rounds_reached / aborted_by_validation. */
  stoppedReason?: string | null
  /** Gap #6: per-round validation rows persisted by `iterate_transcript capture`. */
  validations?: ObsValidation[]
}

/** One `iterate_validate` outcome for a round (gap #6 contract). */
interface ObsValidation {
  round?: number
  command?: string
  exitCode?: number | null
  allowed?: boolean
  rejectReason?: string
}

// ─── Quality command center data types (v3.1+; mirrors src/types.ts) ────────
// These mirror the JSON the three command-center tools return so the F8/F9/F10
// tabs can render session-scanned data with full optional chaining.

interface ObsQualityGateDimension {
  dimension?: string
  convergenceRate?: number
  findingsCount?: number
  fixedCount?: number
  score?: number
  status?: string
}

interface ObsQualityGate {
  timestamp?: string
  overallStatus?: string
  overallScore?: number
  verificationPassRate?: number
  totalChecks?: number
  passedChecks?: number
  failedChecks?: number
  failReason?: string | null
  totalFindings?: number
  criticalCount?: number
  highCount?: number
  mediumCount?: number
  lowCount?: number
  dimensions?: ObsQualityGateDimension[]
}

/** One readiness check from `iterate_preflight` (F11). `detail` is structured
 *  facts the panel localizes into a sentence. */
interface ObsPreflightCheck {
  id?: string
  status?: string
  detail?: Record<string, unknown>
}

/** Latest `iterate_preflight` report scanned out of the session stream. */
interface ObsPreflight {
  ok?: boolean
  ready?: boolean
  blocking?: number
  warnings?: number
  error?: string | null
  checks?: ObsPreflightCheck[]
}

interface ObsExperienceEntry {
  id?: string
  timestamp?: string
  dimension?: string
  pattern?: string
  description?: string
  verifiedFix?: string
  findingSummary?: string
  severity?: string
  hitCount?: number
  lastHitAt?: string | null
  files?: string[]
  tags?: string[]
}

interface ObsExperienceResult {
  operation?: string
  count?: number
  totalHits?: number
  added?: boolean
  entries?: ObsExperienceEntry[]
}

/** One ranked historical match for a current finding (v3.25). */
interface ObsExperienceMatch {
  findingIndex?: number
  score?: number
  reasons?: string[]
  matchedFields?: string[]
  entry?: ObsExperienceEntry
}

/** Latest `iterate_experience` match result scanned out of the session stream. */
interface ObsExperienceMatchResult {
  operation?: string
  count?: number
  considered?: number
  findings?: number
  totalHits?: number
  matches?: ObsExperienceMatch[]
}

interface ObsDefenseEvent {
  id?: string
  timestamp?: string
  round?: number
  type?: string
  description?: string
  defense?: string
  outcome?: string
  file?: string | null
  line?: number | null
  severity?: string
}

interface ObsDefenseResult {
  operation?: string
  count?: number
  language?: string
  counts?: Record<string, number>
  events?: ObsDefenseEvent[]
}

/** Opaque slot props: heterogeneous per-slot payloads. */
type SlotProps = Record<string, unknown>

/** Token map passed to theme.overrideTokens (light + dark per dsw token). */
type IterateTokenMap = Record<string, { light: string; dark: string }>

/** Subset of the dsh client runtime context used by this plugin. */
interface ClientContext {
  slots?: SlotsService
  theme?: ThemeService
  get?(service: string, optional?: boolean): unknown
  on?(event: string, listener: (...args: unknown[]) => void): void | (() => void)
  effect?(task: () => void | (() => void), label?: string): () => void
}

// ─── Constants ───────────────────────────────────────────────────────────────

const PLUGIN_TAG = 'iterate-ui'

/** localStorage key prefix for triage verdicts. */
const TRIAGE_STORAGE_PREFIX = 'iterate.triage.'

/** localStorage key for the theme skin toggle. */
const THEME_STORAGE_KEY = 'iterate.theme.enabled'

/** Theme override source name (matches the doc §16.1). */
const THEME_SOURCE = 'iterate'

/** Theme tokens: 13 dsw tokens, each with light + dark values (warm amber accent). */
const ITERATE_TOKENS: IterateTokenMap = {
  '--dsw-alias-bg-base': { light: '#FAF8F5', dark: '#171412' },
  '--dsw-alias-bg-layer-1': { light: '#FFFFFF', dark: '#1F1B17' },
  '--dsw-alias-bg-layer-2': { light: '#F4F1EA', dark: '#27221C' },
  '--dsw-alias-bg-overlay': { light: 'rgba(255,255,255,0.96)', dark: 'rgba(23,20,18,0.96)' },
  '--dsw-alias-border-l1': { light: '#E8E2D8', dark: '#332C25' },
  '--dsw-alias-border-l2': { light: '#DDD5C9', dark: '#3C342B' },
  '--dsw-alias-brand-primary': { light: '#B45309', dark: '#F59E0B' },
  '--dsw-alias-label-primary': { light: '#1C1917', dark: '#F5F0EA' },
  '--dsw-alias-label-secondary': { light: '#57534E', dark: '#A9A29B' },
  '--dsw-alias-state-error-primary': { light: '#DC2626', dark: '#F87171' },
  '--dsw-alias-state-success-primary': { light: '#15803D', dark: '#4ADE80' },
  '--dsw-alias-state-warn-primary': { light: '#D97706', dark: '#FBBF24' },
  '--dsw-specific-sidebar-fill': { light: '#F5F2EC', dark: '#14110E' },
}

/** Injected stylesheet. Every selector is prefixed to avoid clobbering dsh. */
const ITERATE_CSS = `
[data-iterate-root] { box-sizing: border-box; font-family: var(--dsw-font-sans, system-ui, sans-serif); }
[data-iterate-root] * , [data-iterate-root] *::before, [data-iterate-root] *::after { box-sizing: border-box; }

.iterate-dashboard {
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 8px 14px; margin: 6px 0;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  font-size: 12px; color: var(--dsw-alias-label-primary);
}
.iterate-round-badge {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 3px 10px; border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);
  color: var(--dsw-alias-brand-primary); font-weight: 600; white-space: nowrap;
}
.iterate-round-badge[data-pulse] { animation: iterate-pulse 700ms ease-out; }
@keyframes iterate-pulse {
  0% { transform: scale(1); box-shadow: 0 0 0 0 color-mix(in srgb, var(--dsw-alias-brand-primary) 60%, transparent); }
  50% { transform: scale(1.12); box-shadow: 0 0 0 6px color-mix(in srgb, var(--dsw-alias-brand-primary) 0%, transparent); }
  100% { transform: scale(1); box-shadow: 0 0 0 0 transparent; }
}
.iterate-progress { flex: 1 1 120px; min-width: 120px; height: 6px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.iterate-progress-fill { height: 100%; border-radius: 999px; background: var(--dsw-alias-brand-primary); transition: width 300ms ease; }
.iterate-metric { display: inline-flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.iterate-sev-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.iterate-dim-badge {
  padding: 2px 8px; border-radius: 6px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary); font-size: 11px; white-space: nowrap;
}

.iterate-triage { margin: 10px 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
.iterate-triage-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.iterate-triage-hint { font-size: 11px; font-weight: 400; color: var(--dsw-alias-label-secondary); }
.iterate-finding { padding: 10px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.iterate-finding:last-child { border-bottom: none; }
.iterate-finding-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.iterate-finding-file { font-family: var(--dsw-font-mono, ui-monospace, monospace); color: var(--dsw-alias-label-primary); }
.iterate-finding-summary { margin-top: 4px; font-size: 12px; color: var(--dsw-alias-label-primary); line-height: 1.5; }
.iterate-finding-actions { display: flex; gap: 6px; margin-top: 8px; }
.iterate-vbtn {
  padding: 3px 10px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
  font-size: 11px; cursor: pointer;
}
.iterate-vbtn[data-active="keep"] { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); }
.iterate-vbtn[data-active="skip"] { border-color: var(--dsw-alias-state-warn-primary); color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); }
.iterate-vbtn[data-active="ignore"] { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); }
.iterate-triage-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 10px 14px; background: var(--dsw-alias-bg-layer-2); font-size: 11px; color: var(--dsw-alias-label-secondary); }
.iterate-btn {
  padding: 4px 10px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 11px; cursor: pointer;
}
.iterate-btn[data-primary] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.iterate-btn[data-copied] { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); }
.iterate-btn[data-failed], .iterate-cmd[data-failed] { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.iterate-payload { width: 100%; margin-top: 8px; padding: 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11px; white-space: pre-wrap; }

.iterate-stats { margin: 10px 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 12px 14px; }
.iterate-stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(90px, 1fr)); gap: 8px; margin-top: 8px; }
.iterate-stat { padding: 8px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); text-align: center; }
.iterate-stat-num { font-size: 18px; font-weight: 700; color: var(--dsw-alias-label-primary); }
.iterate-stat-label { font-size: 10px; color: var(--dsw-alias-label-secondary); margin-top: 2px; }

.iterate-capsule {
  position: fixed; bottom: 24px; right: 24px; z-index: 9999;
  padding: 8px 14px; border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary); font-size: 12px; box-shadow: 0 4px 16px rgba(0,0,0,0.15);
  animation: iterate-fadein 200ms ease-out; pointer-events: auto;
}
@keyframes iterate-fadein { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }

.iterate-settings { display: flex; flex-direction: column; gap: 12px; padding: 4px 2px 12px; }
.iterate-settings-title { font-size: 14px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.iterate-settings-desc { font-size: 12px; color: var(--dsw-alias-label-secondary); margin-top: 3px; line-height: 1.5; }
.iterate-chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-secondary); }

/* Filter bar + batch toolbar (triage) */
.iterate-filter { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-secondary); }
.iterate-filter-select { padding: 4px 8px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 11px; }
.iterate-filter-search { padding: 4px 8px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 11px; min-width: 140px; }
.iterate-filter-search::placeholder { color: var(--dsw-alias-label-secondary); }
.iterate-filter-count { margin-left: auto; white-space: nowrap; }
.iterate-filter-chip { padding: 3px 9px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; cursor: pointer; }
@media (hover: hover) { .iterate-filter-chip:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); } }
.iterate-filter-chip[data-active] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); font-weight: 600; }
.iterate-filter-clear { padding: 3px 9px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent); color: var(--dsw-alias-state-warn-primary); background: transparent; font-size: 11px; cursor: pointer; }
@media (hover: hover) { .iterate-filter-clear:hover { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent); } }
.iterate-batch { display: flex; align-items: center; gap: 6px; padding: 8px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-secondary); }
.iterate-batch-label { margin-right: 2px; }
.iterate-batch-btn { padding: 3px 8px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; cursor: pointer; }
@media (hover: hover) { .iterate-batch-btn:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); } }
.iterate-finding[data-selected] { outline: 1px solid var(--dsw-alias-brand-primary); outline-offset: -1px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent); }

/* Trend chart (inline SVG) */
.iterate-trend { display: flex; align-items: flex-end; gap: 3px; height: 26px; padding: 2px 0; }
.iterate-trend-bar { width: 6px; border-radius: 2px 2px 0 0; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 70%, var(--dsw-alias-bg-layer-2)); }
.iterate-trend-bar[data-hot] { background: var(--dsw-alias-brand-primary); }

/* History panel */
.iterate-history { margin: 10px 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
.iterate-history-body { padding: 10px 14px; }
.iterate-history-table { width: 100%; border-collapse: collapse; font-size: 11px; color: var(--dsw-alias-label-primary); }
.iterate-history-table th { text-align: left; font-weight: 600; color: var(--dsw-alias-label-secondary); padding: 4px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.iterate-history-table td { padding: 4px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.iterate-history-table tr:last-child td { border-bottom: none; }
.iterate-history-num { font-weight: 600; }
.iterate-history-trendline { margin-top: 10px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.iterate-completion { margin-top: 8px; padding: 6px 10px; border-radius: 8px; font-size: 11px; }
.iterate-completion[data-ok] { border: 1px solid var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); }
.iterate-completion[data-warn] { border: 1px solid var(--dsw-alias-state-warn-primary); color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent); }
.iterate-capsule[data-ok] { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); }
.iterate-chip[data-ok] { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); }
.iterate-batch-check { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; cursor: pointer; }
.iterate-batch-check input { margin: 0; cursor: pointer; }

/* Meta-review verdict banner (dry-run closing result) */
.iterate-verdict { margin: 10px 0; padding: 10px 14px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 12px; color: var(--dsw-alias-label-primary); }
.iterate-verdict-tag { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-weight: 600; white-space: nowrap; }
.iterate-verdict-tag[data-ok] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent); }
.iterate-verdict-tag[data-warn] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); }
.iterate-verdict-detail { display: inline-flex; align-items: center; gap: 10px; flex-wrap: wrap; color: var(--dsw-alias-label-secondary); }
.iterate-verdict-item { white-space: nowrap; }
.iterate-verdict-item b { color: var(--dsw-alias-label-primary); font-weight: 600; }

/* Settings page redesign: grouped cards + switch + code blocks. */
.iterate-settings { display: flex; flex-direction: column; gap: 14px; padding: 6px 2px 16px; }
.iterate-scard { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 14px 16px; }
.iterate-scard-head { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
.iterate-scard-title { font-size: 14px; font-weight: 650; color: var(--dsw-alias-label-primary); letter-spacing: -0.01em; }
.iterate-scard-desc { font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-secondary); margin-top: 4px; }
.iterate-scard-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

/* Status pill */
.iterate-pill { display: inline-flex; align-items: center; gap: 7px; padding: 3px 11px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent); }
.iterate-pill-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }

/* Interruption / resume + attachment chips (dashboard) */
.iterate-chip-resume { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent); }
.iterate-chip-images { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }
/* Live workflow-phase chip (dashboard) */
.iterate-chip-phase { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 14%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 26%, transparent); }
.iterate-chip-phase[data-live] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent); }

/* v3.0: task_mode indicator chip */
.iterate-chip-taskmode { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.iterate-chip-taskmode[data-mode="code"] { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }
.iterate-chip-taskmode[data-mode="iterate"] { color: #B45309; background: color-mix(in srgb, #B45309 12%, transparent); border: 1px solid color-mix(in srgb, #B45309 28%, transparent); }

/* v3.0: Quality gate status */
.iterate-gate { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.iterate-gate[data-status="pass"] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent); }
.iterate-gate[data-status="fail"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent); }
.iterate-gate[data-status="pending"] { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-label-secondary) 28%, transparent); }
.iterate-gate[data-status="warn"] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent); }

/* v3.0: Experience bank hit highlight */
.iterate-exp-hit { display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px; border-radius: 6px; background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent); font-size: 11px; color: var(--dsw-alias-state-success-primary); }
.iterate-exp-hit b { font-weight: 600; }

/* v3.0: Defense event type badges */
.iterate-defense-badge { display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.iterate-defense-badge[data-type="precondition_failed"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent); }
.iterate-defense-badge[data-type="rollback"] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent); }
.iterate-defense-badge[data-type="invariant_violated"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent); }
.iterate-defense-badge[data-type="assumption_falsified"] { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }

/* v3.0: Command buttons */
.iterate-cmd { padding: 4px 10px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 11px; cursor: pointer; font-weight: 500; }
@media (hover: hover) { .iterate-cmd:hover { background: var(--dsw-alias-bg-layer-2); } }
.iterate-cmd[data-primary] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.iterate-cmd[data-danger] { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); color: var(--dsw-alias-state-error-primary); }
.iterate-cmd:disabled { opacity: 0.5; cursor: not-allowed; }

/* v3.0: Dimension score bar */
.iterate-dim-score { display: flex; align-items: center; gap: 6px; font-size: 11px; }
.iterate-dim-score-bar { width: 60px; height: 6px; border-radius: 3px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.iterate-dim-score-fill { height: 100%; border-radius: 3px; transition: width 300ms ease; }
.iterate-dim-score-fill[data-status="pass"] { background: var(--dsw-alias-state-success-primary); }
.iterate-dim-score-fill[data-status="warn"] { background: var(--dsw-alias-state-warn-primary); }
.iterate-dim-score-fill[data-status="fail"] { background: var(--dsw-alias-state-error-primary); }

/* Accessibility-switch toggle */
.iterate-switch { position: relative; width: 42px; height: 24px; border-radius: 999px; padding: 0; cursor: pointer; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); transition: background-color 160ms ease, border-color 160ms ease; }
.iterate-switch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.iterate-switch-knob { position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: var(--dsw-alias-label-secondary); transition: transform 160ms ease, background-color 160ms ease; }
.iterate-switch[data-on] { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.iterate-switch[data-on] .iterate-switch-knob { transform: translateX(18px); background: #FFFFFF; }

/* Shared keyboard focus ring for every iterate interactive control */
.iterate-btn:focus-visible, .iterate-vbtn:focus-visible, .iterate-batch-btn:focus-visible,
.iterate-filter-select:focus-visible, .iterate-filter-search:focus-visible,
.iterate-finding:focus-visible, .iterate-switch:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px;
}

/* Dashboard empty/onboarding state */
.iterate-dashboard-empty { opacity: 0.75; }
.iterate-empty-hint { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.iterate-dashboard-launch { display: inline-flex; align-items: center; gap: 6px; }

/* v3.21: empty-composer inline run hint (dsh 0.2.3-alpha.1 placeholder slot) */
.iterate-composer-hint {
  font-size: 13px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
  white-space: normal;
}

/* v3.21: session panel-toggle run indicator (status dot / ✓) */
.iterate-session-indicator {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 10px;
  height: 10px;
  font-size: 10px;
  line-height: 1;
  border-radius: 50%;
  color: transparent;
  background: var(--dsw-alias-brand-primary);
  /* Pulse softly while a run is live so the toggle reads as "something is
     happening" without stealing attention. */
  animation: iterate-indicator-pulse 2.4s ease-in-out infinite;
}
.iterate-session-indicator[data-run-state='converged'] {
  color: var(--dsw-alias-state-success-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 18%, transparent);
  animation: none;
}
.iterate-session-indicator[data-run-state='active'] {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, transparent);
  animation: none;
}
@keyframes iterate-indicator-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}
@media (prefers-reduced-motion: reduce) {
  .iterate-session-indicator { animation: none; }
}

/* v3.24: iterate actions on the user message that starts a turn
   (conversation.chat.user-actions). Compact icon buttons matching the host's
   message action row; the tooltip carries the bilingual label. */
.iterate-user-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.iterate-user-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
}
@media (hover: hover) {
  .iterate-user-action:hover {
    background: var(--dsw-alias-background-hover);
    color: var(--dsw-alias-label-primary);
  }
}
.iterate-user-action:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.iterate-user-action[data-copied] {
  color: var(--dsw-alias-state-success-primary);
}
.iterate-user-action[data-copy-error] {
  color: var(--dsw-alias-state-error-primary);
}

/* Convergence-completed progress fill */
.iterate-progress-fill-done { background: var(--dsw-alias-state-success-primary); }

/* Batch scope segmented control */
.iterate-batch-scope { opacity: 0.6; }
.iterate-batch-scope-on { opacity: 1; border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary); }

/* Overflow dimension chip */
.iterate-dim-more { opacity: 0.7; font-style: italic; }

/* Button variants */
.iterate-btn[data-ghost] { background: transparent; }
.iterate-btn[data-danger] { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); color: var(--dsw-alias-state-error-primary); background: transparent; }
@media (hover: hover) { .iterate-btn[data-danger]:hover { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); } }
.iterate-btn[data-confirm] { border-color: var(--dsw-alias-state-error-primary); color: #FFFFFF; background: var(--dsw-alias-state-error-primary); }

/* Collapsible guide / status code blocks */
.iterate-guide { margin-top: 4px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; overflow: hidden; background: var(--dsw-alias-bg-layer-2); }
.iterate-guide-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; background: var(--dsw-alias-bg-layer-2); border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 12px; color: var(--dsw-alias-label-secondary); }
.iterate-guide-body { padding: 12px 14px; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11.5px; line-height: 1.75; white-space: pre-wrap; color: var(--dsw-alias-label-primary); max-height: 260px; overflow: auto; }

/* ── Runtime observatory panel ──────────────────────────────────────────── */
.iterate-obs { margin: 6px 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); overflow: hidden; font-size: 12px; color: var(--dsw-alias-label-primary); }
.iterate-obs-head { display: flex; align-items: center; gap: 10px; padding: 8px 14px; cursor: pointer; border-bottom: 1px solid var(--dsw-alias-border-l1); flex-wrap: wrap; }
.iterate-obs-head[data-closed] { border-bottom: none; }
.iterate-obs-title { font-weight: 650; }
.iterate-obs-badge { display: inline-flex; align-items: center; gap: 6px; padding: 2px 10px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); color: var(--dsw-alias-brand-primary); font-size: 11px; font-weight: 600; white-space: nowrap; }
.iterate-obs-badge[data-live] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); }
.iterate-obs-head-meta { margin-left: auto; font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.iterate-obs-tabs { display: flex; gap: 4px; padding: 8px 14px 0; flex-wrap: wrap; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.iterate-obs-tab { padding: 4px 10px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; cursor: pointer; }
.iterate-obs-tab[data-active] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.iterate-obs-body { padding: 12px 14px; max-height: 460px; overflow: auto; }
.iterate-obs-block { border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; overflow: hidden; margin-bottom: 8px; }
.iterate-obs-block:last-child { margin-bottom: 0; }
.iterate-obs-block-head { display: flex; align-items: center; gap: 8px; padding: 7px 10px; background: var(--dsw-alias-bg-layer-2); border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-primary); flex-wrap: wrap; }
.iterate-obs-block-head[data-click] { cursor: pointer; }
.iterate-obs-block-body { padding: 8px 10px; }
.iterate-obs-chip { display: inline-flex; align-items: center; gap: 6px; padding: 2px 8px; border-radius: 6px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
/* Gap #6: validation / gate status colors (pass=green, fail=red). */
.iterate-obs-chip[data-status="pass"], .iterate-obs-badge[data-status="pass"] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent); }
.iterate-obs-chip[data-status="fail"], .iterate-obs-badge[data-status="fail"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent); }
.iterate-obs-row[data-status="fail"] { color: var(--dsw-alias-state-error-primary); }
.iterate-obs-row[data-highlight] { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent); border-radius: 6px; padding-left: 6px; padding-right: 6px; border-bottom-color: transparent; font-weight: 600; }
/* Gap #13: cross-round comparison table. */
.iterate-obs-table { width: 100%; border-collapse: collapse; font-size: 11px; }
.iterate-obs-table th, .iterate-obs-table td { text-align: left; padding: 5px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); white-space: nowrap; }
.iterate-obs-table th { color: var(--dsw-alias-label-secondary); font-weight: 600; }
.iterate-obs-table td { color: var(--dsw-alias-label-primary); }
.iterate-obs-msg { padding: 2px 0; color: var(--dsw-alias-label-secondary); line-height: 1.5; font-size: 11px; word-break: break-word; }
.iterate-obs-file { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; color: var(--dsw-alias-label-secondary); word-break: break-all; }
.iterate-obs-bar { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--dsw-alias-label-secondary); flex-wrap: wrap; }
.iterate-obs-bar b { color: var(--dsw-alias-label-primary); font-weight: 600; }
.iterate-obs-mono { font-family: var(--dsw-font-mono, ui-monospace, monospace); }
.iterate-obs-code { padding: 6px 8px; margin-top: 4px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: pre-wrap; word-break: break-all; }
.iterate-obs-input { width: 100%; padding: 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 11px; resize: vertical; }
.iterate-obs-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.iterate-obs-input::placeholder { color: var(--dsw-alias-label-secondary); }
.iterate-obs-empty { font-size: 11px; color: var(--dsw-alias-label-secondary); padding: 8px 0; }
.iterate-obs-row { display: flex; align-items: center; gap: 8px; padding: 5px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-secondary); flex-wrap: wrap; }
.iterate-obs-row:last-child { border-bottom: none; }
.iterate-obs-livebadge { display: inline-flex; align-items: center; gap: 4px; padding: 1px 7px; border-radius: 6px; border: 1px solid currentColor; background: color-mix(in srgb, currentColor 10%, transparent); font-size: 10.5px; font-weight: 600; white-space: nowrap; }

/* v3.20 — evidence viewers: F4 inline diff + F6 command output. Read-only
   code surfaces, so they stay monospace, scroll vertically, and wrap long
   tokens instead of forcing the panel wide (390px viewport safe). */
.iterate-val-item { border-bottom: 1px solid var(--dsw-alias-border-l1); }
.iterate-val-item:last-child { border-bottom: none; }
.iterate-val-item > .iterate-obs-row { border-bottom: none; }
.iterate-obs-output { margin-top: 6px; }
.iterate-diff-wrap { margin-top: 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; overflow: hidden; }
.iterate-diff-meta { display: flex; align-items: center; gap: 8px; padding: 4px 8px; background: var(--dsw-alias-bg-layer-2); border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 10.5px; color: var(--dsw-alias-label-secondary); flex-wrap: wrap; }
.iterate-diff-stat { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-weight: 600; }
.iterate-diff-stat[data-kind="add"] { color: var(--dsw-alias-state-success-primary); }
.iterate-diff-stat[data-kind="del"] { color: var(--dsw-alias-state-error-primary); }
.iterate-diff {
  margin: 0; padding: 6px 8px; max-height: 320px; overflow: auto;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; line-height: 1.45;
  white-space: normal; tab-size: 2;
}
.iterate-diff-line { display: block; white-space: pre-wrap; overflow-wrap: anywhere; padding: 0 2px; border-left: 2px solid transparent; }
.iterate-diff-line[data-kind="add"] { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border-left-color: var(--dsw-alias-state-success-primary); }
.iterate-diff-line[data-kind="del"] { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border-left-color: var(--dsw-alias-state-error-primary); }
.iterate-diff-line[data-kind="hunk"] { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); }
.iterate-diff-line[data-kind="meta"] { color: var(--dsw-alias-label-secondary); font-style: italic; }
@media (max-width: 480px) {
  .iterate-diff { max-height: 240px; font-size: 10px; }
  .iterate-diff-meta { gap: 6px; }
}

/* v3.19 — iterate-report chat fence card (dsh 0.2.2-rc.2 keyed fence slot).
   Renders in the chat flow where the raw JSON fence used to appear. Density is
   tuned for a conversation column: one header row, one metric row, at most
   three findings. Every color is a dsw token (or color-mix of one), so the
   card follows light/dark and custom themes. */
.iterate-fence {
  margin: 6px 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1); padding: 10px 12px;
  font-size: 12px; color: var(--dsw-alias-label-primary); max-width: 100%; overflow: hidden;
}
.iterate-fence-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.iterate-fence-title { font-weight: 650; }
.iterate-fence-project {
  font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11px;
  color: var(--dsw-alias-label-secondary); max-width: 46ch; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap;
}
.iterate-fence-mode { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-verdict { display: inline-flex; align-items: center; padding: 1px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.iterate-fence-verdict[data-tone="ok"] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 13%, transparent); }
.iterate-fence-verdict[data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 13%, transparent); }
.iterate-fence-verdict[data-tone="muted"] { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 13%, transparent); }
.iterate-fence-metrics { display: flex; align-items: baseline; gap: 14px; flex-wrap: wrap; margin-top: 8px; }
.iterate-fence-metric { display: inline-flex; align-items: baseline; gap: 5px; white-space: nowrap; }
.iterate-fence-metric-label { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-metric-value { font-size: 13px; color: var(--dsw-alias-label-primary); }
.iterate-fence-mix { margin-top: 4px; font-size: 11px; color: var(--dsw-alias-label-secondary); font-family: var(--dsw-font-mono, ui-monospace, monospace); }
.iterate-fence-empty { margin-top: 4px; font-size: 11px; color: var(--dsw-alias-state-success-primary); }
.iterate-fence-gate { margin-top: 8px; padding: 7px 9px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); }
.iterate-fence-gate-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.iterate-fence-gate-label { font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.iterate-fence-gate-status { padding: 1px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 600; }
.iterate-fence-gate-status[data-status="pass"] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 13%, transparent); }
.iterate-fence-gate-status[data-status="warn"] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 13%, transparent); }
.iterate-fence-gate-status[data-status="fail"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 13%, transparent); }
.iterate-fence-gate-status[data-status="pending"] { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 13%, transparent); }
.iterate-fence-gate-meta { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-gate-fail { margin-top: 4px; font-size: 11px; color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; }
.iterate-fence-dims { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
.iterate-fence-dim { display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1); font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-dim-score { font-weight: 600; }
.iterate-fence-dim-score[data-status="pass"] { color: var(--dsw-alias-state-success-primary); }
.iterate-fence-dim-score[data-status="warn"] { color: var(--dsw-alias-state-warn-primary); }
.iterate-fence-dim-score[data-status="fail"] { color: var(--dsw-alias-state-error-primary); }
.iterate-fence-findings { margin-top: 8px; display: flex; flex-direction: column; gap: 4px; }
.iterate-fence-finding { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.iterate-fence-sev { flex-shrink: 0; padding: 0 6px; border-radius: 5px; font-size: 10px; font-weight: 700; text-transform: uppercase; }
.iterate-fence-sev[data-sev="critical"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 15%, transparent); }
.iterate-fence-sev[data-sev="high"] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 15%, transparent); }
.iterate-fence-sev[data-sev="medium"] { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent); }
.iterate-fence-sev[data-sev="low"] { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 15%, transparent); }
.iterate-fence-loc { flex-shrink: 0; max-width: 28ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-summary { min-width: 0; overflow-wrap: anywhere; color: var(--dsw-alias-label-primary); }
.iterate-fence-more { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.iterate-fence-defense { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.iterate-fence-actions { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
.iterate-fence-btn {
  padding: 3px 9px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
  font-size: 11px; cursor: pointer;
}
.iterate-fence-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.iterate-fence-btn[data-copied] { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); }
.iterate-fence-btn[data-failed] { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.iterate-fence-warn {
  margin-bottom: 6px; padding: 4px 8px; border-radius: 6px; font-size: 11px;
  color: var(--dsw-alias-state-warn-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent);
  overflow-wrap: anywhere;
}
@media (max-width: 480px) {
  .iterate-fence { padding: 8px 10px; }
  .iterate-fence-project { max-width: 100%; }
  .iterate-fence-metrics { gap: 10px; }
  .iterate-fence-actions { gap: 4px; }
}

/* v3.18 — dsh-responsive-ui compliance (mobile / touch, see .agents/skills/dsh-responsive-ui) */
/* §1 minimum viewport: 390 CSS px, no unintended horizontal scroll. A mono JSON
   instruction can carry an unbreakable token; wrap it instead of forcing width. */
.iterate-payload { overflow-wrap: anywhere; }
.iterate-obs-mono, .iterate-obs-code { max-width: 100%; }
@media (max-width: 480px) {
  .iterate-progress { min-width: 0; flex-basis: 100%; }
  .iterate-filter-search { min-width: 0; flex: 1 1 140px; }
  .iterate-obs-head { padding: 8px 10px; }
  .iterate-triage-foot, .iterate-filter { padding: 8px 10px; }
}
/* §9 input floor: a coarse pointer must not trip iOS Safari's focus zoom. */
@media (pointer: coarse) {
  .iterate-filter-search, .iterate-filter-select, .iterate-obs-input { font-size: 16px; }
}

/* v3.27 — inline verdict badge in the tool-call row accessory seat
   (dsh 0.4.1-alpha.1 tool.call.annotation slot). One compact line, never
   taller than the row; truncates instead of forcing the chat column wide. */
.iterate-tool-annotation {
  display: inline-flex; align-items: center; max-width: 260px; height: 18px;
  padding: 0 7px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
  font-size: 11px; font-weight: 600; line-height: 16px; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis; vertical-align: middle;
}
.iterate-tool-annotation[data-tone="ok"] {
  color: var(--dsw-alias-state-success-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);
}
.iterate-tool-annotation[data-tone="warn"] {
  color: var(--dsw-alias-state-warn-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 30%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent);
}
.iterate-tool-annotation[data-tone="bad"] {
  color: var(--dsw-alias-state-error-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
}
.iterate-tool-annotation[data-tone="info"] {
  color: var(--dsw-alias-brand-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
}
@media (max-width: 480px) {
  .iterate-tool-annotation { max-width: 160px; }
}
`

// ─── Small helpers ───────────────────────────────────────────────────────────

/** Namespaced logger (kept minimal; only errors/warnings, no debug spam). */
function log(...args: unknown[]): void {
  if (typeof console !== 'undefined' && typeof console.error === 'function') {
    console.error(`[${PLUGIN_TAG}]`, ...args)
  }
}

/** Safe localStorage wrapper (never throws in private mode / SSR). */
function createStorage(): {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
  keys(): string[]
} {
  try {
    const testKey = '__iterate_storage_test__'
    window.localStorage.setItem(testKey, '1')
    window.localStorage.removeItem(testKey)
    return {
      get(key) { return window.localStorage.getItem(key) },
      set(key, value) { window.localStorage.setItem(key, value) },
      remove(key) { window.localStorage.removeItem(key) },
      keys() { return Object.keys(window.localStorage) },
    }
  } catch {
    const mem = new Map<string, string>()
    return {
      get(key) { return mem.has(key) ? mem.get(key) as string : null },
      set(key, value) { mem.set(key, value) },
      remove(key) { mem.delete(key) },
      keys() { return [...mem.keys()] },
    }
  }
}

/**
 * Remove every stored key with the given prefix (e.g. all triage verdicts).
 * Returns how many keys were removed.
 */
function removeStorageByPrefix(prefix: string): number {
  if (!storage) return 0
  let removed = 0
  try {
    for (const key of storage.keys()) {
      if (key.startsWith(prefix)) {
        storage.remove(key)
        removed++
      }
    }
  } catch (err) {
    log('failed to clear storage prefix', prefix, err)
  }
  return removed
}

// ─── Language (bilingual UI) ─────────────────────────────────────────────────

/**
 * Subscribe a component to language changes. Components that render `t()` /
 * `tf()` must call this so a language switch repaints them — the slot
 * wrappers registered in `apply()` apply it once per slot, so no panel can be
 * forgotten. The hook itself lives in `lang.ts` because the report-fence layer
 * (`fence.ts`) needs the same binding.
 */

/**
 * Newest session published by the session-scoped slots (session-cache.ts).
 * `useSyncExternalStore` keeps a root-scoped panel consistent with the store
 * even when a session lands between render and effect.
 */
function useSessionSnapshot(): unknown {
  return React.useSyncExternalStore(subscribeSession, readSession, readSession)
}

/**
 * Session for a specific session identity (v3.21). The composer placeholder
 * and the session panel-toggle indicator are session-scoped but receive only a
 * `sessionId`; they look the session up from the keyed cache. `useSyncExternalStore`
 * keeps them consistent when the session slots publish a fresh snapshot.
 */
function useSessionById(id: string | undefined | null): unknown {
  return React.useSyncExternalStore(
    subscribeSession,
    () => readSessionById(id),
    () => readSessionById(id),
  )
}

/** Wrap a slot component so its whole subtree re-renders on a language change. */
function withLang<P extends object>(Component: React.ComponentType<P>): React.ComponentType<P> {
  return function LangScoped(props: P) {
    useLang()
    return React.createElement(Component, props)
  }
}

/** Copy text to the clipboard, resolving to whether it actually succeeded. */
function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => false,
    )
  }
  return Promise.resolve(false)
}

/**
 * Trigger a browser download of `text` as a file. Resolves to whether the
 * download was actually initiated (fails silently when the DOM/Blob APIs are
 * unavailable, e.g. in a sandboxed renderer without scripting).
 */
function downloadTextFile(filename: string, text: string, mime = 'application/json;charset=utf-8'): boolean {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return false
  try {
    const blob = new Blob([text], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    // Release the object URL on the next tick so the download has time to start.
    setTimeout(() => URL.revokeObjectURL(url), 0)
    return true
  } catch {
    return false
  }
}

/** Literal severity keys recognized by SEVERITY_LABEL / SEVERITY_COLOR. */
const SEVERITY_KEYS = ['critical', 'high', 'medium', 'low'] as const

/** Coerce an arbitrary severity string to a known key, defaulting to `low`. */
function coerceSeverity(severity: string | undefined): (typeof SEVERITY_KEYS)[number] {
  return (SEVERITY_KEYS as readonly string[]).includes(severity ?? '')
    ? (severity as (typeof SEVERITY_KEYS)[number])
    : 'low'
}

/** Severity accent color with safe fallback. */
function severityColor(severity: string | undefined): string {
  return SEVERITY_COLOR[coerceSeverity(severity)]
}

/** Severity short label with safe fallback. */
function severityLabel(severity: string | undefined): string {
  return SEVERITY_LABEL[coerceSeverity(severity)]
}

/** Render a config value read back from the session (arrays stay inline JSON). */
function formatConfigValue(value: unknown): string {
  if (typeof value === 'string') return value
  if (value === undefined) return '—'
  if (value === null) return 'null'
  try {
    return JSON.stringify(value) ?? String(value)
  } catch {
    return String(value)
  }
}

/** Wrap a badge in full-width (zh) or ASCII (en) parentheses. */
function parenthesize(label: string): string {
  return getLang() === 'en' ? ` (${label})` : `（${label}）`
}

/** Badge text for the run's live/finished state, annotated with the stop reason. */
function runStatusText(live: boolean, manifest: ObsManifest | null | undefined): string {
  if (live) return t('运行中')
  const reason = manifest && typeof manifest.stoppedReason === 'string' ? manifest.stoppedReason : ''
  return reason ? stoppedReasonLabel(reason, getLang()) : t('已结束')
}

/** Resolve the slots service: prefer the typed `ctx.slots`, fall back to `ctx.get`. */
function readSlots(ctx: ClientContext): SlotsService | undefined {
  if (ctx && ctx.slots && typeof ctx.slots.inject === 'function' && typeof ctx.slots.register === 'function') {
    return ctx.slots
  }
  const raw = ctx && typeof ctx.get === 'function' ? ctx.get('slots', false) : undefined
  if (raw && typeof (raw as SlotsService).inject === 'function' && typeof (raw as SlotsService).register === 'function') {
    return raw as SlotsService
  }
  return undefined
}

/** Resolve the theme service: prefer the typed `ctx.theme`, fall back to `ctx.get`. */
function readTheme(ctx: ClientContext): ThemeService | undefined {
  if (ctx && ctx.theme && typeof ctx.theme.overrideTokens === 'function') {
    return ctx.theme
  }
  const raw = ctx && typeof ctx.get === 'function' ? ctx.get('theme', false) : undefined
  if (raw && typeof (raw as ThemeService).overrideTokens === 'function') {
    return raw as ThemeService
  }
  return undefined
}

/**
 * Resolve the dsh 0.2.2-alpha.3 `contextMenus` service. Unlike slots/theme it
 * is NOT in the typed `ClientContext`, so it is probed through `ctx.get` (the
 * cordis service locator) and structurally validated. A host that predates the
 * capability returns `undefined` and the plugin simply has no menu entries.
 */
function readContextMenus(ctx: ClientContext): ContextMenusService | undefined {
  if (!ctx || typeof ctx.get !== 'function') return undefined
  const raw = ctx.get('contextMenus', false)
  if (!raw || typeof raw !== 'object') return undefined
  const svc = raw as { register?: unknown; notify?: unknown }
  if (typeof svc.register !== 'function') return undefined
  if (typeof svc.notify !== 'function') return undefined
  return svc as unknown as ContextMenusService
}

/**
 * Resolve the dsh 0.2.2-rc.1 `shortcuts` service. Like contextMenus it is NOT
 * in the typed `ClientContext`, so it is probed through `ctx.get` and
 * structurally validated. A host that predates the capability returns
 * `undefined` and the plugin simply has no keyboard command.
 */
function readShortcuts(ctx: ClientContext): ShortcutsService | undefined {
  if (!ctx || typeof ctx.get !== 'function') return undefined
  const raw = ctx.get('shortcuts', false)
  if (!raw || typeof raw !== 'object') return undefined
  const svc = raw as { register?: unknown }
  if (typeof svc.register !== 'function') return undefined
  return svc as unknown as ShortcutsService
}

/**
 * Extract a session identifier from an opaque host-shaped session object.
 * The slot `props.session` shape is host-defined; this probes the common
 * keys so the observatory open-event can target the right session and be
 * ignored by every other mounted panel. Returns `null` when unknown (the
 * panel then responds to any open event — the single-panel fallback).
 */
function sessionIdOfSession(session: unknown): string | null {
  if (!session || typeof session !== 'object') return null
  const s = session as Record<string, unknown>
  const candidates = [
    s.sessionId, s.id, s.header, s.session,
  ] as unknown[]
  for (const c of candidates) {
    if (typeof c === 'string' && c) return c
    if (c && typeof c === 'object') {
      const o = c as Record<string, unknown>
      for (const k of ['sessionId', 'id']) {
        if (typeof o[k] === 'string' && o[k]) return o[k] as string
      }
    }
  }
  return null
}

// ─── Module-level runtime state (shared across slots) ────────────────────────

let slotsSvc: SlotsService | undefined = undefined
let themeSvc: ThemeService | undefined = undefined
let storage: ReturnType<typeof createStorage> | null = null
let themeDisposer: (() => void) | null = null
let themeListener: (() => void) | null = null
let themeEnabled = true
/** v3.14: right-click menu contribution disposer (re-apply() never stacks). */
let menuDisposer: (() => void) | null = null
/** v3.15: keyboard-command contribution disposer (re-apply() never stacks). */
let shortcutDisposer: (() => void) | null = null
const roundPulseListeners: Array<(payload: { round: number; converged: boolean }) => void> = []

/**
 * Emit a "round changed" pulse to subscribed components.
 * The payload is `{ round, converged }` so the overlay capsule can surface
 * completion AND convergence in one notification.
 */
function emitRoundPulse(round: number, converged: boolean): void {
  const payload = { round, converged: converged === true }
  for (const fn of roundPulseListeners.slice()) fn(payload)
}

/** Apply the iterate theme skin (idempotent). */
function applyThemeSkin(): void {
  if (!themeSvc || typeof themeSvc.overrideTokens !== 'function') return
  // Never stack disposers: drop any previously applied override first.
  clearThemeSkin()
  themeDisposer = themeSvc.overrideTokens(THEME_SOURCE, ITERATE_TOKENS)
}

/** Remove the iterate theme skin (idempotent). */
function clearThemeSkin(): void {
  if (themeDisposer) {
    try { themeDisposer() } catch (err) { log('theme disposer failed', err) }
    themeDisposer = null
  }
}

/**
 * Register the theme/change hook exactly once per client lifecycle.
 * The listener is tracked so a re-`apply()` (hot reload / re-mount) never
 * stacks a second copy — every new registration first drops the previous
 * one, and `ctx.effect` pairs it off when the client unmounts.
 */
function registerThemeListener(ctx: ClientContext): void {
  if (typeof ctx.on !== 'function') return
  if (themeListener) {
    try { themeListener() } catch { /* noop */ }
    themeListener = null
  }
  const off = ctx.on('theme/change', () => {
    if (themeEnabled) applyThemeSkin()
  })
  // `ctx.on` may return void (no unsubscribe support) — only track a callback.
  themeListener = typeof off === 'function' ? off : null
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => {
      if (themeListener) {
        try { themeListener() } catch { /* noop */ }
        themeListener = null
      }
    })
  }
}

/** Persist + apply the theme preference. */
function setThemeEnabled(enabled: boolean): void {
  themeEnabled = enabled
  if (storage) storage.set(THEME_STORAGE_KEY, enabled ? '1' : '0')
  if (enabled) applyThemeSkin()
  else clearThemeSkin()
}

// ─── Components (React.createElement trees) ──────────────────────────────────

/** Find the latest report inside a session snapshot (normalized). */
function latestReport(session: unknown): ReviewReport | null {
  if (!session) return null
  const raw = scanSessionForReport(session) || findReportInObject(session, undefined, 24)
  return raw ? normalizeReport(raw) as ReviewReport : null
}

/** Inline bar chart of findings-by-round (pure divs, no SVG needed). */
function TrendChart({ points }: { points: Array<{ round: number; count: number }> }) {
  if (!points || points.length === 0) return null
  const max = trendMax(points)
  const bars = points.map((p) =>
    React.createElement('div', {
      key: p.round,
      className: 'iterate-trend-bar',
      'data-hot': p.count > 0 ? '' : undefined,
      title: tf(`Round {a0}：{a1} 项`, { a0: p.round, a1: p.count }),
      style: { height: `${Math.max(4, Math.round((p.count / max) * 24))}px` },
    }),
  )
  // Accessible summary: the per-round counts are otherwise invisible to
  // assistive tech (mouse-only title divs).
  const summary = points.map((p) => `Round ${p.round}: ${p.count}`).join(', ')
  return React.createElement('div', {
    className: 'iterate-trend',
    role: 'img',
    'aria-label': tf(`各轮发现数量趋势：{a0}`, { a0: summary }),
  }, ...bars)
}

/** Start-iteration launcher shown on the empty dashboard: copies a runnable
 *  instruction (the browser cannot invoke harness tools directly, so every
 *  action follows the panel's copy-to-command pattern).
 *
 *  Gap #1: the plugin registers NO dsh command (`src/index.ts` only registers
 *  17 tools + a system prompt), so `/iterate` never existed — the copied text
 *  is now a natural-language instruction from `START_INSTRUCTIONS`, which the
 *  model resolves through the `workflow` tool exactly as the skill prompt
 *  teaches. Label/tooltip say "指令", never "命令". */
function StartIterationButton() {
  const [copied, setCopied] = React.useState<string | null>(null)
  const [failed, setFailed] = React.useState<string | null>(null)
  const timers = React.useRef<number[]>([])
  React.useEffect(
    () => () => {
      for (const t of timers.current) clearTimeout(t)
      timers.current = []
    },
    [],
  )
  const copy = (key: string, text: string) => {
    copyText(text).then((ok) => {
      if (ok) {
        setFailed(null)
        setCopied(key)
        const t = window.setTimeout(() => setCopied((cur) => (cur === key ? null : cur)), 1600)
        timers.current.push(t)
      } else {
        // Copy failure must be visible, not silent — otherwise the button
        // looks like a no-op and the user never learns the instruction text.
        setCopied(null)
        setFailed(key)
      }
    })
  }
  const btn = (key: string, label: string, command: string, primary: boolean, title: string) =>
    React.createElement('button', {
      key,
      className: 'iterate-cmd',
      'data-primary': primary ? '' : undefined,
      'data-copied': copied === key ? '' : undefined,
      'data-failed': failed === key ? '' : undefined,
      onClick: () => copy(key, command),
      title,
    }, copied === key ? t('已复制') : failed === key ? t('复制失败') : label)
  return React.createElement(
    'span',
    { className: 'iterate-dashboard-launch' },
    btn('start-full', t('完整迭代'), START_INSTRUCTIONS.full, true, t('复制启动指令：完整「审查 → 修复 → 验证 → 复盘」闭环（粘贴给模型即可）')),
    btn('start-review', t('仅评审'), START_INSTRUCTIONS.reviewOnly, false, t('复制启动指令：只审查不修改（dry-run）（粘贴给模型即可）')),
  )
}

/** Dashboard: live convergence strip above the composer.
 *
 * The `conversation.input.dock` slot's owner share is `InputZone`, which
 * provides `session` as a point-in-time ConversationSnapshot directly — no
 * subscription needed. Per the slot contract: "Read only `session`/`input`
 * off the owner share — both are point-in-time snapshots re-rendered for
 * you, never subscribe."
 */
function ConvergenceDashboard(props: SlotProps) {
  const [pulseKey, setPulseKey] = React.useState(0)
  // The `conversation.input.dock` slot owner share (InputZone) provides
  // `session` as a point-in-time snapshot — read it directly, never subscribe.
  const session = props && props.session ? props.session : null
  // Publish it for ROOT-scoped panels (the settings card reads the config
  // read-back through this cache). In an effect, not during render: notifying
  // subscribers while another component is rendering is a React error.
  React.useEffect(() => {
    noteSession(session)
  }, [session])
  // v3.21: PRIME the keyed cache synchronously (no notification) so the
  // composer-placeholder chain `select`, which renders AFTER this dock in the
  // SAME pass, already sees this session's iterate context on its first frame.
  primeSession(session)
  const report = latestReport(session)

  // Mount-time suppression: opening a session that ALREADY has a report mounts
  // this component with that report, and an effect keyed on the report hash
  // fires immediately — popping a stale "Round X 完成" bubble for work that did
  // not just complete. Track the first key this instance sees and skip it; only
  // a subsequent round progression pulses.
  const pulseSeenRef = React.useRef<string | null>(null)
  React.useEffect(() => {
    if (!report) return
    const cur = getCurrentRound(report)
    const key = hashReport(report) + ':' + String(cur)
    if (pulseSeenRef.current === null) {
      pulseSeenRef.current = key
      return
    }
    if (pulseSeenRef.current === key) return
    pulseSeenRef.current = key
    const conv = report.convergence
    emitRoundPulse(cur, conv?.converged === true)
    setPulseKey((k) => k + 1)
  }, [report && hashReport(report) + ':' + getCurrentRound(report)])

  if (!report) {
    // Gap #5: split the old single empty state in two. A run that is already
    // in flight has no aggregated report yet (round 1 is still in
    // review → fix → validate), but showing "运行一次评审后…" + a start button
    // mid-run tells the user nothing is happening — and invites a second
    // concurrent start. The transcript alone carries round + phase.
    const runState = dashboardRunState(latestTranscript(session))
    if (runState.state === 'running') {
      return React.createElement(
        'div',
        { 'data-iterate-root': '', 'data-iterate': 'dashboard', 'data-run-state': 'running', className: 'iterate-dashboard iterate-dashboard-empty' },
        React.createElement('span', { className: 'iterate-round-badge', 'data-live': '' }, t('运行中')),
        React.createElement(
          'span',
          { className: 'iterate-empty-hint' },
          tf(`第 {a0} 轮进行中{a1}——首轮汇总报告落地后，这里会显示收敛进度与发现统计。`, { a0: String(runState.round), a1: runState.phase ? tf(` · 阶段「{a0}」`, { a0: runState.phase }) : '' }),
        ),
        // No start button while a run is active.
      )
    }
    if (runState.state === 'done') {
      return React.createElement(
        'div',
        { 'data-iterate-root': '', 'data-iterate': 'dashboard', 'data-run-state': 'done', className: 'iterate-dashboard iterate-dashboard-empty' },
        React.createElement('span', { className: 'iterate-round-badge' }, t('已结束')),
        React.createElement(
          'span',
          { className: 'iterate-empty-hint' },
          tf(`上次迭代在第 {a0} 轮后停止{a1}，但没有可展示的汇总报告。`, { a0: String(runState.round), a1: runState.stoppedReason ? parenthesize(stoppedReasonLabel(runState.stoppedReason, getLang())) : '' }),
        ),
        React.createElement(StartIterationButton, null),
      )
    }
    // Empty/onboarding state: first-time users otherwise see nothing and have
    // no idea the plugin exists or how to start. Provide a one-click copy of
    // the startup instruction (the browser cannot call harness tools
    // directly, and dsh exposes no command API to plugins).
    return React.createElement(
      'div',
      { 'data-iterate-root': '', 'data-iterate': 'dashboard', 'data-run-state': 'empty', className: 'iterate-dashboard iterate-dashboard-empty' },
      React.createElement('span', { className: 'iterate-round-badge' }, 'iterate'),
      React.createElement('span', { className: 'iterate-empty-hint' }, t('运行一次评审后，这里会显示收敛进度与发现统计。')),
      React.createElement(StartIterationButton, null),
    )
  }

  const round = getCurrentRound(report)
  const total = getTotalRounds(report)
  const progress = computeConvergenceProgress(report)
  const stats = severityStats(report)
  const dims = groupByDimension(report)
  const trend = computeTrendMetrics(report)

  // Interruption / resume awareness: a decision-log `resume` entry in the
  // session means this run continued from an interrupted checkpoint.
  const resumeCount = scanSessionForResume(session)
  const imageCount = countSessionImages(session)
  const resumeChip = resumeCount > 0
    ? React.createElement('span', {
        className: 'iterate-chip-resume',
        key: 'resume',
        title: t('本次迭代从上一次中断的断点继续执行'),
      }, tf(`已中断恢复 ×{a0}`, { a0: String(resumeCount) }))
    : null
  const imageChip = imageCount > 0
    ? React.createElement('span', {
        className: 'iterate-chip-images',
        key: 'images',
        title: t('会话中检测到用户附带的图片，评审将作为视觉证据参考'),
      }, tf(`附件图片 {a0}`, { a0: String(imageCount) }))
    : null

  // Live run-state awareness: surface the transcript's current workflow phase
  // (plan / review / fix / validate / report …) plus run liveness, so a
  // long-running round never looks stale on the persistent dashboard.
  const transcript = latestTranscript(session)
  const phase = transcript ? latestPhase(transcript.phases) : ''
  const liveChip = transcript && phase
    ? React.createElement('span', {
        className: 'iterate-chip-phase',
        key: 'phase',
        'data-live': transcript.active === true ? '' : undefined,
        title: transcript.active === true
          ? tf(`当前处于「{a0}」阶段（运行中）`, { a0: phase })
          : tf(`最近一次执行停留在「{a0}」阶段（已结束）`, { a0: phase }),
      }, `${phase} · ${runStatusText(transcript.active === true, transcript)}`)
    : null

  // v3.0: task_mode indicator (code/iterate)
  // task_mode is read from the session transcript if available
  const taskModeTranscript = latestTranscript(session)
  const taskMode = (taskModeTranscript as unknown as { taskMode?: string })?.taskMode
  const taskModeChip = taskMode
    ? React.createElement('span', {
        className: 'iterate-chip-taskmode',
        key: 'taskmode',
        'data-mode': taskMode,
        title: taskMode === 'code' ? t('代码模式：直接修改文件') : t('迭代模式：审查-修复循环'),
      }, taskMode === 'code' ? '● code' : '● iterate')
    : null

  const dimNames = Object.keys(dims)
  const dimBadges = dimNames.slice(0, 6).map((dim) =>
    React.createElement(
      'span',
      { key: dim, className: 'iterate-dim-badge' },
      `${dim} · ${(dims[dim]?.length ?? 0)}`,
    ),
  )
  // Don't silently drop dimensions: surface the overflow as a +N chip.
  const overflow = dimNames.length - 6
  if (overflow > 0) {
    dimBadges.push(
      React.createElement(
        'span',
        { key: '+more', className: 'iterate-dim-badge iterate-dim-more', title: dimNames.slice(6).join(', ') },
        tf(`+{a0} 更多`, { a0: overflow }),
      ),
    )
  }

  // Fix-count badge: show a running "fixes applied" metric when the report
  // carries a number (normal mode only — threaded through `fixedCount`).
  const mode = report.mode
  const summary = report.summary
  const isNormal = mode === 'normal'
  const fixCount = isNormal && summary && typeof summary.fixedCount === 'number' ? summary.fixedCount : null
  const fixBadge = fixCount !== null
    ? React.createElement('span', {
        className: 'iterate-metric',
        key: 'fixes',
        title: t('本轮已应用的原子修复数（正常模式）'),
      }, `${String(fixCount)} fixes`)
    : null

  // Convergence is the payoff of the review — make it visible on the
  // persistent dashboard, not only in the transient 3.6s capsule.
  const converged = report.convergence && report.convergence.converged === true
  const convChip = converged
    ? React.createElement('span', {
        className: 'iterate-chip-resume',
        key: 'converged',
        title: t('审查已收敛：最后一轮未发现新问题'),
      }, t('✓ 已收敛'))
    : null

  const sevMetric = (key: 'critical' | 'high' | 'medium' | 'low', label: string) =>
    React.createElement('span', { className: 'iterate-metric', key, title: label },
      React.createElement('span', { className: 'iterate-sev-dot', style: { background: SEVERITY_COLOR[key] } }),
      `${label} ${String(stats[key])}`,
    )

  return React.createElement(
    'div',
    { 'data-iterate-root': '', 'data-iterate': 'dashboard', className: 'iterate-dashboard' },
    React.createElement(
      'span',
      { className: 'iterate-round-badge', 'data-pulse': pulseKey > 0 ? '' : undefined, key: `round-${round}` },
      `Round ${round} / ${total}`,
    ),
    React.createElement('div', { className: 'iterate-progress' },
      React.createElement('div', {
        className: converged ? 'iterate-progress-fill iterate-progress-fill-done' : 'iterate-progress-fill',
        style: { width: `${progress}%` },
      }),
    ),
    convChip,
    sevMetric('critical', 'CRIT'),
    sevMetric('high', 'HIGH'),
    sevMetric('medium', 'MED'),
    sevMetric('low', 'LOW'),
    fixBadge,
    resumeChip,
    imageChip,
    liveChip,
    taskModeChip,
    React.createElement(TrendChart, { points: trend.points }),
    ...dimBadges,
  )
}

/** Stats card (empty-findings case of the turn-tail chain). */
function StatsCard(props: SlotProps) {
  const report = props.report as ReviewReport
  const [showHistory, setShowHistory] = React.useState(false)
  const stats = severityStats(report)
  const total = stats.critical + stats.high + stats.medium + stats.low
  const rows = [
    { label: 'Critical', value: stats.critical, color: SEVERITY_COLOR.critical },
    { label: 'High', value: stats.high, color: SEVERITY_COLOR.high },
    { label: 'Medium', value: stats.medium, color: SEVERITY_COLOR.medium },
    { label: 'Low', value: stats.low, color: SEVERITY_COLOR.low },
  ].map((r) =>
    React.createElement('div', { key: r.label, className: 'iterate-stat' },
      React.createElement('div', { className: 'iterate-stat-num', style: { color: r.color } }, String(r.value)),
      React.createElement('div', { className: 'iterate-stat-label' }, r.label),
    ),
  )

  const history = buildRoundHistory(report)
  const trend = computeTrendMetrics(report)
  const historyRows = history.map((h) =>
    React.createElement('tr', { key: h.round },
      React.createElement('td', { className: 'iterate-history-num' }, `Round ${h.round}`),
      React.createElement('td', {}, String(h.count)),
      React.createElement('td', { style: { color: SEVERITY_COLOR.critical } }, String(h.critical)),
      React.createElement('td', { style: { color: SEVERITY_COLOR.high } }, String(h.high)),
      React.createElement('td', { style: { color: SEVERITY_COLOR.medium } }, String(h.medium)),
      React.createElement('td', { style: { color: SEVERITY_COLOR.low } }, String(h.low)),
    ),
  )
  const trendLine = tf(`首轮 {a0} → 末轮 {a1} 项，降幅 {a2}%{a3}`, { a0: trend.firstRound, a1: trend.lastRound, a2: trend.reductionPercent, a3: trend.converged ? t('，已收敛') : '' })
  const completion = buildCompletionSummary(report, getLang())

  return React.createElement('div', { 'data-iterate-root': '', 'data-iterate': 'stats', className: 'iterate-stats' },
    React.createElement('div', { className: 'iterate-triage-head' },
      React.createElement('span', {}, t('Iterate · 收敛统计')),
      React.createElement('span', { className: 'iterate-triage-hint' },
        `Round ${getCurrentRound(report)}/${getTotalRounds(report)} · ${total} findings · ${report.convergence && report.convergence.converged ? t('已收敛') : t('未收敛')}`,
      ),
    ),
    React.createElement('div', { className: 'iterate-stats-grid' }, ...rows),
    React.createElement('div', { className: 'iterate-completion', 'data-ok': trend.converged ? '' : undefined, 'data-warn': trend.converged ? undefined : '' }, completion),
    React.createElement('div', { className: 'iterate-triage-foot', style: { marginTop: 8, borderRadius: 8 } },
      React.createElement('span', {}, trendLine),
      React.createElement('button', {
        className: 'iterate-btn',
        'data-primary': showHistory ? '' : undefined,
        onClick: () => setShowHistory((v) => !v),
      }, showHistory ? t('收起历史') : t('历史 / 趋势')),
    ),
    showHistory
      ? React.createElement('div', { className: 'iterate-history-body' },
          React.createElement('table', { className: 'iterate-history-table' },
            React.createElement('thead', {},
              React.createElement('tr', {},
                React.createElement('th', {}, t('轮次')),
                React.createElement('th', {}, t('发现')),
                React.createElement('th', { style: { color: SEVERITY_COLOR.critical } }, 'CRIT'),
                React.createElement('th', { style: { color: SEVERITY_COLOR.high } }, 'HIGH'),
                React.createElement('th', { style: { color: SEVERITY_COLOR.medium } }, 'MED'),
                React.createElement('th', { style: { color: SEVERITY_COLOR.low } }, 'LOW'),
              ),
            ),
            React.createElement('tbody', {}, ...historyRows),
          ),
          React.createElement('div', { className: 'iterate-history-trendline' },
            React.createElement(TrendChart, { points: trend.points }),
          ),
        )
      : null,
  )
}

/** Triage panel: per-finding y / n / a with filters, batch ops, keyboard shortcuts. */
function TriagePanel(props: SlotProps) {
  const report = props.report as ReviewReport
  const findings = report.findings || []
  const storageKey = TRIAGE_STORAGE_PREFIX + hashReport(report)
  const [verdicts, setVerdicts] = React.useState<Record<string, 'keep' | 'skip' | 'ignore'>>(() => {
    const initial = buildTriageState(report)
    const saved = storage ? storage.get(storageKey) : null
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as Record<string, string>
        if (parsed && typeof parsed === 'object') {
          for (const key of Object.keys(initial)) {
            if (parsed[key] === 'keep' || parsed[key] === 'skip' || parsed[key] === 'ignore') {
              initial[key] = parsed[key] as 'keep' | 'skip' | 'ignore'
            }
          }
        }
      } catch { /* corrupt storage, fall back to defaults */ }
    }
    return initial
  })
  const [payload, setPayload] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)
  const [filter, setFilter] = React.useState<{ severities: string[]; dimensions: string[]; search: string }>({ severities: [], dimensions: [], search: '' })
  const [selected, setSelected] = React.useState<number | null>(null)
  const [selectAll, setSelectAll] = React.useState(false)
  // v3.0: Command mode for native action buttons
  const [cmdCopied, setCmdCopied] = React.useState<string | null>(null)
  const [cmdFailed, setCmdFailed] = React.useState<string | null>(null)
  // Audit: pending copy-reset timers must not outlive the panel (a unmounted
  // setState is a React warning / leaked timer).
  const cmdTimers = React.useRef<number[]>([])
  React.useEffect(() => () => {
    for (const t of cmdTimers.current) clearTimeout(t)
    cmdTimers.current = []
  }, [])

  /** Copy + flip `cmdCopied` for 1.6s, or surface `cmdFailed` on clipboard
   *  denial so the button never looks like a dead control. */
  const copyWithFeedback = (text: string, key: string) => {
    copyText(text).then((ok) => {
      if (ok) {
        setCmdFailed(null)
        setCmdCopied(key)
        cmdTimers.current.push(window.setTimeout(() => setCmdCopied((cur) => (cur === key ? null : cur)), 1600))
      } else {
        setCmdCopied(null)
        setCmdFailed(key)
        // Fall back to the inline payload box so the text stays copyable by hand.
        setPayload(text)
      }
    })
  }

  /** Persist the verdicts to localStorage whenever they change. Kept OUT of
   *  the state updater (updaters must stay pure — React may double-invoke them
   *  under StrictMode, and a storage throw must not surface during render). */
  React.useEffect(() => {
    if (storage) storage.set(storageKey, JSON.stringify(verdicts))
  }, [storageKey, verdicts])

  const setVerdict = (index: number, verdict: 'keep' | 'skip' | 'ignore') => {
    setVerdicts((prev) => ({ ...prev, [String(index)]: verdict }))
  }

  // ── Filtering (visible findings + their original indices) ───────────────
  const { filtered, indices } = filterFindingsWithIndices(findings, filter)
  const indicesKey = indices.join(',')
  const options = buildFilterOptions(findings)
  const isFilterActive = filter.severities.length > 0 || filter.dimensions.length > 0 || filter.search !== ''

  const setSeverityFilter = (value: string) => setFilter((f) => ({ ...f, severities: value ? [value] : [] }))
  const setDimensionFilter = (value: string) => setFilter((f) => ({ ...f, dimensions: value ? [value] : [] }))
  const setSearchFilter = (value: string) => setFilter((f) => ({ ...f, search: value }))
  const clearFilter = () => setFilter({ severities: [], dimensions: [], search: '' })

  // ── Batch operations (apply to the currently VISIBLE findings, or to ALL
  //    findings when the select-all toggle is on) ──────────────────────────
  const allIndices = allVerdictKeys(verdicts)
  const batchTarget = selectAll ? allIndices : indices
  const applyBatch = (verdict: 'keep' | 'skip' | 'ignore') => {
    setVerdicts((prev) => batchSetVerdict(prev, batchTarget, verdict))
  }
  const doResetVerdicts = () => {
    setVerdicts((prev) => setAllVerdicts(prev, 'keep'))
    setSelectAll(false)
  }

  // ── Keyboard shortcuts (y / n / a on the selected finding, ↑/↓ to move) ──
  // Multi-instance scoping: every turn that has a report mounts its OWN triage
  // panel. Keying off `document.querySelector('[data-iterate="triage"]')` would
  // return only the FIRST one, so y/n/a/↑/↓ silently dead whenever focus sits
  // in a later panel. A per-component ref points at THIS instance's root.
  const rootRef = React.useRef<HTMLDivElement | null>(null)
  React.useEffect(() => {
    const doc = typeof document !== 'undefined' ? document : null
    if (!doc) return
    const onKeyDown = (ev: KeyboardEvent) => {
      // Never hijack modified shortcuts (Cmd/Ctrl/Alt combos like Cmd+A
      // select-all) or keystrokes typed into an editable surface (the composer
      // may be a contenteditable div, not a textarea).
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return
      const t = ev.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return
      if (t && typeof t.isContentEditable === 'boolean' && t.isContentEditable) return
      // Only act when focus is INSIDE THIS panel. Everything else keeps
      // standard behavior (↑/↓ page scroll, typing in the composer), so we do
      // not hijack document-level keys just because a report is mounted.
      const rootEl = rootRef.current
      if (!rootEl) return
      const activeEl = doc.activeElement as HTMLElement | null
      if (!activeEl) return
      if (activeEl !== rootEl && !(typeof rootEl.contains === 'function' && rootEl.contains(activeEl))) return
      const verdict = keyToVerdict(ev.key)
      if (verdict && selected !== null && indices.includes(selected)) {
        ev.preventDefault()
        setVerdict(selected, verdict)
        const pos = indices.indexOf(selected)
        const nextIdx = indices[pos + 1]
        if (nextIdx !== undefined) setSelected(nextIdx)
        return
      }
      if (ev.key === 'ArrowDown' && indices.length > 0) {
        ev.preventDefault()
        const pos = selected === null ? -1 : indices.indexOf(selected)
        setSelected(indices[Math.min(pos + 1, indices.length - 1)] ?? null)
        return
      }
      if (ev.key === 'ArrowUp' && indices.length > 0) {
        ev.preventDefault()
        const pos = selected === null ? 0 : indices.indexOf(selected)
        setSelected(indices[Math.max(pos - 1, 0)] ?? null)
      }
    }
    doc.addEventListener('keydown', onKeyDown)
    return () => doc.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, indicesKey])

  const ignored = collectIgnoredEntries(verdicts, findings)
  const ignoredCount = ignored.length
  const counts = countVerdicts(verdicts)

  // v3.0: Command handlers for native action buttons
  const doApproveArchitecturalFix = () => {
    // Gap #10: `force: true` exists on `iterate_fix`, but the tool still
    // requires file / content / finding / round — the old copy text implied a
    // lone force flag was enough. The builder names all four and marks the two
    // the model must fill in.
    const cmd = buildArchitecturalFixInstruction(findings as IterateFinding[])
    if (!cmd) return
    copyWithFeedback(cmd, 'approve-arch')
  }

  const doTriggerNewRound = () => {
    const cmd = t('请继续执行下一轮迭代审查')
    copyWithFeedback(cmd, 'new-round')
  }

  const doRollbackToCheckpoint = () => {
    // iterate_checkpoint has NO rollback operation (save/load/resume/clear
    // only); reverting applied fixes is done via iterate_rollback by fix id,
    // so the paste-able instruction must point there instead.
    const cmd = t('请回滚上一轮迭代的修复：调用 `iterate_history` 查看本轮 fix id，再用 `iterate_rollback` 逐个撤销这些修复')
    copyWithFeedback(cmd, 'rollback')
  }

  // v3.28: assignment now respects the triage verdicts. Only findings marked
  // `keep` (y, the default) are handed to the model; `skip` (n) and
  // known-intentional (`a`) findings are deliberately excluded so a user's
  // triage decisions actually drive the fix step instead of being ignored.
  const assignScopeIndices = selectAll ? allIndices : indices
  const fixableFindings = assignScopeIndices
    .filter((i) => (verdicts[String(i)] || 'keep') === 'keep')
    .map((i) => (findings as IterateFinding[])[i])
    .filter((f): f is IterateFinding => !!f)

  // v3.1+ §8: assign the currently scoped findings to the model for fixing.
  // Gap #10: `iterate_fix` takes ONE finding + required `content` (full new
  // file) + required `round` — never an array — so the payload now says so
  // explicitly instead of handing the model a raw array to translate.
  const doAssignFindings = () => {
    if (fixableFindings.length === 0) return
    const cmd = buildAssignFixesInstruction(fixableFindings)
    if (!cmd) return
    copyWithFeedback(cmd, 'assign')
  }

  // v3.28: export the complete triage decision set (keep + skip + ignore) as
  // Markdown. `skip` used to live only in localStorage, so sharing or archiving
  // why a finding was skipped was impossible.
  const doExportTriage = () => {
    const text = buildTriageExport(verdicts, findings, getLang())
    if (!text) return
    setPayload(text)
    copyWithFeedback(text, 'export')
  }

  const doCopyYaml = () => {
    const yaml = toKnownIntentionalYaml(ignored)
    if (!yaml) return
    copyText(yaml).then((ok) => {
      if (ok) {
        setCopied(true)
        cmdTimers.current.push(window.setTimeout(() => setCopied(false), 1600))
      } else {
        // Copy failed (permissions/unsupported) — reveal the payload as a
        // manual-copy fallback instead of claiming success.
        setPayload(yaml)
        setCmdFailed('yaml')
      }
    })
  }

  // Gap #7: the SAFE path is `iterate_triage apply` (validation, dedupe,
  // backup, automatic rollback) — so it is now the primary action, and it
  // tells the user what happens after they paste.
  const doBuildInstruction = () => {
    const text = buildApplyInstruction(ignored)
    if (!text) return
    setPayload(text)
    copyWithFeedback(text, 'apply')
  }

  // Gap #7: closing the write-back loop — copying is not writing, so offer a
  // readback instruction (`iterate_triage list`) to verify what landed.
  const doReadback = () => {
    const text = buildTriageReadbackInstruction()
    setPayload(text)
    copyWithFeedback(text, 'readback')
  }

  // v3.22: the un-triage intervention — a mis-triaged verdict (or one made
  // moot by a fix) can now be undone with the SAME keys it was applied with.
  const doRemoveInstruction = () => {
    const text = buildRemoveInstruction(ignored)
    if (!text) return
    setPayload(text)
    copyWithFeedback(text, 'remove')
  }

  // v3.22: reset the whole known_intentional list (config backup + rollback).
  const doClearInstruction = () => {
    const text = buildClearInstruction()
    setPayload(text)
    copyWithFeedback(text, 'clear')
  }

  // Audit: `filtered` and `indices` are produced together, but an
  // out-of-range slot would otherwise render a row keyed `undefined` whose
  // verdict writes to `verdicts["undefined"]`. Pair them up-front so the
  // mapping index can never drift from the original findings index.
  const rowPairs: Array<{ index: number; finding: IterateFinding }> = []
  for (let i = 0; i < filtered.length; i++) {
    const idx = indices[i]
    const f = filtered[i]
    if (typeof idx === 'number' && f) rowPairs.push({ index: idx, finding: f as IterateFinding })
  }
  const rows = rowPairs.map(({ index, finding }) => {
    const severity = finding.severity || 'low'
    const verdict = verdicts[String(index)] || 'keep'
    const isSelected = selected === index
    const btn = (label: string, value: 'keep' | 'skip' | 'ignore', title: string) =>
      React.createElement(
        'button',
        {
          key: value,
          className: 'iterate-vbtn',
          'data-active': verdict === value ? value : undefined,
          'aria-pressed': verdict === value,
          title,
          onClick: () => setVerdict(index, value),
        },
        label,
      )

    return React.createElement('div', {
      key: String(index),
      className: 'iterate-finding',
      'data-selected': isSelected ? '' : undefined,
      role: 'option',
      'aria-selected': isSelected,
      tabIndex: 0,
      onClick: () => setSelected(index),
      onFocus: () => setSelected(index),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(index) }
      },
    },
      React.createElement('div', { className: 'iterate-finding-meta' },
        React.createElement('span', { className: 'iterate-sev-dot', style: { background: severityColor(severity) } }),
        React.createElement('span', {}, severityLabel(severity)),
        React.createElement('span', { className: 'iterate-finding-file' }, String(finding.file || '?')),
        finding.line ? React.createElement('span', {}, `:${finding.line}`) : null,
        React.createElement('span', {}, String(finding.dimension || '')),
      ),
      React.createElement('div', { className: 'iterate-finding-summary' }, String(finding.summary || '')),
      React.createElement('div', { className: 'iterate-finding-actions' },
        btn(t('y 修复'), 'keep', t('保留该 finding，进入修复')),
        btn(t('n 跳过'), 'skip', t('跳过该 finding')),
        btn(t('a 已知有意'), 'ignore', t('标记为已知有意并写入 known_intentional')),
      ),
    )
  })

  return React.createElement('div', { ref: rootRef, 'data-iterate-root': '', 'data-iterate': 'triage', className: 'iterate-triage' },
    React.createElement('div', { className: 'iterate-triage-head' },
      React.createElement('span', { role: 'heading', 'aria-level': 3 }, tf(`Iterate · Findings 分诊 ({a0}/{a1})`, { a0: filtered.length, a1: findings.length })),
      React.createElement('span', { className: 'iterate-triage-hint' }, t('y=修复 · n=跳过 · a=已知有意 · ↑/↓ 选择')),
    ),
    React.createElement('div', { className: 'iterate-filter' },
      React.createElement('select', { className: 'iterate-filter-select', value: filter.severities[0] || '', onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setSeverityFilter(e.target.value), 'aria-label': t('按严重度筛选') },
        React.createElement('option', { value: '' }, t('全部严重度')),
        ...options.severities.map((s) =>
          React.createElement('option', { key: s.value, value: s.value }, `${severityLabel(s.value)} (${s.count})`),
        ),
      ),
      React.createElement('select', { className: 'iterate-filter-select', value: filter.dimensions[0] || '', onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setDimensionFilter(e.target.value), 'aria-label': t('按维度筛选') },
        React.createElement('option', { value: '' }, t('全部维度')),
        ...options.dimensions.map((d) =>
          React.createElement('option', { key: d.value, value: d.value }, `${d.value} (${d.count})`),
        ),
      ),
      React.createElement('input', {
        className: 'iterate-filter-search',
        type: 'search',
        placeholder: t('搜索文件 / 摘要…'),
        'aria-label': t('搜索文件或摘要'),
        value: filter.search,
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => setSearchFilter(e.target.value),
      }),
      React.createElement('span', { className: 'iterate-filter-count' },
        isFilterActive
          ? React.createElement('button', { className: 'iterate-batch-btn', onClick: clearFilter }, tf(`清除筛选（显示 {a0}）`, { a0: filtered.length }))
          : tf(`共 {a0} 项`, { a0: findings.length }),
      ),
    ),
    React.createElement('div', { className: 'iterate-batch' },
      React.createElement('span', { className: 'iterate-batch-label' }, t('批量作用于：')),
      React.createElement('button', {
        className: selectAll ? 'iterate-batch-btn iterate-batch-scope' : 'iterate-batch-btn iterate-batch-scope iterate-batch-scope-on',
        onClick: () => setSelectAll(false),
        title: t('批量按钮仅作用于当前筛选可见的 findings'),
      }, tf(`可见 {a0}`, { a0: indices.length })),
      React.createElement('button', {
        className: selectAll ? 'iterate-batch-btn iterate-batch-scope iterate-batch-scope-on' : 'iterate-batch-btn iterate-batch-scope',
        onClick: () => setSelectAll(true),
        title: t('批量按钮作用于全部 findings'),
      }, tf(`全部 {a0}`, { a0: allIndices.length })),
      React.createElement('button', { className: 'iterate-batch-btn', onClick: () => applyBatch('keep'), 'aria-label': t('批量设为 y：修复'), title: t('把当前范围内全部 finding 设为 y（修复）') }, 'y'),
      React.createElement('button', { className: 'iterate-batch-btn', onClick: () => applyBatch('skip'), 'aria-label': t('批量设为 n：跳过'), title: t('把当前范围内全部 finding 设为 n（跳过）') }, 'n'),
      React.createElement('button', { className: 'iterate-batch-btn', onClick: () => applyBatch('ignore'), 'aria-label': t('批量设为 a：已知有意'), title: t('把当前范围内全部 finding 设为 a（已知有意）') }, 'a'),
      React.createElement('button', { className: 'iterate-batch-btn', onClick: doResetVerdicts, title: t('把所有判定恢复为默认 y（修复）') }, t('重置')),
    ),
    React.createElement('div', {
      className: 'iterate-triage-list',
      role: 'listbox',
      'aria-label': t('分诊 findings 列表'),
    }, ...rows),
    React.createElement('div', { className: 'iterate-triage-foot' },
      React.createElement('span', {}, tf(`y {a0} · n {a1} · a {a2} · 待写回 known_intentional：{a3} 条`, { a0: counts.keep, a1: counts.skip, a2: counts.ignore, a3: ignoredCount })),
      React.createElement('span', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
        // Gap #7: the apply instruction (safe path) is PRIMARY; the raw YAML
        // is demoted to an explicit "just the snippet" escape hatch.
        React.createElement('button', {
          className: 'iterate-btn', 'data-primary': '',
          'data-copied': cmdCopied === 'apply' ? '' : undefined,
          'data-failed': cmdFailed === 'apply' ? '' : undefined,
          onClick: doBuildInstruction, disabled: ignoredCount === 0,
          title: ignoredCount === 0
            ? t('当前没有标记为「已知有意」的 finding')
            : t('复制应用指令：粘贴后模型会调用 iterate_triage apply（校验、去重、写入前备份、失败自动回滚）'),
        }, cmdCopied === 'apply' ? t('已复制') : cmdFailed === 'apply' ? t('复制失败') : tf(`生成应用指令{a0}`, { a0: ignoredCount > 0 ? `（${ignoredCount}）` : '' })),
        React.createElement('button', {
          className: 'iterate-btn',
          'data-copied': copied ? '' : undefined,
          'data-failed': cmdFailed === 'yaml' ? '' : undefined,
          onClick: doCopyYaml, disabled: ignoredCount === 0,
          title: ignoredCount === 0
            ? t('当前没有标记为「已知有意」的 finding')
            : t('只复制 known_intentional YAML 片段（需自行粘到 iterate.config.yaml 的 personalization.known_intentional 下）'),
        }, copied ? t('已复制') : cmdFailed === 'yaml' ? t('复制失败') : t('仅复制 YAML 片段')),
        React.createElement('button', {
          className: 'iterate-btn',
          'data-copied': cmdCopied === 'readback' ? '' : undefined,
          'data-failed': cmdFailed === 'readback' ? '' : undefined,
          onClick: doReadback,
          title: t('复制 iterate_triage list 指令，核对已经写入的 known_intentional 条目（写回闭环确认）'),
        }, cmdCopied === 'readback' ? t('已复制') : cmdFailed === 'readback' ? t('复制失败') : t('回读已写入条目')),
        React.createElement('button', {
          className: 'iterate-btn',
          'data-copied': cmdCopied === 'remove' ? '' : undefined,
          'data-failed': cmdFailed === 'remove' ? '' : undefined,
          onClick: doRemoveInstruction, disabled: ignoredCount === 0,
          title: ignoredCount === 0
            ? t('当前没有标记为「已知有意」的 finding 可撤销')
            : t('复制撤销指令：粘贴后模型会调用 iterate_triage remove，按 file/dimension/line 撤销这些 known_intentional 条目（写入前备份、失败自动回滚）'),
        }, cmdCopied === 'remove' ? t('已复制') : cmdFailed === 'remove' ? t('复制失败') : t('撤销已标记条目')),
        React.createElement('button', {
          className: 'iterate-btn',
          'data-copied': cmdCopied === 'clear' ? '' : undefined,
          'data-failed': cmdFailed === 'clear' ? '' : undefined,
          onClick: doClearInstruction,
          title: t('复制清空指令：粘贴后模型会调用 iterate_triage clear，清空全部 known_intentional 条目（仅该列表，配置其余字段不动）'),
        }, cmdCopied === 'clear' ? t('已复制') : cmdFailed === 'clear' ? t('复制失败') : t('清空全部条目')),
        React.createElement('button', {
          className: 'iterate-btn',
          'data-copied': cmdCopied === 'export' ? '' : undefined,
          'data-failed': cmdFailed === 'export' ? '' : undefined,
          onClick: doExportTriage, disabled: findings.length === 0,
          title: findings.length === 0
            ? t('当前没有可导出的 finding')
            : t('复制分诊报告 Markdown：包含全部 keep / skip / ignore 判定与摘要'),
        }, cmdCopied === 'export' ? t('已复制') : cmdFailed === 'export' ? t('复制失败') : t('导出分诊结果')),
      ),
      cmdCopied === 'apply'
        ? React.createElement('span', { className: 'iterate-triage-hint', role: 'status' }, t('已复制应用指令——粘贴回会话，模型将调用 iterate_triage apply 并回报写入条数。'))
        : cmdCopied === 'readback'
          ? React.createElement('span', { className: 'iterate-triage-hint', role: 'status' }, t('已复制回读指令——粘贴回会话可列出当前已写入的 known_intentional。'))
          : cmdCopied === 'remove'
            ? React.createElement('span', { className: 'iterate-triage-hint', role: 'status' }, t('已复制撤销指令——粘贴回会话，模型将调用 iterate_triage remove 并按 file/dimension/line 撤销这些条目。'))
            : cmdCopied === 'clear'
              ? React.createElement('span', { className: 'iterate-triage-hint', role: 'status' }, t('已复制清空指令——粘贴回会话，模型将调用 iterate_triage clear 清空全部 known_intentional 条目。'))
              : cmdCopied === 'export'
                ? React.createElement('span', { className: 'iterate-triage-hint', role: 'status' }, t('已复制分诊报告——包含全部 keep / skip / ignore 判定与摘要。'))
                : null,
    ),
    // v3.0: Command buttons for native actions (§8)
    React.createElement('div', { className: 'iterate-triage-foot', style: { borderTop: '1px solid var(--dsw-alias-border-l1)' } },
      React.createElement('span', { style: { fontSize: 11, fontWeight: 600, color: 'var(--dsw-alias-label-secondary)' } }, t('指挥操作')),
      React.createElement('span', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
        React.createElement('button', {
          className: 'iterate-cmd', 'data-primary': '',
          'data-copied': cmdCopied === 'approve-arch' ? '' : undefined,
          'data-failed': cmdFailed === 'approve-arch' ? '' : undefined,
          onClick: doApproveArchitecturalFix,
          title: t('批准架构修复（复制指令文本：iterate_fix force:true，含全部必填参数）'),
        }, cmdCopied === 'approve-arch' ? t('已复制') : cmdFailed === 'approve-arch' ? t('复制失败') : t('批准架构修复')),
        React.createElement('button', {
          className: 'iterate-cmd',
          'data-copied': cmdCopied === 'new-round' ? '' : undefined,
          'data-failed': cmdFailed === 'new-round' ? '' : undefined,
          onClick: doTriggerNewRound,
          title: t('触发新一轮迭代审查'),
        }, cmdCopied === 'new-round' ? t('已复制') : cmdFailed === 'new-round' ? t('复制失败') : t('触发新一轮')),
        React.createElement('button', {
          className: 'iterate-cmd', 'data-primary': '',
          'data-copied': cmdCopied === 'assign' ? '' : undefined,
          'data-failed': cmdFailed === 'assign' ? '' : undefined,
          onClick: doAssignFindings,
          disabled: fixableFindings.length === 0,
          title: fixableFindings.length === 0
            ? t('当前范围内没有判定为 y（修复）的 finding——n 跳过 / a 已知有意不会被指派')
            : selectAll
              ? tf(`指派全部 {a0} 个判定为 y（修复）的 findings（跳过 n 与已知有意 a 不指派，逐个 iterate_fix）`, { a0: fixableFindings.length })
              : tf(`指派当前可见 {a0} 个判定为 y（修复）的 findings（跳过 n 与已知有意 a 不指派，逐个 iterate_fix）`, { a0: fixableFindings.length }),
        }, cmdCopied === 'assign' ? t('已复制') : cmdFailed === 'assign' ? t('复制失败') : t('指派修复')),
        React.createElement('button', {
          className: 'iterate-cmd', 'data-danger': '',
          'data-copied': cmdCopied === 'rollback' ? '' : undefined,
          'data-failed': cmdFailed === 'rollback' ? '' : undefined,
          onClick: doRollbackToCheckpoint,
          title: t('回滚到上一个检查点'),
        }, cmdCopied === 'rollback' ? t('已复制') : cmdFailed === 'rollback' ? t('复制失败') : t('回滚检查点')),
      ),
    ),
    payload
      ? React.createElement('div', { className: 'iterate-payload' }, payload)
      : null,
  )
}

/** Meta-review verdict banner: surfaces the closing dry-run audit result. */
function VerdictBanner(props: SlotProps) {
  const verdict = props.verdict as { verdict?: string; totalFindings?: number; totalRounds?: number; checksRun?: number; reportIssues?: number; converged?: boolean } | null
  if (!verdict) return null
  const ok = verdict.verdict === 'approved'
  const item = (num: number | undefined, unit: string) =>
    React.createElement('span', { className: 'iterate-verdict-item' },
      React.createElement('b', {}, String(num)), ` ${unit}`)
  const phrase = (text: string) =>
    React.createElement('span', { className: 'iterate-verdict-item' }, text)
  return React.createElement(
    'div',
    { 'data-iterate-root': '', 'data-iterate': 'verdict', className: 'iterate-verdict' },
    React.createElement('span', { className: 'iterate-verdict-tag', 'data-ok': ok ? '' : undefined, 'data-warn': ok ? undefined : '' },
      ok ? t('报告已批准') : t('报告需修订')),
    React.createElement('span', { className: 'iterate-verdict-detail' },
      item(verdict.totalFindings, t('项发现')),
      item(verdict.totalRounds, t('轮')),
      item(verdict.checksRun, t('项审查')),
      ok
        ? phrase(t('报告通过全部一致性检查'))
        : item(verdict.reportIssues, t('处报告缺陷')),
      phrase(verdict.converged ? t('已收敛') : t('未收敛')),
    ),
  )
}

/** Turn-tail chain entry: triage when findings exist, stats card otherwise. */
function TurnTailEntry(props: SlotProps) {
  const candidates: unknown[] = []
  if (props && props.turn) candidates.push(props.turn)
  if (props && props.matched) candidates.push(props.matched)
  if (props && props.data) candidates.push(props.data)
  candidates.push(props)

  // Meta-review verdict (dry-run closing result), found before the report.
  let verdict: { verdict?: string; totalFindings?: number; totalRounds?: number; checksRun?: number; reportIssues?: number; converged?: boolean } | null = null
  for (const c of candidates) {
    const run = scanSessionForRunSummary(c)
    if (run) { verdict = extractVerdict(run); break }
  }

  let report: ReviewReport | null = null
  for (const c of candidates) {
    const raw = findReportInObject(c, undefined, 24) || scanSessionForReport(c)
    if (raw) { report = normalizeReport(raw) as ReviewReport; break }
  }

  const blocks: React.ReactElement[] = []
  if (verdict) blocks.push(React.createElement(VerdictBanner, { key: 'verdict', verdict }))
  if (report) {
    // Render through React.createElement so each panel is a real component with
    // its own hook identity (calling them as functions would violate the Rules
    // of Hooks and crash when the findings/empty branch flips between renders).
    const panel = !report.findings || report.findings.length === 0
      ? React.createElement(StatsCard, { report })
      : React.createElement(TriagePanel, { report })
    blocks.push(React.createElement('div', { key: 'report' }, panel))
  }
  if (blocks.length === 0) return null
  return React.createElement('div', { 'data-iterate-root': '', className: 'iterate-turn-tail-root' }, ...blocks)
}

/** Progress capsule: briefly surfaces round-completion (incl. convergence). */
function ProgressCapsule() {
  const [info, setInfo] = React.useState<{ text: string; ok: boolean } | null>(null)
  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const listener = (payload: { round: number; converged: boolean }) => {
      const converged = payload && payload.converged === true
      const round = payload && typeof payload.round === 'number' ? payload.round : '?'
      setInfo({ text: converged ? tf(`Round {a0} 完成 · 已收敛`, { a0: round }) : tf(`Round {a0} 完成`, { a0: round }), ok: converged })
      if (timer) clearTimeout(timer)
      // Converged notifications stay a bit longer.
      timer = setTimeout(() => setInfo(null), converged ? 3600 : 2400)
    }
    roundPulseListeners.push(listener)
    return () => {
      const i = roundPulseListeners.indexOf(listener)
      if (i >= 0) roundPulseListeners.splice(i, 1)
      if (timer) clearTimeout(timer)
    }
  }, [])
  if (!info) return null
  return React.createElement('div', {
    'data-iterate-root': '',
    className: 'iterate-capsule',
    'data-ok': info.ok ? '' : undefined,
    role: 'status',
    'aria-live': 'polite',
  }, info.text)
}

/** Settings page section (root scope; reads localStorage + latest known data). */
function SettingsPanel(props: SlotProps) {
  // Re-render on a language switch (the slot wrapper covers the tree; this
  // keeps the panel honest even if it is ever rendered directly).
  const lang = useLang()
  // Root-scoped slot: the host renders settings OUTSIDE the session scope, so
  // take the session the session-scoped slots published (a host that does pass
  // `props.session` wins). This is what makes the config read-back visible.
  // The hook is called UNCONDITIONALLY — a conditional hook would break the
  // panel as soon as a host started passing `props.session`.
  const cachedSession = useSessionSnapshot()
  const session = props && props.session ? props.session : cachedSession
  const [enabled, setEnabled] = React.useState(themeEnabled)
  const [guideCopied, setGuideCopied] = React.useState(false)
  const [statusCopied, setStatusCopied] = React.useState(false)
  const [showGuide, setShowGuide] = React.useState(false)
  const [showStatus, setShowStatus] = React.useState(false)
  const [confirming, setConfirming] = React.useState(false)
  const [clearedInfo, setClearedInfo] = React.useState<number | null>(null)
  // Gap #8: "pick a field → generate an iterate_config write instruction".
  // Defaults to validation.commands, the field the old guide omitted entirely
  // (and the root cause of the zero-verification P0).
  const [cfgField, setCfgField] = React.useState<string>(
    () => (CONFIG_EDIT_FIELDS.some((f) => f.key === 'validation.commands') ? 'validation.commands' : (CONFIG_EDIT_FIELDS[0]?.key ?? 'goal')),
  )
  const [cfgCopied, setCfgCopied] = React.useState(false)
  const [cfgFailed, setCfgFailed] = React.useState(false)
  const [cfgText, setCfgText] = React.useState<string | null>(null)
  // Gap #1 (3.7.0): the read half of the write -> read-back loop.
  const [cfgReadCopied, setCfgReadCopied] = React.useState(false)
  const [cfgReadText, setCfgReadText] = React.useState<string | null>(null)
  const [pullCopied, setPullCopied] = React.useState(false)
  const [copyError, setCopyError] = React.useState<'guide' | 'status' | 'pull' | 'cfgRead' | null>(null)
  const guide = buildConfigEditGuide()
  const statusGuide = buildRuntimeStatusGuide()

  // What the config actually says right now: latest `iterate_config` result
  // echoed into the session, then the value of the field being edited.
  const cfgMeta = configFieldByKey(cfgField)
  const cfgRead = scanSessionForConfigRead(session)
  const cfgCurrent = cfgRead ? configValueByPath(cfgRead, cfgField) : null
  const cfgFieldLabel = cfgMeta ? cfgMeta.label[getLang()] : cfgField

  // Audit: don't leak flash timers across settings unmounts.
  const cfgTimers = React.useRef<number[]>([])
  React.useEffect(() => () => {
    for (const t of cfgTimers.current) clearTimeout(t)
    cfgTimers.current = []
  }, [])

  const toggleTheme = () => {
    const next = !enabled
    setEnabled(next)
    setThemeEnabled(next)
  }

  /** Flash a per-slot "已复制" state for the given duration. */
  const flashCopied = (slot: 'guide' | 'status' | 'pull' | 'cfgRead') => {
    const setter =
      slot === 'guide' ? setGuideCopied : slot === 'status' ? setStatusCopied : slot === 'pull' ? setPullCopied : setCfgReadCopied
    setter(true)
    cfgTimers.current.push(window.setTimeout(() => setter(false), 1600))
  }

  /** Copy a guide/status block; flash success only when it actually copied,
   *  and surface a visible error when the clipboard write is refused (the old
   *  behaviour was a silent no-op, which reads as a broken button). */
  const doCopy = (text: string, slot: 'guide' | 'status' | 'pull' | 'cfgRead') => {
    copyText(text).then((ok) => {
      setCopyError(ok ? null : slot)
      if (ok) flashCopied(slot)
    })
  }

  /** Gap #8: build + copy the write instruction for the selected field. */
  const doBuildConfigInstruction = () => {
    const text = buildConfigFieldInstruction(cfgField)
    setCfgText(text)
    copyText(text).then((ok) => {
      setCfgFailed(!ok)
      setCfgCopied(ok)
      cfgTimers.current.push(window.setTimeout(() => setCfgCopied(false), 1600))
      // On failure the raw text stays on screen for a manual copy.
      if (!ok) return
    })
  }

  /** Copy the read-back instruction; a refused clipboard reveals it below. */
  const doCopyConfigRead = () => {
    const text = buildConfigReadInstruction()
    copyText(text).then((ok) => {
      setCopyError(ok ? null : 'cfgRead')
      if (ok) {
        flashCopied('cfgRead')
        return
      }
      setCfgReadText(text)
    })
  }

  /** Two-step destroy guard: first click arms, second click clears. */
  const requestClear = () => {
    if (confirming) {
      const count = removeStorageByPrefix(TRIAGE_STORAGE_PREFIX)
      setClearedInfo(count)
      setConfirming(false)
      cfgTimers.current.push(window.setTimeout(() => setClearedInfo(null), 3000))
      return
    }
    setConfirming(true)
    cfgTimers.current.push(window.setTimeout(() => setConfirming(false), 3000))
  }

  const clearButton = clearedInfo !== null
    ? React.createElement('button', { className: 'iterate-btn', 'data-copied': '', disabled: true }, tf(`已清除 {a0} 条`, { a0: clearedInfo }))
    : React.createElement('button', {
        className: 'iterate-btn',
        'data-danger': confirming ? undefined : '',
        'data-confirm': confirming ? '' : undefined,
        onClick: requestClear,
        title: confirming ? t('再次点击以确认清除全部判定') : t('清除所有分诊判定记录（需要二次确认）'),
      }, confirming ? t('确认清除？') : t('清除分诊'))

  const themeCard = React.createElement('div', { key: 'theme', className: 'iterate-scard' },
    React.createElement('div', { className: 'iterate-scard-head' },
      React.createElement('div', {},
        React.createElement('div', { className: 'iterate-settings-title' }, t('迭代主题')),
        React.createElement('div', { className: 'iterate-settings-desc' }, t('启用暖琥珀配色的 iterate 专属皮肤，覆盖 dsh 默认主题令牌。')),
      ),
      React.createElement('div', { className: 'iterate-scard-actions' },
        React.createElement('span', { className: 'iterate-chip', 'data-ok': enabled ? '' : undefined }, enabled ? t('已启用') : t('已关闭')),
        React.createElement('button', {
          role: 'switch',
          'aria-checked': enabled,
          'aria-label': t('开关 iterate 主题'),
          className: 'iterate-switch',
          'data-on': enabled ? '' : undefined,
          onClick: toggleTheme,
        }, React.createElement('span', { className: 'iterate-switch-knob' })),
      ),
    ),
  )

  const langCard = React.createElement('div', { key: 'lang', className: 'iterate-scard' },
    React.createElement('div', { className: 'iterate-scard-head' },
      React.createElement('div', {},
        React.createElement('div', { className: 'iterate-settings-title' }, t('界面语言')),
        React.createElement('div', { className: 'iterate-settings-desc' },
          t('面板文案的显示语言；复制给模型的指令保持中文，与 SKILL.md 的工作流契约一致。'),
        ),
      ),
      React.createElement('div', { className: 'iterate-scard-actions' },
        React.createElement('span', { className: 'iterate-chip', 'data-ok': '' }, LANG_NAMES[lang]),
        React.createElement('button', {
          role: 'switch',
          'aria-checked': lang === 'en',
          'aria-label': t('切换界面语言'),
          className: 'iterate-switch',
          'data-on': lang === 'en' ? '' : undefined,
          onClick: () => setLang(lang === 'en' ? 'zh' : 'en'),
        }, React.createElement('span', { className: 'iterate-switch-knob' })),
      ),
    ),
  )

  const dataCard = React.createElement('div', { key: 'data', className: 'iterate-scard' },
    React.createElement('div', { className: 'iterate-scard-head' },
      React.createElement('div', {},
        React.createElement('div', { className: 'iterate-settings-title' }, t('分诊持久化')),
        React.createElement('div', { className: 'iterate-settings-desc' }, t('y / n / a 判定保存在本地浏览器（localStorage），刷新会话后仍保留。')),
      ),
      React.createElement('div', { className: 'iterate-scard-actions' },
        React.createElement('span', { className: 'iterate-chip' }, t('本地保存')),
        clearButton,
      ),
    ),
  )

  const guideCard = React.createElement('div', { key: 'guide', className: 'iterate-scard' },
    React.createElement('div', { className: 'iterate-scard-head' },
      React.createElement('div', {},
        React.createElement('div', { className: 'iterate-settings-title' }, t('配置管理')),
        React.createElement('div', { className: 'iterate-settings-desc' }, t('目标 / 维度 / 最大轮数 / validation.commands 写在项目的 iterate.config.yaml，复制指引可让模型按需调整。')),
      ),
      React.createElement('div', { className: 'iterate-scard-actions' },
        React.createElement('button', { className: 'iterate-btn', 'data-primary': '', 'data-copied': guideCopied ? '' : undefined, onClick: () => doCopy(guide, 'guide') }, guideCopied ? t('已复制') : t('复制指引')),
        React.createElement('button', { className: 'iterate-btn', 'data-ghost': '', onClick: () => setShowGuide((v) => !v) }, showGuide ? t('收起') : t('展开')),
      ),
    ),
    // Gap #8: wire up the previously-dead `buildConfigFieldInstruction` — pick
    // a field, generate the `iterate_config` write payload for it, paste it to
    // the model. `validation.commands` is the default selection.
    React.createElement('div', { className: 'iterate-guide-bar', style: { marginTop: 8, flexWrap: 'wrap' } },
      React.createElement('select', {
        className: 'iterate-filter-select',
        value: cfgField,
        'aria-label': t('选择要修改的配置字段'),
        onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setCfgField(e.target.value),
      },
        ...CONFIG_EDIT_FIELDS.map((f) =>
          React.createElement('option', { key: f.key, value: f.key }, getLang() === 'en' ? `${f.label.en} (${f.key})` : `${f.label.zh}（${f.key}）`),
        ),
      ),
      React.createElement('span', { className: 'iterate-settings-desc' },
        cfgMeta?.hint[getLang()] ?? '',
      ),
      React.createElement('button', {
        className: 'iterate-btn', 'data-primary': '',
        'data-copied': cfgCopied ? '' : undefined,
        'data-failed': cfgFailed ? '' : undefined,
        onClick: doBuildConfigInstruction,
        title: t('生成并复制该字段的 iterate_config 写入指令（写入前自动备份、失败自动回滚）'),
      }, cfgCopied ? t('已复制') : cfgFailed ? t('复制失败') : t('生成写入指令')),
      cfgFailed
        ? React.createElement('span', { className: 'iterate-settings-desc' }, t('剪贴板被拒绝——指令已展示在下方，请手动复制。'))
        : null,
    ),
    // Gap #1 (3.7.0): close the write -> read-back loop. Three honest states:
    // nothing echoed yet, the value the model read back, or a read-back that
    // never contained this field (defaults are in play — say so, don't blank).
    React.createElement('div', { className: 'iterate-guide-bar', style: { marginTop: 8, flexWrap: 'wrap' } },
      React.createElement('span', { className: 'iterate-settings-desc' },
        !cfgRead
          ? t('尚未回读当前配置——点「回读当前配置」复制指令发给模型，回显后即可在此看到当前值。')
          : cfgCurrent && cfgCurrent.resolved
            ? tf('当前值 {a0}：{a1}', { a0: cfgFieldLabel, a1: formatConfigValue(cfgCurrent.value) })
            : tf('回读结果中没有 {a0}（该字段可能尚未写入配置文件）。', { a0: cfgFieldLabel }),
      ),
      React.createElement('button', {
        className: 'iterate-btn',
        'data-primary': '',
        'data-copied': cfgReadCopied ? '' : undefined,
        onClick: doCopyConfigRead,
        title: t('复制回读指令：让模型调用 iterate_config(operation:"read") 并回显结果'),
      }, cfgReadCopied ? t('已复制') : t('回读当前配置')),
    ),
    cfgReadText
      ? React.createElement('div', { className: 'iterate-guide' },
          React.createElement('div', { className: 'iterate-guide-bar' },
            React.createElement('span', {}, t('回读指令（粘贴给模型）')),
            React.createElement('button', { className: 'iterate-btn', 'data-ghost': '', onClick: () => doCopy(cfgReadText, 'cfgRead') }, t('复制')),
          ),
          React.createElement('div', { className: 'iterate-guide-body' }, cfgReadText),
        )
      : null,
    cfgText
      ? React.createElement('div', { className: 'iterate-guide' },
          React.createElement('div', { className: 'iterate-guide-bar' },
            React.createElement('span', {}, t('写入指令（粘贴给模型）')),
            React.createElement('button', { className: 'iterate-btn', 'data-ghost': '', onClick: () => doCopy(cfgText, 'guide') }, t('复制')),
          ),
          React.createElement('div', { className: 'iterate-guide-body' }, cfgText),
        )
      : null,
    showGuide
      ? React.createElement('div', { className: 'iterate-guide' },
          React.createElement('div', { className: 'iterate-guide-bar' },
            React.createElement('span', {}, t('iterate.config.yaml 可编辑字段')),
            React.createElement('span', { className: 'iterate-chip' }, t('中文（粘贴给模型的契约文案）')),
            React.createElement('button', { className: 'iterate-btn', 'data-ghost': '', onClick: () => doCopy(guide, 'guide') }, t('复制')),
          ),
          React.createElement('div', { className: 'iterate-guide-body' }, guide),
        )
      : null,
  )

  const statusCard = React.createElement('div', { key: 'status', className: 'iterate-scard' },
    React.createElement('div', { className: 'iterate-scard-head' },
      React.createElement('div', {},
        React.createElement('div', { className: 'iterate-settings-title' }, t('状态概览')),
        React.createElement('div', { className: 'iterate-settings-desc' }, t('查看运行时产物布局与清理指引。iterate_status / iterate_history / iterate_prune 工具用于查看和管理。')),
      ),
      React.createElement('div', { className: 'iterate-scard-actions' },
        React.createElement('button', { className: 'iterate-btn', 'data-primary': '', 'data-copied': statusCopied ? '' : undefined, onClick: () => doCopy(statusGuide, 'status') }, statusCopied ? t('已复制') : t('复制指引')),
        // Gap #4: RUNTIME_ARTIFACTS stops being documentation-only — this
        // copies the instruction that makes the model echo those artifacts
        // into the session so the observatory panels can read them.
        React.createElement('button', {
          className: 'iterate-btn', 'data-copied': pullCopied ? '' : undefined,
          onClick: () => doCopy(buildDiskSnapshotInstruction(), 'pull'),
        }, pullCopied ? t('已复制') : t('拉取磁盘快照')),
        React.createElement('button', { className: 'iterate-btn', 'data-ghost': '', onClick: () => setShowStatus((v) => !v) }, showStatus ? t('收起') : t('展开')),
      ),
    ),
    showStatus
      ? React.createElement('div', { className: 'iterate-guide' },
          React.createElement('div', { className: 'iterate-guide-bar' },
            React.createElement('span', {}, t('运行时布局与清理')),
            React.createElement('span', { className: 'iterate-chip' }, t('中文（粘贴给模型的契约文案）')),
            React.createElement('button', { className: 'iterate-btn', 'data-ghost': '', onClick: () => doCopy(statusGuide, 'status') }, t('复制')),
          ),
          React.createElement('div', { className: 'iterate-guide-body' }, statusGuide),
        )
      : null,
  )

  const banner = React.createElement('div', { key: 'banner', className: 'iterate-scard' },
    React.createElement('div', { className: 'iterate-scard-head' },
      React.createElement('div', {},
        React.createElement('div', { className: 'iterate-settings-title' }, 'iterate'),
        React.createElement('div', { className: 'iterate-settings-desc' }, t('为每次代码评审生成 Review 报告与交互式分诊视图，专注 AI 自我审查与修正。')),
      ),
      React.createElement('span', { className: 'iterate-pill' },
        React.createElement('span', { className: 'iterate-pill-dot' }),
        t('就绪'),
      ),
    ),
  )

  return React.createElement('div', { 'data-iterate-root': '', 'data-iterate': 'settings', className: 'iterate-settings' },
    React.createElement('div', { className: 'iterate-settings-title', style: { fontSize: 15, fontWeight: 700 } }, t('iterate 设置')),
    banner,
    copyError
      ? React.createElement('div', { key: 'copy-err', className: 'iterate-scard', role: 'alert' },
          React.createElement('div', { className: 'iterate-settings-desc' },
            t('剪贴板写入被拒绝，复制未生效——请展开对应区块手动选中文本复制。'),
          ),
        )
      : null,
    langCard,
    themeCard,
    dataCard,
    guideCard,
    statusCard,
  )
}

// ─── Runtime observatory panel (F1–F12) ─────────────────────────────────────

/** Tab id → label for the observatory's thirteen panels. Live (real-time
 *  activity stream) is first so it is the default view; F-panels follow.
 *  Gap #14: labels carry the "Fn" number used everywhere else (README,
 *  code comments, the copy instructions), so the docs and the UI line up. */
/** Visible labels per tab, per language (module constants are evaluated once,
 *  so they carry BOTH languages and resolve at render time). */
const OBS_TABS = [
  { key: 'live', label: { zh: '实时活动流', en: 'Live activity' }, hotkey: '' },
  { key: 'f1', label: { zh: '审查线程', en: 'Review threads' }, hotkey: '1' },
  { key: 'f2', label: { zh: '收敛趋势', en: 'Convergence trend' }, hotkey: '2' },
  { key: 'f3', label: { zh: '发现定位', en: 'Finding locations' }, hotkey: '3' },
  { key: 'f4', label: { zh: '修复与回滚', en: 'Fixes & rollback' }, hotkey: '4' },
  { key: 'f5', label: { zh: '断点恢复', en: 'Checkpoint resume' }, hotkey: '5' },
  { key: 'f6', label: { zh: '运行控制台', en: 'Run console' }, hotkey: '6' },
  { key: 'f7', label: { zh: '决策时间线', en: 'Decision timeline' }, hotkey: '7' },
  // v3.0: Quality Command Center tabs
  { key: 'f8', label: { zh: '质量门禁', en: 'Quality gate' }, hotkey: '8' },
  { key: 'f9', label: { zh: '经验银行', en: 'Experience bank' }, hotkey: '9' },
  { key: 'f10', label: { zh: '防御事件', en: 'Defense events' }, hotkey: '0' },
  // v3.12: pre-run readiness checklist (validation/git/dirty-tree/stale-gate/checkpoint)
  { key: 'f11', label: { zh: '开跑预检', en: 'Preflight' }, hotkey: '' },
  // v3.23: cross-session quality trend (archive in `.iterate/runs.json`)
  { key: 'f12', label: { zh: '跨会话趋势', en: 'Session trend' }, hotkey: '' },
] as const

/** Digit → tab id. `1-9` map to F1–F9, `0` to F10, `-` back to the live feed
 *  (the default view). Digits are used instead of F1–F10 to avoid clashing
 *  with browser/system F-key bindings. */
const OBS_HOTKEY_TABS: Record<string, (typeof OBS_TABS)[number]['key']> = {
  1: 'f1', 2: 'f2', 3: 'f3', 4: 'f4', 5: 'f5',
  6: 'f6', 7: 'f7', 8: 'f8', 9: 'f9', 0: 'f10',
  '-': 'live',
}

/** Visible label for a tab (keeps the number prefix in sync with `OBS_TABS`). */
function obsTabLabel(t: (typeof OBS_TABS)[number]): string {
  const label = t.label[getLang()]
  if (t.key === 'live') return label
  return `${t.key.toUpperCase()} ${label}`
}

/** Hotkey hint shown in the collapsed header, e.g. "11 页 · 按 1-9/0 切 Fn、- 回实时流". */
function obsHotkeyHint(): string {
  return getLang() === 'en'
    ? `${String(OBS_TABS.length)} tabs · keys 1-9/0 switch Fn, - returns to the live feed`
    : tf(`{a0} 页 · 按 1-9/0 切 Fn、- 回实时流`, { a0: String(OBS_TABS.length) })
}

/** Live subagent activity badges: type → label + dsw token color accent. */
const OBS_LIVE_META: Record<string, { label: { zh: string; en: string }; color: string }> = {
  read: { label: { zh: '阅读', en: 'Read' }, color: 'var(--dsw-alias-brand-primary)' },
  fix: { label: { zh: '修复', en: 'Fix' }, color: 'var(--dsw-alias-state-success-primary)' },
  rollback: { label: { zh: '回滚', en: 'Rollback' }, color: 'var(--dsw-alias-state-error-primary)' },
  diff: { label: { zh: '差异', en: 'Diff' }, color: 'var(--dsw-alias-state-warn-primary)' },
  review: { label: { zh: '审查', en: 'Review' }, color: 'var(--dsw-alias-brand-primary)' },
  triage: { label: { zh: '分流', en: 'Triage' }, color: 'var(--dsw-alias-state-warn-primary)' },
  checkpoint: { label: { zh: '断点', en: 'Checkpoint' }, color: 'var(--dsw-alias-brand-primary)' },
  validate: { label: { zh: '校验', en: 'Validate' }, color: 'var(--dsw-alias-state-success-primary)' },
  log: { label: { zh: '记录', en: 'Log' }, color: 'var(--dsw-alias-label-secondary)' },
  prune: { label: { zh: '清理', en: 'Prune' }, color: 'var(--dsw-alias-state-warn-primary)' },
  info: { label: { zh: '信息', en: 'Info' }, color: 'var(--dsw-alias-label-secondary)' },
}
const OBS_LIVE_FALLBACK_COLOR = 'var(--dsw-alias-label-secondary)'

/** v3.16: cross-session comparison metric labels (inline {zh,en} pair, like OBS_TABS). */
const RUN_COMPARE_METRIC_LABELS: Record<string, { zh: string; en: string }> = {
  rounds: { zh: '轮次', en: 'Rounds' },
  findings: { zh: '发现', en: 'Findings' },
  criticalHigh: { zh: '严重（critical+high）', en: 'Critical + high' },
  fixed: { zh: '修复成功', en: 'Fixes applied' },
  failedFixes: { zh: '修复失败', en: 'Failed fixes' },
  validationPassRate: { zh: '验证通过率', en: 'Validation pass rate' },
  qualityGateScore: { zh: '门禁得分', en: 'Quality gate score' },
}

/**
 * Format a live-event timestamp as DD/MM HH:mm:ss (0-padded). Accepts an epoch
 * ms number or an ISO-ish string; any unparseable value degrades to ''.
 */
function formatObsLiveTime(ts?: string): string {
  if (!ts) return ''
  let date: Date | null = null
  const num = Number(ts)
  if (typeof ts === 'string' && ts !== '' && !Number.isNaN(num) && /^\d+$/.test(ts)) {
    date = new Date(num)
  } else {
    const d = new Date(ts)
    date = Number.isNaN(d.getTime()) ? null : d
  }
  if (!date) return String(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  const h = p(date.getHours())
  const mi = p(date.getMinutes())
  const s = p(date.getSeconds())
  return `${p(date.getDate())}/${p(date.getMonth() + 1)} ${h}:${mi}:${s}`
}

/** Find the latest runtime-observatory manifest inside a session snapshot. */
function latestTranscript(session: unknown): ObsManifest | null {
  if (!session) return null
  const raw = scanSessionForTranscript(session)
  return raw ? normalizeTranscript(raw) as ObsManifest : null
}

/** Find the latest quality-gate snapshot inside a session snapshot. */
function latestQualityGate(session: unknown): ObsQualityGate | null {
  if (!session) return null
  return scanSessionForQualityGate(session) as ObsQualityGate | null
}

/** Find the latest experience-bank result inside a session snapshot. */
function latestExperienceBank(session: unknown): ObsExperienceResult | null {
  if (!session) return null
  return scanSessionForExperienceBank(session) as ObsExperienceResult | null
}

/** Find the latest experience match result inside a session snapshot. */
function latestExperienceMatch(session: unknown): ObsExperienceMatchResult | null {
  if (!session) return null
  return scanSessionForExperienceMatch(session) as ObsExperienceMatchResult | null
}

/** Find the latest defense-events result inside a session snapshot. */
function latestDefenseEvents(session: unknown): ObsDefenseResult | null {
  if (!session) return null
  return scanSessionForDefenseEvents(session) as ObsDefenseResult | null
}

/** Find the latest preflight report inside a session snapshot. */
function latestPreflight(session: unknown): ObsPreflight | null {
  if (!session) return null
  return scanSessionForPreflight(session) as ObsPreflight | null
}

/**
 * Find the latest cross-session trend summary inside a session snapshot.
 * The scanner returns the raw `summary` object; `normalizeTrendSummary`
 * recomputes every derived field from the archived run points, matching the
 * server tool exactly.
 */
function latestTrend(session: unknown): TrendSummary | null {
  if (!session) return null
  const raw = scanSessionForTrend(session)
  return raw ? normalizeTrendSummary(raw) : null
}

/** Build a human-pasteable `iterate_fix` instruction for one finding.
 *  Gap #10: delegates to the shared builder so the payload always names the
 *  four required `iterate_fix` params (file / content / finding / round) and
 *  marks `content` + `round` as model-supplied instead of shipping a partial
 *  call the model has to guess at. */
function buildObsFixInstruction(f: ObsFinding): string {
  return buildFixInstruction(f as unknown as Record<string, unknown>)
}

/**
 * ObservatoryPanel: a 13-tab runtime observatory that renders the latest
 * iterate_transcript manifest found in the dsh session stream. The panel is
 * collapsed by default to a single entry row so it never re-occludes the main
 * convergence dashboard; clicking expands it into tabs. Every field read is
 * defensively guarded (optional chaining + fallbacks) so a partial/malformed
 * manifest never crashes the slot. The client cannot call harness tools
 * directly, so every action copies a paste-able instruction text instead.
 */
function ObservatoryPanel(props: SlotProps) {
  const session = props && props.session ? props.session : null
  React.useEffect(() => {
    noteSession(session)
  }, [session])
  const manifest = latestTranscript(session)
  // v3.1+: command-center data scanned straight out of the session stream.
  const qualityGate = latestQualityGate(session)
  const experienceBank = latestExperienceBank(session)
  const experienceMatch = latestExperienceMatch(session)
  const defenseEvents = latestDefenseEvents(session)
  const preflight = latestPreflight(session)
  // v3.23: cross-session quality trend (F12) scanned from `iterate_trend` /
  // capture results echoed into the session stream.
  const trend = latestTrend(session)
  // v3.20: evidence scans — diffs of legacy fixes and validation command output.
  const sessionDiffs = React.useMemo(() => collectSessionDiffs(session), [session])
  const validationOutputs = React.useMemo(() => mapValidationOutputsByCommand(session), [session])

  const [open, setOpen] = React.useState(false)
  const [tab, setTab] = React.useState('live')
  const [expandedThreads, setExpandedThreads] = React.useState<Set<string>>(new Set())
  // 'auto' follows the per-thread set; 'all'/'none' force every thread open/closed.
  const [threadMode, setThreadMode] = React.useState<'auto' | 'all' | 'none'>('auto')
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null)
  // When a clipboard write is blocked (permissions/unsupported), reveal the
  // raw instruction text so the user can copy it manually instead of silently
  // dropping the action (mirrors the triage/settings fallback).
  const [copyFailText, setCopyFailText] = React.useState<string | null>(null)
  const [nudgeText, setNudgeText] = React.useState('')
  const [timelineType, setTimelineType] = React.useState('')
  const [timelineRound, setTimelineRound] = React.useState('')
  const [timelineSearch, setTimelineSearch] = React.useState('')
  const [liveType, setLiveType] = React.useState('')
  // F3 findings triage-light filter (severity / dimension / search).
  const [f3Filter, setF3Filter] = React.useState<{ severities: string[]; dimensions: string[]; search: string }>(
    { severities: [], dimensions: [], search: '' },
  )
  // v3.0: Experience bank search state
  const [expSearch, setExpSearch] = React.useState('')
  // v3.1+: session-scanned experience entries seed the list; expSearch filters
  // them client-side (matching pattern/description/dimension/tags). The "搜索"
  // button still copies a back-end iterate_experience search instruction.
  // v3.0: Defense events filter
  const [defenseFilter, setDefenseFilter] = React.useState('')

  // v3.20: evidence viewers — expanded per-fix diffs and per-command output.
  const [openDiffs, setOpenDiffs] = React.useState<Set<string>>(new Set())
  const [openOutputs, setOpenOutputs] = React.useState<Set<string>>(new Set())
  const toggleInSet = (setter: typeof setOpenDiffs, key: string) => {
    setter((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  // v3.16: cross-session comparison — the baseline is read from localStorage
  // once on mount (a corrupt/stale payload reads as "no baseline", never as a
  // phantom run); `showCompare` toggles the side-by-side table, `baselineFlash`
  // confirms the save action.
  const [baseline, setBaseline] = React.useState<RunBaseline | null>(() => {
    try {
      return parseRunBaseline(storage ? storage.get(RUN_BASELINE_STORAGE_KEY) : null)
    } catch {
      return null
    }
  })
  const [showCompare, setShowCompare] = React.useState(false)
  const [baselineFlash, setBaselineFlash] = React.useState(false)

  // Single shared "copied" flash timer (reused across all copy buttons).
  const copyTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  React.useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current) }, [])

  // Gap #14: digit shortcuts for tab switching. Digit keys (1-9 / 0 / -) are
  // used instead of F1–F10 so we never fight the browser's own F-key handling.
  // Guards mirror the triage panel: no modifier keys, no editable focus, and
  // only while the observatory is expanded AND focus is inside it — so the
  // keys never steal input from the composer or another panel.
  React.useEffect(() => {
    const doc = typeof document !== 'undefined' ? document : null
    if (!doc || !open) return
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.shiftKey) return
      const t = ev.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return
      if (t && typeof t.isContentEditable === 'boolean' && t.isContentEditable) return
      const rootEl = doc.querySelector('[data-iterate="obs"]')
      if (!rootEl) return
      const activeEl = doc.activeElement as HTMLElement | null
      // Act when focus is INSIDE the observatory, or nowhere in particular
      // (body/null — some browsers never focus a <button> on click). Focus
      // parked on a non-editable element outside the panel keeps standard
      // behavior; focus in the composer was already excluded above.
      const inPanel = activeEl === rootEl ||
        (activeEl !== null && typeof rootEl.contains === 'function' && rootEl.contains(activeEl))
      const idle = activeEl === null || activeEl === doc.body
      if (!inPanel && !idle) return
      const next = OBS_HOTKEY_TABS[ev.key]
      if (!next) return
      ev.preventDefault()
      setTab(next)
    }
    doc.addEventListener('keydown', onKeyDown)
    return () => doc.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // v3.14: the right-click "open command center" menu action dispatches a
  // window event; this panel expands and switches tab when the event targets
  // it (no sessionId = single-panel fallback, a different sessionId = ignore).
  const panelSessionId = sessionIdOfSession(session)
  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return
    const onOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<ObsOpenDetail>).detail
      const detailSession = detail && typeof detail.sessionId === 'string' && detail.sessionId
        ? detail.sessionId
        : null
      if (detailSession && panelSessionId && detailSession !== panelSessionId) return
      setOpen(true)
      const target = detail && typeof detail.tab === 'string' ? detail.tab : 'live'
      const valid = OBS_TABS.some((x) => x.key === target)
      setTab(valid ? target : 'live')
    }
    window.addEventListener(OBS_OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OBS_OPEN_EVENT, onOpen)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panelSessionId])

  /** Copy an instruction, flashing "已复制" on the originating button only when the copy actually succeeded. */
  const copyInstruction = (key: string, text: string) => {
    if (!text) return
    copyText(text).then((ok) => {
      if (!ok) { setCopyFailText(text); return }
      setCopiedKey(key)
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600)
    })
  }

  // Gap #4: `.iterate/` artifacts are unreachable from the browser — this is
  // the one instruction that makes the model echo them into the session
  // stream, which is what every panel scans.
  const pullInstruction = buildDiskSnapshotInstruction()
  const pullTitle = tf(`复制拉取磁盘快照指令：让模型逐个调用 {a0} 并回显完整结果`, { a0: DISK_SNAPSHOT_SOURCES.map((s) => s.tool).join(' / ') })

  /** Toggle one thread; a manual toggle exits any forced all/none mode. */
  const toggleThread = (key: string) => {
    setThreadMode('auto')
    setExpandedThreads((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key); else next.add(key)
      return next
    })
  }

  /** Export the full observatory snapshot as JSON (download, then copy fallback).
   *  Gap #11: the payload also carries the four on-disk artifacts the panels
   *  render (quality gate, experience bank, defense events, final report) —
   *  previously only `manifest` + `live` were exported, so a review could not
   *  be reconstructed from the file. */
  const exportObservatory = () => {
    if (!manifest) return
    const json = serializeObservatoryExport(manifest, manifest.live || [], {
      qualityGate,
      experienceBank,
      defenseEvents,
      report: latestReport(session),
    })
    const filename = `iterate-observatory-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
    const flash = () => {
      setCopiedKey('export')
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopiedKey((cur) => (cur === 'export' ? null : cur)), 1600)
    }
    if (downloadTextFile(filename, json)) { flash(); return }
    // Download unavailable: fall back to copying the payload to the clipboard,
    // and reveal the raw text if even the clipboard write is blocked.
    copyText(json).then((ok) => {
      if (!ok) { setCopyFailText(json); return }
      flash()
    })
  }

  /** v3.9: export the run as a portable report — Markdown (PR-pasteable) or
   *  SARIF 2.1.0 (CI / GitHub Code Scanning). Rendered from the SAME shared
   *  data model as the `iterate_report` tool, so the button and the tool can
   *  never disagree. Download-first with a copy fallback, like `exportObservatory`. */
  const exportReport = (format: 'markdown' | 'sarif' | 'json' | 'html') => {
    if (!manifest) return
    const extra = { qualityGate, experienceBank, defenseEvents }
    const content = format === 'sarif'
      ? JSON.stringify(renderRunReportSarif(manifest, extra), null, 2)
      : format === 'json'
        ? JSON.stringify(renderRunReportJson(manifest, extra), null, 2)
        : format === 'html'
          ? renderRunReportHtml(manifest, extra, { lang: getLang() })
          : renderRunReportMarkdown(manifest, extra, { lang: getLang() })
    const mime = format === 'html'
      ? 'text/html;charset=utf-8'
      : format === 'markdown'
        ? 'text/markdown;charset=utf-8'
        : 'application/json;charset=utf-8'
    const filename = runReportFilename(format)
    const key = `report-${format}`
    const flash = () => {
      setCopiedKey(key)
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600)
    }
    if (downloadTextFile(filename, content, mime)) { flash(); return }
    copyText(content).then((ok) => {
      if (!ok) { setCopyFailText(content); return }
      flash()
    })
  }

  /** v3.19: copy the exact `iterate-report` fence Chat renders as a run card.
   *  Same normalized JSON as the report export, wrapped in the fence language
   *  `fence.ts` registers, so the pasted block cannot drift from the card's
   *  data model. */
  const copyChatCard = () => {
    if (!manifest) return
    const fence = toIterateFence(renderRunReportJson(manifest, { qualityGate, experienceBank, defenseEvents }))
    copyInstruction('chat-card', fence)
  }

  /** Force every thread open (or closed) and drop per-thread state. */  const setAllThreads = (mode: 'all' | 'none') => {
    setThreadMode(mode)
    setExpandedThreads(new Set())
  }

  /** Whether a thread should render expanded given the forced mode + per-thread set. */
  const isThreadExpanded = (key: string): boolean => {
    if (threadMode === 'all') return true
    if (threadMode === 'none') return false
    return expandedThreads.has(key)
  }

  // No observable transcript yet: show a compact, collapsed header row.
  if (!manifest) {
    return React.createElement('div', { 'data-iterate-root': '', 'data-iterate': 'obs', className: 'iterate-obs' },
      React.createElement('div', { className: 'iterate-obs-head', 'data-closed': '' },
        React.createElement('span', { className: 'iterate-obs-title' }, t('iterate 观测台')),
        React.createElement('span', { className: 'iterate-obs-head-meta' }, tf(`暂无运行时观测数据 · {a0}`, { a0: obsHotkeyHint() })),
        React.createElement('button', {
          className: 'iterate-btn', 'data-copied': copiedKey === 'pull-snapshot' ? '' : undefined,
          onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
            e.stopPropagation()
            copyInstruction('pull-snapshot', pullInstruction)
          },
          title: t('复制拉取磁盘快照指令：磁盘上可能已有历史产物，回显进会话后观测台即可填充'),
        }, copiedKey === 'pull-snapshot' ? t('已复制') : t('拉取磁盘快照')),
      ),
    )
  }

  const live = manifest.active === true
  const roundMeta = typeof manifest.round === 'number'
    ? (typeof manifest.maxRounds === 'number' ? `Round ${manifest.round}/${manifest.maxRounds}` : `Round ${manifest.round}`)
    : ''
  const headMeta = [manifest.mode || '', roundMeta, manifest.updatedAt || ''].filter(Boolean).join(' · ')

  // ── F1: review threads ─────────────────────────────────────────────────
  const threadFindingPill = (f: ObsFinding, keyBase: string) => {
    const loc = `${String(f.file || '?')}${typeof f.line === 'number' && f.line > 0 ? `:${f.line}` : ''}`
    return React.createElement('div', { key: keyBase, className: 'iterate-obs-row' },
      React.createElement('span', { className: 'iterate-sev-dot', style: { background: severityColor(f.severity) } }),
      React.createElement('span', {}, severityLabel(f.severity)),
      React.createElement('span', { className: 'iterate-obs-file' }, loc),
      React.createElement('span', {}, String(f.dimension || '')),
      React.createElement('span', { className: 'iterate-obs-msg' }, String(f.summary || '')),
    )
  }

  const renderThreads = () => {
    const rounds = manifest.rounds || []
    if (rounds.length === 0) {
      return React.createElement('div', { className: 'iterate-obs-empty' }, t('暂无审查线程'))
    }
    return React.createElement('div', {},
      React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8, flexWrap: 'wrap' } },
        React.createElement('b', {}, t('审查线程')),
        React.createElement('button', { className: 'iterate-btn', onClick: () => setAllThreads('all'), title: t('展开全部线程') }, t('全部展开')),
        React.createElement('button', { className: 'iterate-btn', onClick: () => setAllThreads('none'), title: t('收起全部线程') }, t('全部收起')),
        React.createElement('span', { className: 'iterate-filter-count' },
          tf(`{a0} · {a1} 轮`, { a0: threadMode === 'all' ? t('全部展开') : threadMode === 'none' ? t('全部收起') : t('自由切换'), a1: rounds.length }),
        ),
      ),
      ...rounds.map((r, ri) => {
      const threads = r.threads || []
      const fCount = threads.reduce((sum, t) => sum + (t.findings ? t.findings.length : 0), 0)
      const threadBlocks = threads.length === 0
        ? [React.createElement('div', { key: 'none', className: 'iterate-obs-empty' }, t('本轮无线程'))]
        : threads.map((th, ti) => {
            const key = `${ri}-${ti}`
            const expanded = isThreadExpanded(key)
            const dim = th.dimension || t('未命名维度')
            const tFindings = th.findings || []
            const files = th.readFiles || []
            const msgs = th.messages || []
            return React.createElement('div', { key, className: 'iterate-obs-block' },
              React.createElement('div', { className: 'iterate-obs-block-head', 'data-click': '', onClick: () => toggleThread(key), title: expanded ? t('收起线程') : t('展开线程') },
                React.createElement('span', {}, expanded ? '−' : '+'),
                React.createElement('b', {}, dim),
                React.createElement('span', { className: 'iterate-obs-chip' }, `attempt ${typeof th.attempt === 'number' ? th.attempt : '?'}`),
                React.createElement('span', { className: 'iterate-obs-chip' }, `${tFindings.length} findings`),
              ),
              expanded
                ? React.createElement('div', { className: 'iterate-obs-block-body' },
                    React.createElement('div', { className: 'iterate-obs-bar' },
                      React.createElement('b', {}, t('叙述')),
                      React.createElement('span', { className: 'iterate-obs-head-meta' }, tf(`{a0} 条`, { a0: msgs.length })),
                    ),
                    ...(msgs.length === 0
                      ? [React.createElement('div', { key: 'msg-none', className: 'iterate-obs-empty' }, t('无线索叙述'))]
                      : msgs.map((m, mi) => React.createElement('div', { key: mi, className: 'iterate-obs-msg' }, String(m)))),
                    ...(files.length > 0
                      ? [
                          React.createElement('div', { key: 'files-h', className: 'iterate-obs-bar', style: { marginTop: 6 } },
                            React.createElement('b', {}, t('读取文件')),
                          ),
                          ...files.map((f, fi) =>
                            React.createElement('div', { key: `f${fi}`, className: 'iterate-obs-file' }, String(f)),
                          ),
                        ]
                      : []),
                    React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 6 } },
                      React.createElement('b', {}, t('发现')),
                    ),
                    ...(tFindings.length === 0
                      ? [React.createElement('div', { key: 'finding-none', className: 'iterate-obs-empty' }, t('本线程无发现'))]
                      : tFindings.map((f, fi) => threadFindingPill(f, `tf${fi}`))),
                  )
                : null,
            )
          })
      return React.createElement('div', { key: ri, className: 'iterate-obs-block' },
        React.createElement('div', { className: 'iterate-obs-block-head' },
          React.createElement('b', {}, `Round ${typeof r.round === 'number' ? r.round : ri + 1}`),
          React.createElement('span', { className: 'iterate-obs-chip' }, tf(`{a0} 线程`, { a0: threads.length })),
          React.createElement('span', { className: 'iterate-obs-head-meta' }, `${fCount} findings`),
        ),
        React.createElement('div', { className: 'iterate-obs-block-body' }, ...threadBlocks),
      )
    }))
  }

  // ── v3.16: cross-session run comparison handlers ────────────────────────
  // The summary is built from the SAME manifest the F2 tab renders, so a saved
  // baseline can never disagree with what the user is looking at.
  const currentRunSummary = (): RunBaseline | null => {
    const hasRun =
      (manifest.convergence || []).length > 0 ||
      (manifest.findings || []).length > 0 ||
      (manifest.fixes || []).length > 0 ||
      (typeof manifest.round === 'number' && manifest.round > 0)
    if (!hasRun) return null
    return buildRunBaseline(
      {
        project: manifest.project || undefined,
        mode: manifest.mode || undefined,
        convergence: manifest.convergence || [],
        findings: (manifest.findings || []) as Array<{ severity?: string }>,
        fixes: (manifest.fixes || []) as Array<{ success?: boolean }>,
        validations: (manifest.validations || []) as Array<{ allowed?: boolean }>,
        qualityGateStatus: (qualityGate && qualityGate.overallStatus) || null,
        qualityGateScore: qualityGate && typeof qualityGate.overallScore === 'number' ? qualityGate.overallScore : null,
        stoppedReason: manifest.stoppedReason || null,
      },
      new Date().toISOString(),
    )
  }
  const saveBaseline = () => {
    const summary = currentRunSummary()
    if (!summary || !storage) return
    try {
      storage.set(RUN_BASELINE_STORAGE_KEY, JSON.stringify(summary))
      setBaseline(summary)
      setShowCompare(true)
      setBaselineFlash(true)
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setBaselineFlash(false), 1600)
    } catch (err) {
      log('failed to persist run baseline', err)
    }
  }
  const clearBaseline = () => {
    if (storage) {
      try { storage.remove(RUN_BASELINE_STORAGE_KEY) } catch (err) { log('failed to clear run baseline', err) }
    }
    setBaseline(null)
    setShowCompare(false)
  }

  // ── F2: convergence trend (inline bars, reusing TrendChart) ─────────────
  const renderTrend = () => {
    const conv = manifest.convergence || []
    const points = conv.map((n, i) => ({ round: i + 1, count: n }))
    // Gap #13 (step ①): single-session cross-round comparison. One row per
    // round — findings raised / fixed / severity mix / validation outcome.
    // v3.16: the cross-SESSION half is now the `renderCrossSessionCompare`
    // block below (save the current run as a baseline, then compare any later
    // run against it) instead of the old export-two-JSONs-and-diff-by-hand chore.
    const report = latestReport(session)
    const comparison = buildRoundComparison(report, manifest.validations || [], manifest.fixes || [])
    const comparisonTable = comparison.length === 0
      ? null
      : React.createElement('table', { className: 'iterate-obs-table' },
          React.createElement('thead', {},
            React.createElement('tr', {},
              React.createElement('th', {}, t('轮次')),
              React.createElement('th', {}, t('发现')),
              React.createElement('th', {}, t('已修复')),
              React.createElement('th', {}, t('严重度分布')),
              React.createElement('th', {}, t('验证')),
            ),
          ),
          React.createElement('tbody', {},
            ...comparison.map((row) => {
              const sevText = Object.entries(row.severities)
                .map(([k, v]) => `${k}:${v}`)
                .join(' · ')
              const anyFailed = row.validations.some((v) => v.allowed !== true)
              const valText = row.validations.length === 0
                ? '—'
                : tf(`{a0}/{a1} 通过{a2}`, { a0: row.validations.filter((v) => v.allowed === true).length, a1: row.validations.length, a2: anyFailed ? t('（含失败）') : '' })
              return React.createElement('tr', { key: `cmp-${row.round}` },
                React.createElement('td', {}, `Round ${row.round}`),
                React.createElement('td', {}, String(row.findings)),
                React.createElement('td', {}, String(row.fixed)),
                React.createElement('td', {}, sevText || '—'),
                React.createElement('td', {
                  style: anyFailed
                    ? { color: 'var(--dsw-alias-state-error-primary)', fontWeight: 600 }
                    : row.validations.length > 0
                      ? { color: 'var(--dsw-alias-state-success-primary)' }
                      : undefined,
                }, valText),
              )
            }),
          ),
        )
    const trendBody = conv.length === 0
      ? React.createElement('div', { className: 'iterate-obs-empty' }, t('暂无收敛数据'))
      : React.createElement('div', {},
          React.createElement(TrendChart, { points }),
          React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 6 } },
            tf(`各轮发现数量：{a0}{a1}`, { a0: conv.join(' → '), a1: typeof manifest.round === 'number' ? tf(` · 当前 Round {a0}`, { a0: manifest.round }) : '' }),
          ),
          comparisonTable
            ? React.createElement('div', { className: 'iterate-obs-block', style: { marginTop: 8 } },
                React.createElement('div', { className: 'iterate-obs-block-head' },
                  React.createElement('span', {}, t('跨轮对比（本会话）')),
                  React.createElement('span', { className: 'iterate-obs-head-meta' },
                    t('跨会话对比：本表只覆盖当前会话；要跨两次迭代对比，用下方「存为对比基准」保存本次运行，再与下一次迭代对比。'),
                  ),
                ),
                React.createElement('div', { className: 'iterate-obs-block-body' }, comparisonTable),
              )
            : null,
        )
    return React.createElement('div', {}, trendBody, renderCrossSessionCompare())
  }

  // ── v3.16: cross-session run comparison (F2) ─────────────────────────────
  // Side-by-side comparison of the CURRENT run against a previously saved
  // baseline, persisted in localStorage. This replaces the manual
  // export-JSON-and-diff chore the old cross-session hint pointed at: save the
  // current run once, then compare any later run against it in one click.
  const renderCrossSessionCompare = () => {
    const current = currentRunSummary()
    const hasRun = current !== null
    const metricLabel = (key: string): string => {
      const m = RUN_COMPARE_METRIC_LABELS[key]
      return m ? m[getLang()] : key
    }
    const fmtCell = (v: number | null, key: string): string => {
      if (v === null) return '—'
      return key === 'validationPassRate' ? `${v}%` : String(v)
    }
    const deltaText = (row: RunCompareMetric): string => {
      if (row.baseline === null || row.current === null) return '—'
      const d = row.current - row.baseline
      return d === 0 ? '0' : `${d > 0 ? '+' : ''}${d}`
    }
    const deltaTint = (row: RunCompareMetric): { color: string; fontWeight: number } | undefined => {
      if (row.baseline === null || row.current === null || row.higherIsBetter === null) return undefined
      const d = row.current - row.baseline
      if (d === 0) return undefined
      const improved = row.higherIsBetter ? d > 0 : d < 0
      return improved
        ? { color: 'var(--dsw-alias-state-success-primary)', fontWeight: 600 }
        : { color: 'var(--dsw-alias-state-error-primary)', fontWeight: 600 }
    }
    let compareBody: React.ReactNode = null
    if (baseline && current && showCompare) {
      const rows = compareRuns(baseline, current)
      compareBody = React.createElement('table', { className: 'iterate-obs-table' },
        React.createElement('thead', {},
          React.createElement('tr', {},
            React.createElement('th', {}, t('指标')),
            React.createElement('th', {}, t('基准')),
            React.createElement('th', {}, t('当前')),
            React.createElement('th', {}, t('变化')),
          ),
        ),
        React.createElement('tbody', {},
          ...rows.map((row) =>
            React.createElement('tr', { key: `rc-${row.key}` },
              React.createElement('td', {}, metricLabel(row.key)),
              React.createElement('td', {}, fmtCell(row.baseline, row.key)),
              React.createElement('td', {}, fmtCell(row.current, row.key)),
              React.createElement('td', { style: deltaTint(row) }, deltaText(row)),
            ),
          ),
        ),
      )
    }
    return React.createElement('div', { className: 'iterate-obs-block', style: { marginTop: 8 } },
      React.createElement('div', { className: 'iterate-obs-block-head' },
        React.createElement('span', {}, t('跨会话对比')),
        baseline
          ? React.createElement('span', { className: 'iterate-obs-head-meta' }, tf(`基准已保存：{a0}`, { a0: baseline.savedAt }))
          : React.createElement('span', { className: 'iterate-obs-head-meta' }, t('先保存当前运行为基准，再跑下一次迭代后一键对比')),
      ),
      React.createElement('div', { className: 'iterate-obs-block-body' },
        React.createElement('div', { className: 'iterate-obs-bar', style: { flexWrap: 'wrap' } },
          React.createElement('button', {
            className: 'iterate-btn', 'data-primary': '', disabled: !hasRun,
            title: hasRun ? t('把当前运行摘要保存为对比基准（含轮次/发现/修复/验证/门禁）') : t('当前没有可保存的运行数据'),
            onClick: saveBaseline,
          }, baselineFlash ? t('已存为基准') : t('存为对比基准')),
          baseline
            ? React.createElement('button', {
                className: 'iterate-btn', 'data-copied': showCompare ? '' : undefined,
                disabled: !hasRun,
                title: t('显示或隐藏与已保存基准的对比表'),
                onClick: () => setShowCompare((v) => !v),
              }, showCompare ? t('收起对比') : t('与基准对比'))
            : null,
          baseline && current && showCompare
            ? React.createElement('button', {
                className: 'iterate-btn', 'data-copied': copiedKey === 'rc-copy' ? '' : undefined,
                onClick: () => copyInstruction('rc-copy', buildRunCompareMarkdown(compareRuns(baseline, current), {
                  指标: t('指标'),
                  基准: t('基准'),
                  当前: t('当前'),
                  变化: t('变化'),
                  ...Object.fromEntries(
                    Object.entries(RUN_COMPARE_METRIC_LABELS).map(([k, v]) => [k, v[getLang()]]),
                  ),
                })),
                title: t('复制跨会话对比表为 Markdown（可粘贴进 PR / issue / CI 注释）'),
              }, copiedKey === 'rc-copy' ? t('已复制') : t('复制对比表'))
            : null,
          baseline
            ? React.createElement('button', {
                className: 'iterate-btn', 'data-ghost': '',
                title: t('清除已保存的对比基准'),
                onClick: clearBaseline,
              }, t('清除基准'))
            : null,
        ),
        showCompare && baseline && !hasRun
          ? React.createElement('div', { className: 'iterate-obs-empty', style: { marginTop: 8 } }, t('当前会话没有运行数据可对比'))
          : null,
        compareBody,
      ),
    )
  }

  // ── F3: finding location + action copy buttons ─────────────────────────
  const renderFindings = () => {
    const findings = manifest.findings || []
    if (findings.length === 0) {
      return React.createElement('div', { className: 'iterate-obs-empty' }, t('暂无发现'))
    }
    const opts = buildFilterOptions(findings as unknown as Record<string, unknown>[])
    const { filtered } = filterFindingsWithIndices(findings as unknown as Record<string, unknown>[], f3Filter)
    const filterActive = f3Filter.severities.length > 0 || f3Filter.dimensions.length > 0 || f3Filter.search.trim() !== ''
    const toggleSeverity = (sev: string) => {
      setF3Filter((prev) => ({
        ...prev,
        severities: prev.severities.includes(sev)
          ? prev.severities.filter((s) => s !== sev)
          : [...prev.severities, sev],
      }))
    }
    const filterBar = React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8, flexWrap: 'wrap' } },
      React.createElement('b', {}, t('发现')),
      ...opts.severities.map((s) =>
        React.createElement('button', {
          key: `sev-${s.value}`,
          className: 'iterate-filter-chip',
          'data-active': f3Filter.severities.includes(s.value) ? '' : undefined,
          title: tf(`{a0}（{a1} 项）`, { a0: s.value, a1: s.count }),
          onClick: () => toggleSeverity(s.value),
        }, `${s.value} ${s.count}`),
      ),
      React.createElement('select', {
        className: 'iterate-filter-select',
        value: f3Filter.dimensions[0] || '',
        'aria-label': t('按维度筛选'),
        onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
          const v = e.target.value
          setF3Filter((prev) => ({ ...prev, dimensions: v ? [v] : [] }))
        },
      },
        React.createElement('option', { value: '' }, t('全部维度')),
        ...opts.dimensions.map((d) =>
          React.createElement('option', { key: d.value, value: d.value }, `${d.value} (${d.count})`),
        ),
      ),
      React.createElement('input', {
        className: 'iterate-filter-search',
        type: 'search',
        placeholder: t('搜索发现…'),
        'aria-label': t('搜索发现'),
        value: f3Filter.search,
        onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
          setF3Filter((prev) => ({ ...prev, search: e.target.value })),
      }),
      filterActive
        ? React.createElement('button', {
            className: 'iterate-filter-clear',
            onClick: () => setF3Filter({ severities: [], dimensions: [], search: '' }),
            title: t('清除全部筛选'),
          }, t('清除筛选'))
        : null,
      React.createElement('span', { className: 'iterate-filter-count' }, `${filtered.length}/${findings.length}`),
    )
    const findingBlocks = filtered.map((f, i) => {
      const k = `f3-${i}`
      const finding = f as unknown as ObsFinding
      const loc = `${String(finding.file || '?')}${typeof finding.line === 'number' && finding.line > 0 ? `:${finding.line}` : ''}`
      const entry = {
        file: String(finding.file || ''),
        ...(typeof finding.line === 'number' && finding.line > 0 ? { line: finding.line } : {}),
        dimension: String(finding.dimension || ''),
        reason: String(finding.summary || ''),
      }
      const knownInstruction = buildApplyInstruction([entry])
      const fixInstruction = buildObsFixInstruction(finding)
      return React.createElement('div', { key: k, className: 'iterate-obs-block' },
        React.createElement('div', { className: 'iterate-obs-block-head' },
          React.createElement('span', { className: 'iterate-sev-dot', style: { background: severityColor(finding.severity) } }),
          React.createElement('span', {}, severityLabel(finding.severity)),
          React.createElement('span', { className: 'iterate-obs-file' }, loc),
          React.createElement('span', {}, String(finding.dimension || '')),
          finding.acknowledged === true
            ? React.createElement('span', { className: 'iterate-obs-chip' }, t('已确认'))
            : null,
        ),
        React.createElement('div', { className: 'iterate-obs-block-body' },
          React.createElement('div', { className: 'iterate-obs-msg' }, String(finding.summary || '')),
          React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 8 } },
            React.createElement('button', {
              className: 'iterate-btn', 'data-copied': copiedKey === `${k}-fix` ? '' : undefined,
              onClick: () => copyInstruction(`${k}-fix`, String(finding.suggested_fix || '')),
              title: t('复制该 finding 的建议修复文本'),
            }, copiedKey === `${k}-fix` ? t('已复制') : t('复制 suggested_fix')),
            React.createElement('button', {
              className: 'iterate-btn', 'data-copied': copiedKey === `${k}-known` ? '' : undefined,
              onClick: () => copyInstruction(`${k}-known`, knownInstruction),
              title: t('复制 iterate_triage 指令文本（标记为 known_intentional）'),
            }, copiedKey === `${k}-known` ? t('已复制') : 'known_intentional'),
            React.createElement('button', {
              className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === `${k}-repair` ? '' : undefined,
              onClick: () => copyInstruction(`${k}-repair`, fixInstruction),
              title: t('复制 iterate_fix 指令文本'),
            }, copiedKey === `${k}-repair` ? t('已复制') : t('复制修复指令')),
          ),
        ),
      )
    })
    if (filtered.length === 0) {
      return React.createElement('div', {},
        filterBar,
        React.createElement('div', { className: 'iterate-obs-empty' }, t('无匹配的发现')),
      )
    }
    return React.createElement('div', {}, filterBar, ...findingBlocks)
  }

  // ── F4: fixes + rollback ───────────────────────────────────────────────
  // v3.20: an inline diff viewer. Before this, F4 showed only `+N/−M`: to see
  // WHAT changed (and judge a rollback) the user had to copy an iterate_diff
  // instruction, wait for the model to echo it, and read raw JSON in chat.
  const renderDiff = (text: string, k: string) => React.createElement(
    'pre',
    { className: 'iterate-diff', 'data-iterate': 'diff-body' },
    ...parseDiffLines(text).map((line, i) => React.createElement(
      'span',
      { key: `${k}-l${i}`, className: 'iterate-diff-line', 'data-kind': line.kind },
      line.text,
    )),
  )
  const renderFixes = () => {
    const fixes = manifest.fixes || []
    if (fixes.length === 0) {
      return React.createElement('div', { className: 'iterate-obs-empty' }, t('暂无修复记录'))
    }
    return React.createElement('div', {}, ...fixes.map((f, i) => {
      const k = `f4-${i}`
      const id = String(f.id || `fix#${i + 1}`)
      const file = String(f.file || '')
      const rollbackText = buildRollbackInstruction(id)
      const added = typeof f.linesAdded === 'number' ? f.linesAdded : 0
      const removed = typeof f.linesRemoved === 'number' ? f.linesRemoved : 0
      // Prefer the diff persisted with the fix (v3.20+); older records fall
      // back to a diff already echoed by `iterate_diff` in this session.
      const persisted = typeof f.diff === 'string' && f.diff.length > 0 ? f.diff : ''
      const diffText = persisted || sessionDiffs[file] || ''
      const diffOpen = openDiffs.has(k)
      const diffLines = diffText ? parseDiffLines(diffText) : []
      const countKind = (kind: string) => diffLines.filter((l) => l.kind === kind).length
      return React.createElement('div', { key: k, className: 'iterate-obs-block' },
        React.createElement('div', { className: 'iterate-obs-block-head' },
          React.createElement('b', {}, id),
          React.createElement('span', { className: 'iterate-obs-file' }, file || '?'),
          React.createElement('span', { className: 'iterate-obs-chip' }, f.success === true ? t('成功') : t('失败')),
          typeof f.round === 'number'
            ? React.createElement('span', { className: 'iterate-obs-head-meta' }, `Round ${f.round}`)
            : null,
        ),
        React.createElement('div', { className: 'iterate-obs-block-body' },
          React.createElement('div', { className: 'iterate-obs-msg' }, String(f.summary || '')),
          React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 8 } },
            React.createElement('span', { className: 'iterate-obs-chip' }, `+${added}`),
            React.createElement('span', { className: 'iterate-obs-chip' }, `−${removed}`),
            diffText
              ? React.createElement('button', {
                  className: 'iterate-btn',
                  'aria-expanded': diffOpen,
                  onClick: () => toggleInSet(setOpenDiffs, k),
                  title: t('展开/收起该修复的逐行差异'),
                }, diffOpen ? t('收起差异') : t('查看差异'))
              : React.createElement('button', {
                  className: 'iterate-btn', 'data-copied': copiedKey === `${k}-pull` ? '' : undefined,
                  onClick: () => copyInstruction(`${k}-pull`, buildDiffInstruction(file)),
                  title: t('复制 iterate_diff 指令文本（读取该文件的完整差异）'),
                }, copiedKey === `${k}-pull` ? t('已复制') : t('拉取差异')),
            diffText
              ? React.createElement('button', {
                  className: 'iterate-btn', 'data-copied': copiedKey === `${k}-diff` ? '' : undefined,
                  onClick: () => copyInstruction(`${k}-diff`, diffText),
                  title: t('复制统一差异文本（可粘贴进 PR / issue）'),
                }, copiedKey === `${k}-diff` ? t('已复制') : t('复制 diff'))
              : null,
            React.createElement('button', {
              className: 'iterate-btn', 'data-danger': '', 'data-copied': copiedKey === `${k}-rb` ? '' : undefined,
              onClick: () => copyInstruction(`${k}-rb`, rollbackText),
              title: t('复制 iterate_rollback 指令文本'),
            }, copiedKey === `${k}-rb` ? t('已复制') : t('回滚')),
          ),
          diffOpen && diffText
            ? React.createElement('div', { className: 'iterate-diff-wrap' },
                React.createElement('div', { className: 'iterate-diff-meta' },
                  React.createElement('span', {}, persisted ? t('已记录的差异') : t('取自本会话的 iterate_diff 结果')),
                  React.createElement('span', { className: 'iterate-diff-stat', 'data-kind': 'add' }, `+${countKind('add')}`),
                  React.createElement('span', { className: 'iterate-diff-stat', 'data-kind': 'del' }, `−${countKind('del')}`),
                ),
                renderDiff(diffText, k),
              )
            : null,
        ),
      )
    }))
  }

  // ── F5: checkpoint resume ──────────────────────────────────────────────
  const renderCheckpoint = () => {
    const cp = manifest.checkpoint
    if (!cp) {
      return React.createElement('div', { className: 'iterate-obs-empty' },
        diskEmptyStateText(toolCalledInSession(session, 'iterate_transcript'), t('断点'), getLang()),
      )
    }
    // Gap #10: `resume` accepts ONLY `operation` — `mode` / `round` /
    // `maxRounds` are save-side inputs and `maxRounds: null` was an
    // invalid-integer field on a positive-integer schema.
    const resumeText = buildCheckpointResumeInstruction()
    // Clearing a stale checkpoint after an interrupted run — iterate_checkpoint
    // exposes `clear`, but before this button it was only reachable by typing
    // the command manually (an interrupted run otherwise shows a permanent
    // "可恢复" chip with no companion reset action).
    const clearText = buildCheckpointClearInstruction()
    const item = (label: string, value: unknown) =>
      React.createElement('span', { className: 'iterate-obs-chip' }, `${label} ${String(value ?? '?')}`)
    return React.createElement('div', { className: 'iterate-obs-block' },
      React.createElement('div', { className: 'iterate-obs-block-head' },
        React.createElement('b', {}, t('断点')),
        React.createElement('span', { className: 'iterate-obs-head-meta' }, String(cp.updatedAt || '')),
      ),
      React.createElement('div', { className: 'iterate-obs-block-body' },
        React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8 } },
          item('mode', cp.mode || 'normal'),
          item('round', cp.round),
          item('maxRounds', cp.maxRounds),
          item('fixed', cp.fixedCount),
          item('resume', cp.resumeCount),
        ),
        React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 4 } },
          React.createElement('button', {
            className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === 'cp-resume' ? '' : undefined,
            onClick: () => copyInstruction('cp-resume', resumeText),
            title: t('复制 iterate_checkpoint resume 指令文本（加载断点并计数一次恢复）'),
          }, copiedKey === 'cp-resume' ? t('已复制') : t('复制恢复指令')),
          React.createElement('button', {
            className: 'iterate-btn', 'data-danger': '', 'data-copied': copiedKey === 'cp-clear' ? '' : undefined,
            onClick: () => copyInstruction('cp-clear', clearText),
            title: t('复制 iterate_checkpoint clear 指令文本（清除当前断点，供重新开始）'),
          }, copiedKey === 'cp-clear' ? t('已复制') : t('清除断点')),
        ),
      ),
    )
  }

  // ── F6: run console (status / approval / nudge draft) ──────────────────
  const renderConsole = () => {
    const approval = manifest.approval || { policy: 'ask' }
    const policyLabelMap: Record<string, string> = { ask: t('询问用户'), deny: t('拒绝'), allow: t('直接执行') }
    const policyLabel = policyLabelMap[String(approval.policy || 'ask')] || String(approval.policy || 'ask')
    const nudge = manifest.nudge || null
    const present = Boolean(nudge && nudge.text)
    const activeNudgeText = nudge && nudge.text ? nudge.text : ''
    const nudgeInstruction = tf(`请调用 \`iterate_transcript\` 写入 nudge 指令：\n\n\`\`\`json\n{a0}\n\`\`\``, { a0: JSON.stringify({ operation: 'nudge', text: nudgeText }, null, 2) })
    // Clearing the PERSISTED nudge (as opposed to the draft) requires
    // text:null. Copied as a paste-able instruction, mirroring the panel's
    // copy-to-command pattern — it cannot be cleared from the client directly.
    const activeClearInstruction = tf(`请调用 \`iterate_transcript\` 清除当前 nudge：\n\n\`\`\`json\n{a0}\n\`\`\``, { a0: JSON.stringify({ operation: 'nudge', text: null }, null, 2) })
    // Gap #6: per-round validation rows (command / exitCode / allowed) live on
    // the manifest; when the run stopped on a validation failure the failing
    // command is called out explicitly instead of being buried in a list.
    const validations = Array.isArray(manifest.validations) ? manifest.validations : []
    const abortedByValidation = String(manifest.stoppedReason || '') === 'aborted_by_validation'
    const validationRows = validations.map((v, i) => {
      const allowed = v.allowed === true
      const failed = !allowed
      const highlight = failed && abortedByValidation
      const exit = typeof v.exitCode === 'number' ? `exit ${v.exitCode}` : 'exit —'
      const command = String(v.command || '')
      // v3.20: stdout/stderr of the latest run of this command, scanned out of
      // the session stream. Before this the console showed only an exit code,
      // forcing a terminal rerun to learn WHY a command failed.
      const output = command && Object.hasOwn(validationOutputs, command) ? validationOutputs[command] : null
      const rowKey = `val-${i}`
      const outputOpen = openOutputs.has(rowKey)
      const outputText = output
        ? [
            output.stdout ? `[stdout]\n${output.stdout}` : '',
            output.stderr ? `[stderr]\n${output.stderr}` : '',
          ].filter(Boolean).join('\n')
        : ''
      return React.createElement('div', { key: rowKey, className: 'iterate-val-item' },
        React.createElement('div', {
          className: 'iterate-obs-row',
          'data-status': allowed ? 'pass' : 'fail',
          'data-highlight': highlight ? '' : undefined,
          title: v.rejectReason ? String(v.rejectReason) : undefined,
        },
          React.createElement('span', { className: 'iterate-obs-head-meta' }, `Round ${typeof v.round === 'number' ? v.round : '?'}`),
          React.createElement('code', { className: 'iterate-obs-mono' }, command),
          React.createElement('span', { className: 'iterate-obs-chip', 'data-status': allowed ? 'pass' : 'fail' },
            allowed ? t('通过') : t('失败'),
          ),
          React.createElement('span', { className: 'iterate-obs-head-meta' }, exit),
          highlight ? React.createElement('span', { className: 'iterate-obs-chip', 'data-status': 'fail' }, t('导致中止')) : null,
          outputText
            ? React.createElement('button', {
                className: 'iterate-btn',
                'aria-expanded': outputOpen,
                onClick: () => toggleInSet(setOpenOutputs, rowKey),
                title: t('展开/收起该命令的 stdout / stderr'),
              }, outputOpen ? t('收起输出') : t('查看输出'))
            : React.createElement('span', {
                className: 'iterate-obs-head-meta',
                title: t('本会话还没有该命令的输出（跑一次 iterate_validate 即可回填）'),
              }, t('无输出')),
        ),
        outputOpen && output
          ? React.createElement('div', { className: 'iterate-obs-output', 'data-iterate': 'validation-output' },
              React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 4 } },
                output.exitCode === null
                  ? React.createElement('span', { className: 'iterate-obs-chip' }, 'exit —')
                  : React.createElement('span', {
                      className: 'iterate-obs-chip',
                      'data-status': output.exitCode === 0 ? 'pass' : 'fail',
                    }, `exit ${output.exitCode}`),
                output.durationMs > 0
                  ? React.createElement('span', { className: 'iterate-obs-chip' }, `${output.durationMs}ms`)
                  : null,
                output.timedOut ? React.createElement('span', { className: 'iterate-obs-chip', 'data-status': 'fail' }, t('超时')) : null,
                output.canceled ? React.createElement('span', { className: 'iterate-obs-chip', 'data-status': 'fail' }, t('已取消')) : null,
                output.truncated ? React.createElement('span', { className: 'iterate-obs-chip', 'data-status': 'fail' }, t('输出被截断')) : null,
                output.rejectReason
                  ? React.createElement('span', { className: 'iterate-obs-head-meta' }, output.rejectReason)
                  : null,
                outputText
                  ? React.createElement('button', {
                      className: 'iterate-btn', 'data-copied': copiedKey === `${rowKey}-out` ? '' : undefined,
                      onClick: () => copyInstruction(`${rowKey}-out`, outputText),
                      title: t('复制该命令的完整输出（可粘贴进 PR / issue）'),
                    }, copiedKey === `${rowKey}-out` ? t('已复制') : t('复制输出'))
                  : null,
              ),
              outputText
                ? React.createElement('pre', { className: 'iterate-diff', 'data-iterate': 'output-body' }, outputText)
                : React.createElement('div', { className: 'iterate-obs-empty' }, t('该命令没有产生输出')),
            )
          : null,
      )
    })
    const outputsAvailable = validations.filter((v) => {
      const cmd = String(v.command || '')
      return cmd && Object.hasOwn(validationOutputs, cmd)
    }).length
    const validationsBlock = React.createElement('div', { className: 'iterate-obs-block', style: { marginTop: 8 } },
      React.createElement('div', { className: 'iterate-obs-block-head' },
        React.createElement('span', {}, t('验证结果')),
        validations.length === 0
          ? React.createElement('span', { className: 'iterate-obs-head-meta' }, t('本轮尚无验证记录'))
          : React.createElement('span', { className: 'iterate-obs-head-meta' }, tf(`{a0} 条命令`, { a0: validations.length })),
        outputsAvailable > 0
          ? React.createElement('span', { className: 'iterate-obs-chip' }, tf(`{a0} 条可查看输出`, { a0: outputsAvailable }))
          : null,
        abortedByValidation
          ? React.createElement('span', { className: 'iterate-obs-badge', 'data-status': 'fail' }, t('因验证失败中止'))
          : null,
      ),
      React.createElement('div', { className: 'iterate-obs-block-body' },
        validations.length === 0
          ? React.createElement('div', { className: 'iterate-obs-empty' },
              t('尚未拉取验证结果：数据在磁盘 transcript 里，点「拉取磁盘快照」复制指令发回会话即可回填。'),
            )
          : React.createElement(React.Fragment, null, ...validationRows),
      ),
    )
    return React.createElement('div', { className: 'iterate-obs-block' },
      React.createElement('div', { className: 'iterate-obs-block-head' },
        React.createElement('span', {}, t('运行控制台')),
        React.createElement('span', { className: 'iterate-obs-badge', 'data-live': live ? '' : undefined }, runStatusText(live, manifest)),
        React.createElement('span', { className: 'iterate-obs-head-meta' }, tf(`批准策略：{a0}`, { a0: policyLabel })),
      ),
      React.createElement('div', { className: 'iterate-obs-block-body' },
        present
          ? React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 6 } },
              React.createElement('b', {}, t('当前 nudge')),
              React.createElement('span', { className: 'iterate-obs-msg' }, activeNudgeText),
              React.createElement('button', {
                className: 'iterate-btn', 'data-copied': copiedKey === 'nudge-clear' ? '' : undefined,
                onClick: () => copyInstruction('nudge-clear', activeClearInstruction),
                title: t('复制清除 nudge 指令（写 text:null），在运行控制台提示清除已持久化的 nudge'),
              }, copiedKey === 'nudge-clear' ? t('已复制清除指令') : t('复制清除指令')),
            )
          : null,
        React.createElement('textarea', {
          className: 'iterate-obs-input iterate-obs-mono',
          rows: 3,
          placeholder: t('起草一条 nudge 方向指令…'),
          value: nudgeText,
          'aria-label': t('nudge 草稿'),
          onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => setNudgeText(e.target.value),
        }),
        React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 6 } },
          React.createElement('button', {
            className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === 'nudge' ? '' : undefined,
            disabled: !nudgeText,
            onClick: () => copyInstruction('nudge', nudgeInstruction),
            title: t('复制 iterate_transcript nudge 指令文本'),
          }, copiedKey === 'nudge' ? t('已复制') : t('复制 nudge 指令')),
        ),
        validationsBlock,
      ),
    )
  }

  // ── F7: decision timeline (type/round filter + search, newest first) ────
  const renderTimeline = () => {
    const entries = manifest.timeline || []
    if (entries.length === 0) {
      return React.createElement('div', { className: 'iterate-obs-empty' }, t('暂无时间线条目'))
    }
    const types = Array.from(new Set(entries.map((t) => String(t.type || 'unknown')).filter(Boolean))).sort()
    const rounds = Array.from(
      new Set(entries.map((t) => (typeof t.round === 'number' ? String(t.round) : '')).filter(Boolean)),
    ).sort((a, b) => Number(a) - Number(b))
    const filtered = filterTimelineEntries(entries, {
      type: timelineType,
      round: timelineRound,
      search: timelineSearch,
    })
    const filterActive = Boolean(timelineType || timelineRound || timelineSearch.trim())
    const clearTimelineFilter = () => {
      setTimelineType('')
      setTimelineRound('')
      setTimelineSearch('')
    }
    // filterTimelineEntries already returns entries newest-first.
    const sorted = filtered.slice()
    const rows = sorted.map((t, i) => {
      const k = `f7-${i}`
      let dataText = ''
      if (t.data && typeof t.data === 'object') {
        try { dataText = JSON.stringify(t.data) } catch { dataText = String(t.data) }
      }
      return React.createElement('div', { key: k, className: 'iterate-obs-row', style: { flexDirection: 'column', alignItems: 'flex-start' } },
        React.createElement('div', { className: 'iterate-obs-bar', style: { width: '100%' } },
          React.createElement('span', { className: 'iterate-obs-chip' }, String(t.type || '?')),
          React.createElement('span', { className: 'iterate-obs-head-meta' },
            `${typeof t.round === 'number' ? `Round ${t.round} · ` : ''}${String(t.timestamp || '')}`,
          ),
        ),
        dataText ? React.createElement('div', { className: 'iterate-obs-code' }, dataText) : null,
      )
    })
    const filterBar = React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8 } },
      React.createElement('b', {}, t('时间线')),
      React.createElement('select', {
        className: 'iterate-filter-select',
        value: timelineType,
        'aria-label': t('按时间线类型筛选'),
        onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setTimelineType(e.target.value),
      },
        React.createElement('option', { value: '' }, t('全部类型')),
        ...types.map((t) => React.createElement('option', { key: t, value: t }, t)),
      ),
      React.createElement('select', {
        className: 'iterate-filter-select',
        value: timelineRound,
        'aria-label': t('按轮次筛选'),
        onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setTimelineRound(e.target.value),
      },
        React.createElement('option', { value: '' }, t('全部轮次')),
        ...rounds.map((r) => React.createElement('option', { key: r, value: r }, `Round ${r}`)),
      ),
      React.createElement('input', {
        className: 'iterate-filter-search',
        type: 'search',
        placeholder: t('搜索时间线…'),
        'aria-label': t('搜索时间线'),
        value: timelineSearch,
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => setTimelineSearch(e.target.value),
      }),
      filterActive
        ? React.createElement('button', {
            className: 'iterate-filter-clear',
            onClick: clearTimelineFilter,
            title: t('清除全部筛选'),
          }, t('清除'))
        : null,
      React.createElement('span', { className: 'iterate-filter-count' }, `${filtered.length}/${entries.length}`),
    )
    if (rows.length === 0) {
      return React.createElement('div', {},
        filterBar,
        React.createElement('div', { className: 'iterate-obs-empty' }, t('无匹配的时间线条目')),
      )
    }
    return React.createElement('div', {}, filterBar, ...rows)
  }

  // ── F8: Quality Gate ──────────────────────────────────────────────────────
  // v3.1+ renders the latest iterate_quality_gate snapshot found in the
  // session (dimension convergence, verification pass rate, overall PASS/FAIL);
  // falls back to copy-able query instructions when no snapshot exists yet.
  const renderQualityGate = () => {
    // Gap #10: the query instruction now carries explicit JSON args, matching
    // the rest of the panel's copy-to-command payloads (the model no longer
    // has to infer `operation`).
    const gateInstruction = buildQualityGateQueryInstruction()
    // Reset a stale FAIL certificate before a fresh iteration — the tool's
    // `clear` operation existed since v3.5.1 but had no client entry point.
    const gateClearInstruction = buildQualityGateClearInstruction()
    // v3.17: one-click recompute. The gate's `compute` payload needs a
    // hand-shaped `findingsByRound` convergence series that a human cannot
    // type by hand — this derives it from the session manifest the panel is
    // already rendering, so the recompute can never disagree with the view.
    const computeInput = deriveQualityGateComputeInput(
      manifest as unknown as Record<string, unknown> | null | undefined,
      qualityGate as unknown as Record<string, unknown> | null | undefined,
    )
    const computeInstruction = buildQualityGateComputeInstruction(computeInput)
    const hasComputeData =
      computeInput.dimensions.length > 0 ||
      computeInput.findings.length > 0 ||
      computeInput.validationResults.length > 0
    const gate = qualityGate
    const dims = gate && gate.dimensions ? gate.dimensions : []
    const hasGate = gate !== null && Boolean(gate.overallStatus || gate.overallScore != null || dims.length > 0)
    const status = gate && gate.overallStatus ? String(gate.overallStatus) : 'pending'
    const statusLabel = status === 'pass' ? 'PASS' : status === 'fail' ? 'FAIL' : 'PENDING'
    const num = (v: number | undefined) => Number(v != null ? v : 0)
    const pulled = toolCalledInSession(session, 'iterate_quality_gate')

    const headerBar = React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8 } },
      React.createElement('b', {}, t('质量门禁')),
      React.createElement('button', {
        className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === 'qgate' ? '' : undefined,
        onClick: () => copyInstruction('qgate', gateInstruction),
        title: t('复制 iterate_quality_gate 查询指令（含 JSON 参数）'),
      }, copiedKey === 'qgate' ? t('已复制') : t('查询门禁')),
      React.createElement('button', {
        className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === 'qgate-compute' ? '' : undefined,
        disabled: !hasComputeData,
        onClick: () => copyInstruction('qgate-compute', computeInstruction),
        title: hasComputeData
          ? t('复制 iterate_quality_gate compute 指令：从当前会话推导维度/发现/验证结果，一键重算并持久化门禁证书')
          : t('当前会话没有可重算的门禁数据（需先有审查/验证结果）'),
      }, copiedKey === 'qgate-compute' ? t('已复制') : t('重算门禁')),
      React.createElement('button', {
        className: 'iterate-btn', 'data-danger': '', 'data-copied': copiedKey === 'qgate-clear' ? '' : undefined,
        onClick: () => copyInstruction('qgate-clear', gateClearInstruction),
        title: t('复制 iterate_quality_gate clear 指令文本（重置陈旧的 FAIL 证书）'),
      }, copiedKey === 'qgate-clear' ? t('已复制') : t('清除门禁')),
      // Gap #4: the browser cannot read `.iterate/` directly — one click
      // copies the pull instruction that makes the model echo it into the stream.
      React.createElement('button', {
        className: 'iterate-btn', 'data-copied': copiedKey === 'disk-snapshot' ? '' : undefined,
        onClick: () => copyInstruction('disk-snapshot', pullInstruction),
        title: t('复制拉取磁盘快照指令：让模型回显 .iterate/ 下的门禁、经验、防御事件与 transcript'),
      }, copiedKey === 'disk-snapshot' ? t('已复制') : t('拉取磁盘快照')),
    )

    if (!hasGate) {
      return React.createElement('div', {},
        headerBar,
        React.createElement('div', { className: 'iterate-obs-block' },
          React.createElement('div', { className: 'iterate-obs-block-head' },
            React.createElement('span', {}, t('质量门禁视图')),
            React.createElement('span', { className: 'iterate-obs-badge' }, 'v3.0'),
          ),
          React.createElement('div', { className: 'iterate-obs-block-body' },
            React.createElement('div', { className: 'iterate-obs-msg' },
              // Gap #4: distinguish "we pulled it and it is empty" from "we
              // never asked the model to read the disk".
              diskEmptyStateText(pulled, t('质量门禁证书'), getLang()),
            ),
            React.createElement('div', { className: 'iterate-obs-msg', style: { marginTop: 6 } },
              t('质量门禁显示各维度收敛度、验证通过率和整体 PASS/FAIL 状态。'),
            ),
            React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 8 } },
              React.createElement('button', {
                className: 'iterate-btn', 'data-copied': copiedKey === 'qgate-instr' ? '' : undefined,
                onClick: () => copyInstruction('qgate-instr', gateInstruction),
                title: t('复制查询指令'),
              }, copiedKey === 'qgate-instr' ? t('已复制') : t('复制查询指令')),
              React.createElement('button', {
                className: 'iterate-btn', 'data-copied': copiedKey === 'disk-snapshot-2' ? '' : undefined,
                onClick: () => copyInstruction('disk-snapshot-2', pullInstruction),
                title: t('复制拉取磁盘快照指令'),
              }, copiedKey === 'disk-snapshot-2' ? t('已复制') : t('拉取磁盘快照')),
            ),
          ),
        ),
      )
    }

    return React.createElement('div', {},
      headerBar,
      React.createElement('div', { className: 'iterate-obs-block' },
        React.createElement('div', { className: 'iterate-obs-block-head' },
          React.createElement('span', { className: 'iterate-gate', 'data-status': status }, statusLabel),
          React.createElement('span', { className: 'iterate-obs-head-meta' },
            tf(`整体评分 {a0} · 验证 {a1}/{a2} · 通过率 {a3}%`, { a0: num(gate && gate.overallScore), a1: num(gate && gate.passedChecks), a2: num(gate && gate.totalChecks), a3: num(gate && gate.verificationPassRate) }),
          ),
        ),
        React.createElement('div', { className: 'iterate-obs-block-body' },
          dims.length > 0
            ? React.createElement('div', { className: 'iterate-obs-bar', style: { flexWrap: 'wrap', gap: 6 } },
                ...dims.map((d, i) =>
                  React.createElement('span', { key: `gdim-${i}`, className: 'iterate-obs-chip' },
                    tf(`{a0} · 收敛 {a1}% · 评分 {a2}`, { a0: String(d.dimension || '?'), a1: num(d.convergenceRate), a2: num(d.score) }),
                  ),
                ),
              )
            : null,
          React.createElement('div', { className: 'iterate-obs-bar', style: { flexWrap: 'wrap' } },
            ...dims.map((d, i) => {
              const fill = Math.min(100, Math.max(0, num(d.score)))
              return React.createElement('div', { key: `gbar-${i}`, className: 'iterate-dim-score' },
                React.createElement('span', {}, String(d.dimension || '?')),
                React.createElement('div', { className: 'iterate-dim-score-bar' },
                  React.createElement('div', {
                    className: 'iterate-dim-score-fill',
                    'data-status': String(d.status || 'warn'),
                    style: { width: `${fill}%` },
                  }),
                ),
                React.createElement('span', {}, tf(`评分 {a0} · 发现 {a1} · 已修复 {a2}`, { a0: num(d.score), a1: num(d.findingsCount), a2: num(d.fixedCount) })),
              )
            }),
          ),
          gate && gate.failReason
            ? React.createElement('div', { className: 'iterate-obs-msg', style: { marginTop: 6 } }, tf(`失败原因：{a0}`, { a0: String(gate.failReason) }))
            : null,
        ),
      ),
    )
  }

  // ── F9: Experience Bank ────────────────────────────────────────────────────
  // v3.1+ renders experience entries scanned from the session plus a
  // client-side keyword filter; the copy buttons still reach the back end
  // (list all / search / adopt one entry).
  const renderExperienceBank = () => {
    const expInstruction = expSearch
      ? tf(`请调用 \`iterate_experience\` 搜索经验：\n\n\`\`\`json\n{a0}\n\`\`\``, { a0: JSON.stringify({ operation: 'search', query: expSearch }, null, 2) })
      : buildExperienceListInstruction()

    const expEntries = experienceBank && experienceBank.entries ? experienceBank.entries : []
    const query = expSearch.trim().toLowerCase()
    const visible = query
      ? expEntries.filter((e) =>
          [e.pattern, e.description, e.id, e.dimension, e.severity, ...(e.tags || [])]
            .filter(Boolean)
            .some((t) => String(t).toLowerCase().includes(query)),
        )
      : expEntries
    const pulled = toolCalledInSession(session, 'iterate_experience')
    // v3.25: match the bank against the current transcript findings. Disabled
    // when the session carries none, with a title explaining why instead of
    // copying an instruction that could only send an empty array.
    const matchFindings = manifest && Array.isArray(manifest.findings) ? manifest.findings : []
    const matchInstruction = buildExperienceMatchInstruction(matchFindings)
    const matchResult = experienceMatch
    const matchRows = (matchResult && Array.isArray(matchResult.matches) ? matchResult.matches : []).map((m, i) => {
      const entry = m.entry || {}
      const score = typeof m.score === 'number' && Number.isFinite(m.score) ? Math.round(m.score) : 0
      const reasons = (m.reasons || []).filter((r) => typeof r === 'string' && r.length > 0)
      const adoptInstruction = tf(`请调用 \`iterate_experience\` 采纳经验并应用已验证修法：\n\n\`\`\`json\n{a0}\n\`\`\``, { a0: JSON.stringify({ operation: 'get', id: entry.id }, null, 2) })
      return React.createElement('div', { key: `exp-match-${i}`, className: 'iterate-obs-block' },
        React.createElement('div', { className: 'iterate-obs-block-head' },
          React.createElement('span', { className: 'iterate-obs-chip', 'data-status': score >= 70 ? 'pass' : undefined }, tf(`评分 {a0}`, { a0: score })),
          React.createElement('span', { className: 'iterate-obs-chip' }, tf(`发现 #{a0}`, { a0: typeof m.findingIndex === 'number' ? m.findingIndex : i })),
          React.createElement('span', {}, String(entry.pattern || entry.id || '?')),
          React.createElement('span', { className: 'iterate-exp-hit' }, tf(`命中 {a0} 次`, { a0: entry.hitCount ?? 0 })),
        ),
        React.createElement('div', { className: 'iterate-obs-block-body' },
          reasons.length > 0
            ? React.createElement('div', { className: 'iterate-obs-msg' }, tf(`理由：{a0}`, { a0: reasons.join(' · ') }))
            : null,
          React.createElement('div', { className: 'iterate-obs-msg' }, String(entry.description || '')),
          React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 6 } },
            entry.verifiedFix
              ? React.createElement('button', {
                  className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === `exp-match-adopt-${i}` ? '' : undefined,
                  onClick: () => copyInstruction(`exp-match-adopt-${i}`, adoptInstruction),
                  title: t('复制采纳指令（查询该经验并应用到当前上下文）'),
                }, copiedKey === `exp-match-adopt-${i}` ? t('已复制') : t('采纳'))
              : null,
          ),
        ),
      )
    })
    const matchSection = matchResult
      ? React.createElement('div', { style: { marginBottom: 10 } },
          React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 6 } },
            React.createElement('b', {}, t('匹配结果')),
            React.createElement('span', { className: 'iterate-obs-head-meta' },
              tf(`{a0} 条（比较 {a1} 条经验、{a2} 个发现）`, {
                a0: matchRows.length,
                a1: typeof matchResult.considered === 'number' ? matchResult.considered : 0,
                a2: typeof matchResult.findings === 'number' ? matchResult.findings : 0,
              }),
            ),
          ),
          matchRows.length > 0
            ? React.createElement('div', {}, ...matchRows)
            : React.createElement('div', { className: 'iterate-obs-empty' },
                tf(`未匹配到相似的历史经验（已比较 {a0} 条经验、{a1} 个发现）。`, {
                  a0: typeof matchResult.considered === 'number' ? matchResult.considered : 0,
                  a1: typeof matchResult.findings === 'number' ? matchResult.findings : 0,
                }),
              ),
        )
      : null

    const resultRows = visible.map((e, i) => {
      const adoptInstruction = tf(`请调用 \`iterate_experience\` 采纳经验并应用已验证修法：\n\n\`\`\`json\n{a0}\n\`\`\``, { a0: JSON.stringify({ operation: 'get', id: e.id }, null, 2) })
      return React.createElement('div', { key: `exp-${i}`, className: 'iterate-obs-block' },
        React.createElement('div', { className: 'iterate-obs-block-head' },
          React.createElement('span', { className: 'iterate-obs-chip' }, String(e.dimension || '')),
          React.createElement('span', {}, String(e.pattern || '?')),
          React.createElement('span', { className: 'iterate-exp-hit' }, tf(`命中 {a0} 次`, { a0: e.hitCount ?? 0 })),
        ),
        React.createElement('div', { className: 'iterate-obs-block-body' },
          React.createElement('div', { className: 'iterate-obs-msg' }, String(e.description || '')),
          React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 6 } },
            e.verifiedFix
              ? React.createElement('button', {
                  className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === `exp-adopt-${i}` ? '' : undefined,
                  onClick: () => copyInstruction(`exp-adopt-${i}`, adoptInstruction),
                  title: t('复制采纳指令（查询该经验并应用到当前上下文）'),
                }, copiedKey === `exp-adopt-${i}` ? t('已复制') : t('采纳'))
              : null,
          ),
        ),
      )
    })

    return React.createElement('div', {},
      React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8 } },
        React.createElement('b', {}, t('经验银行')),
        React.createElement('span', { className: 'iterate-obs-head-meta' }, tf(`会话内 {a0} 条`, { a0: expEntries.length })),
        React.createElement('button', {
          className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === 'exp-list' ? '' : undefined,
          onClick: () => copyInstruction('exp-list', buildExperienceListInstruction()),
          title: t('复制列出经验指令（含 JSON 参数）'),
        }, copiedKey === 'exp-list' ? t('已复制') : t('列出经验')),
        React.createElement('button', {
          className: 'iterate-btn', 'data-copied': copiedKey === 'exp-match' ? '' : undefined,
          disabled: matchFindings.length === 0,
          onClick: () => copyInstruction('exp-match', matchInstruction),
          title: matchFindings.length === 0
            ? t('当前 transcript 没有可匹配的发现')
            : t('复制匹配指令：把当前评审发现与经验库历史经验逐条比对评分'),
        }, copiedKey === 'exp-match' ? t('已复制') : t('匹配当前发现')),
        React.createElement('button', {
          className: 'iterate-btn', 'data-copied': copiedKey === 'exp-snapshot' ? '' : undefined,
          onClick: () => copyInstruction('exp-snapshot', pullInstruction),
          title: t('复制拉取磁盘快照指令：把 .iterate/ 下的经验银行等产物回显进会话'),
        }, copiedKey === 'exp-snapshot' ? t('已复制') : t('拉取磁盘快照')),
      ),
      React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8 } },
        React.createElement('input', {
          className: 'iterate-filter-search',
          type: 'search',
          placeholder: t('搜索经验模式…'),
          'aria-label': t('搜索经验'),
          value: expSearch,
          onChange: (e: React.ChangeEvent<HTMLInputElement>) => setExpSearch(e.target.value),
        }),
        React.createElement('button', {
          className: 'iterate-btn', 'data-copied': copiedKey === 'exp-search' ? '' : undefined,
          disabled: !expSearch,
          onClick: () => copyInstruction('exp-search', expInstruction),
          title: t('复制搜索指令'),
        }, copiedKey === 'exp-search' ? t('已复制') : t('搜索')),
      ),
      matchSection,
      resultRows.length > 0
        ? React.createElement('div', {}, ...resultRows)
        : expEntries.length > 0
          ? React.createElement('div', { className: 'iterate-obs-empty' }, t('没有匹配「') + expSearch + t('」的经验'))
          : React.createElement('div', {},
              // Gap #4: separate "pulled and empty" from "never pulled".
              React.createElement('div', { className: 'iterate-obs-empty' }, diskEmptyStateText(pulled, t('经验银行'), getLang())),
              React.createElement('div', { className: 'iterate-obs-empty' }, t('也可点「列出经验」查询磁盘上的全部历史经验。')),
            ),
    )
  }

  // ── F10: Defense Events ────────────────────────────────────────────────────
  // v3.1+ renders defense events + type counts scanned from the session
  // (precondition failures, rollbacks, invariant violations, assumption
  // falsifications); copy buttons reach the back end for the full history.
  const renderDefenseEvents = () => {
    const defenseInstruction = defenseFilter
      ? tf(`请调用 \`iterate_defense_events\` 查询防御事件：\n\n\`\`\`json\n{a0}\n\`\`\``, { a0: JSON.stringify({ operation: 'list', type: defenseFilter || undefined }, null, 2) })
      : buildDefenseEventsListInstruction()

    const typeOptions = [
      { value: '', label: t('全部类型') },
      { value: 'precondition_failed', label: t('前置校验失败') },
      { value: 'rollback', label: t('回滚') },
      { value: 'invariant_violated', label: t('不变量违反') },
      { value: 'assumption_falsified', label: t('假设被证伪') },
    ]
    const TYPE_LABEL: Record<string, string> = {
      precondition_failed: t('前置校验失败'),
      rollback: t('回滚'),
      invariant_violated: t('不变量违反'),
      assumption_falsified: t('假设被证伪'),
    }

    const counts = (defenseEvents && defenseEvents.counts) || {}
    const allEvents = defenseEvents && defenseEvents.events ? defenseEvents.events : []
    const totalCount = typeOptions.slice(1).reduce((acc, o) => acc + (counts[o.value] || 0), 0)
    const visibleEvents = defenseFilter
      ? allEvents.filter((e) => e.type === defenseFilter)
      : allEvents

    const headerBar = React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8 } },
      React.createElement('b', {}, t('防御事件')),
      React.createElement('span', { className: 'iterate-obs-head-meta' }, tf(`会话内 {a0} 条 / 累计 {a1}`, { a0: allEvents.length, a1: totalCount })),
      React.createElement('button', {
        className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === 'defense-list' ? '' : undefined,
        onClick: () => copyInstruction('defense-list', buildDefenseEventsListInstruction()),
        title: t('复制列出防御事件指令（含 JSON 参数）'),
      }, copiedKey === 'defense-list' ? t('已复制') : t('列出事件')),
      React.createElement('button', {
        className: 'iterate-btn', 'data-copied': copiedKey === 'defense-snapshot' ? '' : undefined,
        onClick: () => copyInstruction('defense-snapshot', pullInstruction),
        title: t('复制拉取磁盘快照指令：把 .iterate/ 下的防御事件流回显进会话'),
      }, copiedKey === 'defense-snapshot' ? t('已复制') : t('拉取磁盘快照')),
      React.createElement('button', {
        className: 'iterate-btn', 'data-copied': copiedKey === 'defense-counts' ? '' : undefined,
        onClick: () => copyInstruction('defense-counts', tf(`请调用 \`iterate_defense_events\` 查询事件统计：\n\n\`\`\`json\n{a0}\n\`\`\``, { a0: JSON.stringify({ operation: 'counts' }, null, 2) })),
        title: t('复制统计指令（含 JSON 参数）'),
      }, copiedKey === 'defense-counts' ? t('已复制') : t('统计')),
      React.createElement('button', {
        className: 'iterate-btn', 'data-danger': '', 'data-copied': copiedKey === 'defense-clear' ? '' : undefined,
        onClick: () => copyInstruction('defense-clear', tf(`请调用 \`iterate_defense_events\` 清除防御事件流：\n\n\`\`\`json\n{a0}\n\`\`\``, { a0: JSON.stringify({ operation: 'clear' }, null, 2) })),
        title: t('复制 iterate_defense_events clear 指令文本（重置陈旧事件流）'),
      }, copiedKey === 'defense-clear' ? t('已复制') : t('清除事件')),
    )

    if (allEvents.length === 0 && totalCount === 0) {
      return React.createElement('div', {},
        headerBar,
        React.createElement('div', { className: 'iterate-obs-block' },
          React.createElement('div', { className: 'iterate-obs-block-head' },
            React.createElement('span', {}, t('防御事件流')),
            React.createElement('span', { className: 'iterate-obs-badge' }, 'v3.0'),
          ),
          React.createElement('div', { className: 'iterate-obs-block-body' },
            React.createElement('div', { className: 'iterate-obs-msg' },
              diskEmptyStateText(toolCalledInSession(session, 'iterate_defense_events'), t('防御事件流'), getLang()),
            ),
            React.createElement('div', { className: 'iterate-obs-msg', style: { marginTop: 6 } },
              t('防御事件包括：前置校验失败、回滚、不变量违反、假设被证伪。'),
            ),
            React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 8 } },
              React.createElement('button', {
                className: 'iterate-btn', 'data-copied': copiedKey === 'defense-instr' ? '' : undefined,
                onClick: () => copyInstruction('defense-instr', defenseInstruction),
                title: t('复制查询指令'),
              }, copiedKey === 'defense-instr' ? t('已复制') : t('复制查询指令')),
            ),
          ),
        ),
      )
    }

    const filterBar = React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8 } },
      React.createElement('select', {
        className: 'iterate-filter-select',
        value: defenseFilter,
        'aria-label': t('按事件类型筛选'),
        onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setDefenseFilter(e.target.value),
      },
        ...typeOptions.map((opt) => React.createElement('option', { key: opt.value, value: opt.value }, opt.label)),
      ),
      defenseFilter
        ? React.createElement('button', {
            className: 'iterate-filter-clear',
            onClick: () => setDefenseFilter(''),
            title: t('清除类型筛选'),
          }, t('清除'))
        : null,
    )

    let eventRows: React.ReactNode[] = []
    if (visibleEvents.length > 0) {
      eventRows = visibleEvents.map((e, i) => {
        const type = String(e.type || 'unknown')
        const loc = `${String(e.file || '?')}${typeof e.line === 'number' && e.line > 0 ? `:${e.line}` : ''}`
        return React.createElement('div', { key: `def-${i}`, className: 'iterate-obs-block' },
          React.createElement('div', { className: 'iterate-obs-block-head' },
            React.createElement('span', { className: 'iterate-defense-badge', 'data-type': type }, TYPE_LABEL[type] || type),
            typeof e.round === 'number'
              ? React.createElement('span', { className: 'iterate-obs-head-meta' }, `Round ${e.round}`)
              : null,
            React.createElement('span', { className: 'iterate-obs-head-meta' }, loc),
          ),
          React.createElement('div', { className: 'iterate-obs-block-body' },
            React.createElement('div', { className: 'iterate-obs-msg' }, String(e.description || '')),
            e.defense
              ? React.createElement('div', { className: 'iterate-obs-msg', style: { marginTop: 4 } }, tf(`防线：{a0}`, { a0: String(e.defense) }))
              : null,
          ),
        )
      })
    }

    return React.createElement('div', {},
      headerBar,
      filterBar,
      React.createElement('div', { className: 'iterate-obs-bar', style: { flexWrap: 'wrap', gap: 6, marginBottom: 8 } },
        ...typeOptions.slice(1).map((opt) =>
          React.createElement('span', { key: `cnt-${opt.value}`, className: 'iterate-defense-badge', 'data-type': opt.value },
            `${opt.label} ${counts[opt.value] || 0}`,
          ),
        ),
      ),
      eventRows.length > 0
        ? React.createElement('div', {}, ...eventRows)
        : React.createElement('div', { className: 'iterate-obs-empty' }, t('没有匹配该类型的防御事件')),
    )
  }

  // ── F11: Preflight readiness ──────────────────────────────────────────────
  // v3.12: renders the latest iterate_preflight checklist scanned from the
  // session stream. Each warn/fail row offers the exact fix instruction
  // (configure validation, clear a stale gate, resume an interrupted
  // checkpoint) so the environment is repaired BEFORE a round is spent on it.
  const renderPreflight = () => {
    const preflightInstruction = buildPreflightInstruction()
    const report = preflight
    const hasReport = report !== null && Array.isArray(report.checks)
    const ready = report !== null && report.ready === true
    const blocking = Number(report && report.blocking != null ? report.blocking : 0)
    const warnings = Number(report && report.warnings != null ? report.warnings : 0)
    const statusLabel = !hasReport ? t('待预检') : ready ? t('就绪') : t('未就绪')
    const statusTone = !hasReport ? 'pending' : ready ? 'pass' : 'fail'
    const headerBar = React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8 } },
      React.createElement('b', {}, t('开跑预检')),
      React.createElement('span', { className: 'iterate-gate', 'data-status': statusTone }, statusLabel),
      React.createElement('button', {
        className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === 'preflight' ? '' : undefined,
        onClick: () => copyInstruction('preflight', preflightInstruction),
        title: t('复制 iterate_preflight 预检指令（含 JSON 参数）'),
      }, copiedKey === 'preflight' ? t('已复制') : t('运行预检')),
    )

    if (!hasReport) {
      return React.createElement('div', {},
        headerBar,
        React.createElement('div', { className: 'iterate-obs-block' },
          React.createElement('div', { className: 'iterate-obs-block-head' },
            React.createElement('span', {}, t('开跑预检清单')),
            React.createElement('span', { className: 'iterate-obs-badge' }, 'v3.12'),
          ),
          React.createElement('div', { className: 'iterate-obs-block-body' },
            React.createElement('div', { className: 'iterate-obs-msg' },
              // Gap #4: separate "pulled and empty" from "never pulled".
              diskEmptyStateText(toolCalledInSession(session, 'iterate_preflight'), t('预检结果'), getLang()),
            ),
            React.createElement('div', { className: 'iterate-obs-msg', style: { marginTop: 6 } },
              t('开跑前先预检：确认验证命令、Git、工作区、陈旧门禁与中断断点都已就绪，避免开跑后才发现环境问题。'),
            ),
            React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 8 } },
              React.createElement('button', {
                className: 'iterate-btn', 'data-copied': copiedKey === 'preflight-instr' ? '' : undefined,
                onClick: () => copyInstruction('preflight-instr', preflightInstruction),
                title: t('复制预检指令'),
              }, copiedKey === 'preflight-instr' ? t('已复制') : t('复制预检指令')),
            ),
          ),
        ),
      )
    }

    // A tool-level failure (bad path, root refused) carries no usable checks —
    // surface the error instead of a misleading "ready, 0 blocking" summary.
    if (report && report.ok === false) {
      return React.createElement('div', {},
        headerBar,
        React.createElement('div', { className: 'iterate-obs-block' },
          React.createElement('div', { className: 'iterate-obs-block-head' },
            React.createElement('span', {}, t('开跑预检清单')),
            React.createElement('span', { className: 'iterate-obs-badge' }, 'v3.12'),
          ),
          React.createElement('div', { className: 'iterate-obs-block-body' },
            React.createElement('div', { className: 'iterate-obs-msg' },
              tf('预检失败：{a0}', { a0: String(report.error || '') }),
            ),
          ),
        ),
      )
    }

    // Localized label + detail per check id. Detail is structured facts from
    // the tool, so the panel — not the tool — owns the wording/language.
    const CHECK_META: Record<string, { label: string; detail: (d: Record<string, unknown>) => string }> = {
      validation: {
        label: t('验证命令'),
        detail: (d) => {
          const n = Number(d.commandCount ?? 0)
          if (n > 0) return tf('已配置 {a0} 条验证命令', { a0: n })
          const suggested = Array.isArray(d.suggestedCommands)
            ? d.suggestedCommands.map((c) => String(c)).filter((c) => c.length > 0)
            : []
          if (suggested.length > 0) {
            return tf('未配置 validation.commands（阻断项）—— 检测到 {a0} 项目，建议：{a1}', {
              a0: String(d.ecosystem || ''),
              a1: suggested.join(' · '),
            })
          }
          return t('未配置 validation.commands —— 本轮无法证明修复，属阻断项')
        },
      },
      git: {
        label: t('Git 仓库'),
        detail: (d) => (d.isRepo === true ? t('已检测到 Git 仓库') : t('不是 Git 仓库 —— changed-only 范围与 iterate_diff 需要它')),
      },
      'dirty-tree': {
        label: t('工作区'),
        detail: (d) => {
          const n = d.changedFiles
          if (n === null || n === undefined) return t('未提交改动：未知')
          const num = Number(n)
          return num > 0
            ? tf('{a0} 个未提交/未跟踪文件 —— 建议先 commit 或 stash', { a0: num })
            : t('工作区干净')
        },
      },
      'stale-gate': {
        label: t('陈旧门禁'),
        detail: (d) => {
          const s = d.overallStatus
          if (s === 'fail') return t('磁盘上残留 FAIL 质量门禁 —— 开新轮前先清除')
          return s ? tf('质量门禁：{a0}', { a0: String(s) }) : t('无持久化质量门禁')
        },
      },
      'interrupted-checkpoint': {
        label: t('中断断点'),
        detail: (d) => {
          if (d.interrupted === true) {
            const rc = Number(d.resumeCount ?? 0)
            return tf('存在中断断点（已恢复 {a0} 次）—— 恢复或清除后再开跑', { a0: rc })
          }
          return t('无中断断点')
        },
      },
    }

    // Repair action per check id; null = guidance only (no tool can fix it).
    const fixFor = (id: string, detail: Record<string, unknown>): { key: string; label: string; instruction: string } | null => {
      switch (id) {
        case 'validation': {
          const suggested = Array.isArray(detail.suggestedCommands)
            ? detail.suggestedCommands.map((c) => String(c)).filter((c) => c.length > 0)
            : []
          if (suggested.length > 0) {
            return {
              key: 'preflight-fix-validation',
              label: t('应用建议'),
              instruction: buildValidationApplyInstruction(suggested),
            }
          }
          return { key: 'preflight-fix-validation', label: t('配置验证命令'), instruction: buildConfigFieldInstruction('validation.commands') }
        }
        case 'stale-gate':
          return { key: 'preflight-fix-gate', label: t('清除门禁'), instruction: buildQualityGateClearInstruction() }
        case 'interrupted-checkpoint':
          return { key: 'preflight-fix-checkpoint', label: t('恢复断点'), instruction: buildCheckpointResumeInstruction() }
        default:
          return null
      }
    }

    const rows = (report.checks || []).map((c, i) => {
      const id = String(c.id || '')
      const status = String(c.status || 'warn')
      const meta = CHECK_META[id]
      const label = meta ? meta.label : id || '?'
      const detailText = meta ? meta.detail(c.detail || {}) : ''
      const fix = status !== 'pass' ? fixFor(id, c.detail || {}) : null
      return React.createElement('div', { key: `pf-${i}`, className: 'iterate-obs-row' },
        React.createElement('span', { className: 'iterate-gate', 'data-status': status }, status.toUpperCase()),
        React.createElement('b', {}, label),
        React.createElement('span', { className: 'iterate-obs-msg' }, detailText),
        fix
          ? React.createElement('button', {
              className: 'iterate-btn', 'data-copied': copiedKey === fix.key ? '' : undefined,
              onClick: () => copyInstruction(fix.key, fix.instruction),
              title: fix.instruction,
            }, copiedKey === fix.key ? t('已复制') : fix.label)
          : null,
      )
    })

    return React.createElement('div', {},
      headerBar,
      React.createElement('div', { className: 'iterate-obs-block' },
        React.createElement('div', { className: 'iterate-obs-block-head' },
          React.createElement('span', {}, t('开跑预检清单')),
          React.createElement('span', { className: 'iterate-obs-head-meta' },
            tf('阻断 {a0} · 警告 {a1}', { a0: blocking, a1: warnings }),
          ),
        ),
        React.createElement('div', { className: 'iterate-obs-block-body' },
          React.createElement('div', { className: 'iterate-obs-msg' }, t('预检只读，不会修改配置或文件。')),
          ...rows,
        ),
      ),
    )
  }

  // ── Live: real-time secondary-subagent activity stream (newest first) ─────
  const renderLive = () => {
    const liveEntries = manifest.live || []
    if (liveEntries.length === 0) {
      // Live entries only accumulate during an ACTIVE run. For a completed run
      // (or before any capture) this tab is empty — guide the user to the
      // populated summary tabs instead of leaving a dead-end "暂无实时活动" state.
      const hasThreads = (manifest.rounds || []).length > 0
      const hasFindings = (manifest.findings || []).length > 0
      if (hasThreads || hasFindings) {
        return React.createElement('div', { className: 'iterate-obs-empty' },
          React.createElement('div', {}, t('实时活动流仅在运行期间记录，当前已完成。')),
          React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 8 } },
            React.createElement('button', { className: 'iterate-btn', onClick: () => setTab('f1') }, t('查看审查线程')),
            React.createElement('button', { className: 'iterate-btn', onClick: () => setTab('f3') }, t('查看发现')),
          ),
        )
      }
      return React.createElement('div', { className: 'iterate-obs-empty' }, t('暂无实时活动'))
    }
    const types = Array.from(new Set(liveEntries.map((e) => String(e.type || 'unknown')).filter(Boolean))).sort()
    const filtered = filterLiveEntries(liveEntries, liveType)
    const rows = filtered.map((e, i) => {
      const type = String(e.type || 'unknown')
      // Module constants carry BOTH languages; resolve at render time so a
      // language switch repaints the badges.
      const meta = OBS_LIVE_META[type]
      const typeLabel = meta ? meta.label[getLang()] : String(e.type || '?')
      const typeColor = meta ? meta.color : OBS_LIVE_FALLBACK_COLOR
      const tool = String(e.tool || '')
      const target = String(e.target || '')
      const time = formatObsLiveTime(String(e.ts || ''))
      return React.createElement('div', { key: `live-${i}`, className: 'iterate-obs-row' },
        React.createElement('span', { className: 'iterate-obs-livebadge', style: { color: typeColor } }, typeLabel),
        tool
          ? React.createElement('span', { className: 'iterate-obs-chip' }, tool)
          : null,
        React.createElement('span', { className: 'iterate-obs-msg' }, target || '—'),
        React.createElement('span', { className: 'iterate-obs-head-meta' }, time),
      )
    })
    const filterBar = React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8 } },
      React.createElement('b', {}, t('实时活动')),
      React.createElement('select', {
        className: 'iterate-filter-select',
        value: liveType,
        'aria-label': t('按活动类型筛选'),
        onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setLiveType(e.target.value),
      },
        React.createElement('option', { value: '' }, t('全部活动')),
        ...types.map((t) => React.createElement('option', { key: t, value: t }, t)),
      ),
      liveType
        ? React.createElement('button', {
            className: 'iterate-filter-clear',
            onClick: () => setLiveType(''),
            title: t('清除类型筛选'),
          }, t('清除'))
        : null,
      React.createElement('span', { className: 'iterate-filter-count' }, `${filtered.length}/${liveEntries.length}`),
    )
    if (rows.length === 0) {
      return React.createElement('div', {},
        filterBar,
        React.createElement('div', { className: 'iterate-obs-empty' }, t('无匹配的实时活动')),
      )
    }
    return React.createElement('div', {}, filterBar, ...rows)
  }

  // ── F12: Cross-session quality trend ──────────────────────────────────────
  // v3.23: compares the latest archived session with the previous one. Before
  // this panel the observatory could only show ONE run (capture overwrote
  // `.iterate/transcript.json`), so a project could fall from gate 92 to 61
  // while still looking green. The archive (`iterate_trend`) fixes that; this
  // panel makes the comparison visible and paste-able.
  const renderSessionTrend = () => {
    const trendInstruction = buildTrendListInstruction()
    const recordInstruction = buildTrendRecordInstruction()
    const summary = trend
    const pulled = toolCalledInSession(session, 'iterate_trend')
    const signedText = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0')
    const regressionMetrics = new Set((summary ? summary.regressions : []).map((d) => d.metric))

    const headerBar = React.createElement('div', {
      className: 'iterate-obs-bar',
      style: { marginBottom: 8, flexWrap: 'wrap', gap: 6 },
    },
      React.createElement('b', {}, t('跨会话质量趋势')),
      summary && summary.count > 0
        ? React.createElement('span', { className: 'iterate-obs-badge' }, tf('{a0} 个会话', { a0: summary.count }))
        : null,
      React.createElement('button', {
        className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === 'trend-refresh' ? '' : undefined,
        onClick: () => copyInstruction('trend-refresh', trendInstruction),
        title: t('复制 iterate_trend list 指令（含 JSON 参数）'),
      }, copiedKey === 'trend-refresh' ? t('已复制') : t('刷新趋势')),
      React.createElement('button', {
        className: 'iterate-btn', 'data-copied': copiedKey === 'trend-record' ? '' : undefined,
        onClick: () => copyInstruction('trend-record', recordInstruction),
        title: t('复制 iterate_trend record 指令，把当前运行归档为一个趋势点'),
      }, copiedKey === 'trend-record' ? t('已复制') : t('归档当前运行')),
      summary && summary.count > 0
        ? React.createElement('button', {
            className: 'iterate-btn', 'data-copied': copiedKey === 'trend-md' ? '' : undefined,
            onClick: () => copyInstruction('trend-md', renderTrendMarkdown(summary, getLang())),
            title: t('复制趋势 Markdown 表格（可粘贴进 PR / issue）'),
          }, copiedKey === 'trend-md' ? t('已复制') : t('复制 Markdown'))
        : null,
    )

    if (!summary || summary.count === 0 || !summary.latest) {
      return React.createElement('div', {},
        headerBar,
        React.createElement('div', { className: 'iterate-obs-block' },
          React.createElement('div', { className: 'iterate-obs-block-head' },
            React.createElement('span', {}, t('跨会话趋势归档')),
            React.createElement('span', { className: 'iterate-obs-badge' }, 'v3.23'),
          ),
          React.createElement('div', { className: 'iterate-obs-block-body' },
            React.createElement('div', { className: 'iterate-obs-msg' },
              // Gap #4: separate "pulled and empty" from "never pulled".
              diskEmptyStateText(pulled, t('跨会话趋势归档'), getLang()),
            ),
            React.createElement('div', { className: 'iterate-obs-msg', style: { marginTop: 6 } },
              t('每个 dsh 会话在 iterate_transcript capture 后会自动归档一个点；先跑一轮再看趋势。'),
            ),
            React.createElement('div', { className: 'iterate-obs-msg', style: { marginTop: 6 } },
              t('趋势按 dsh 会话归档（.iterate/runs.json），对比最新与上一次会话的门禁得分、验证通过率、发现数与轮次，并标出跨会话持续失败的顽固维度。'),
            ),
            React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 8 } },
              React.createElement('button', {
                className: 'iterate-btn', 'data-copied': copiedKey === 'trend-refresh-instr' ? '' : undefined,
                onClick: () => copyInstruction('trend-refresh-instr', trendInstruction),
                title: t('复制趋势指令'),
              }, copiedKey === 'trend-refresh-instr' ? t('已复制') : t('复制趋势指令')),
            ),
          ),
        ),
      )
    }

    const latest = summary.latest
    const gateLabel = latest.gate.status ? latest.gate.status.toUpperCase() : '—'
    const gateTone = latest.gate.status === 'pass' ? 'pass' : latest.gate.status === 'fail' ? 'fail' : 'pending'

    const latestBlock = React.createElement('div', { className: 'iterate-obs-block' },
      React.createElement('div', { className: 'iterate-obs-block-head' },
        React.createElement('span', {}, t('最新会话')),
        React.createElement('span', { className: 'iterate-gate', 'data-status': gateTone },
          `${gateLabel}${latest.gate.score !== null ? ` ${latest.gate.score}` : ''}`),
      ),
      React.createElement('div', { className: 'iterate-obs-block-body' },
        React.createElement('div', { className: 'iterate-obs-msg' },
          `${formatObsLiveTime(latest.recordedAt)} · ${latest.mode ?? '—'} · ${t('轮次')} ${latest.round}/${latest.maxRounds || '—'}`,
        ),
        React.createElement('div', { className: 'iterate-obs-msg', style: { marginTop: 4 } },
          `${t('发现')} ${latest.findings.total} (critical ${latest.findings.critical}) · ${t('修复数')} ${latest.fixedCount} · ${t('验证通过率')} ${latest.gate.verificationPassRate !== null ? `${latest.gate.verificationPassRate}%` : '—'}`,
        ),
        React.createElement('div', { className: 'iterate-obs-bar', style: { marginTop: 8, flexWrap: 'wrap', gap: 6 } },
          React.createElement('span', { className: 'iterate-obs-msg' }, t('对比上次')),
          ...(summary.deltas.length > 0
            ? summary.deltas.map((d) => React.createElement('span', {
                key: `delta-${d.metric}`,
                className: 'iterate-obs-chip',
                'data-status': regressionMetrics.has(d.metric) ? 'fail' : 'pass',
              }, `${trendMetricLabel(d.metric, getLang())} ${signedText(d.delta)}`))
            : [React.createElement('span', { key: 'delta-none', className: 'iterate-obs-msg' },
                t('只有一个归档会话，暂无对比'))]),
        ),
      ),
    )

    const regressionsBlock = summary.regressions.length > 0
      ? React.createElement('div', { className: 'iterate-obs-block' },
          React.createElement('div', { className: 'iterate-obs-block-head' },
            React.createElement('span', {}, t('回归')),
            React.createElement('span', { className: 'iterate-obs-badge', 'data-status': 'fail' },
              `${summary.regressions.length}`),
          ),
          React.createElement('div', { className: 'iterate-obs-block-body' },
            ...summary.regressions.map((d) => React.createElement('div', { key: `reg-${d.metric}`, className: 'iterate-obs-row', 'data-status': 'fail' },
              React.createElement('span', { className: 'iterate-obs-chip', 'data-status': 'fail' },
                trendMetricLabel(d.metric, getLang())),
              React.createElement('span', { className: 'iterate-obs-msg' }, signedText(d.delta)),
            )),
          ),
        )
      : null

    const stickyBlock = summary.weakDimensions.length > 0
      ? React.createElement('div', { className: 'iterate-obs-block' },
          React.createElement('div', { className: 'iterate-obs-block-head' },
            React.createElement('span', {}, t('顽固维度')),
            React.createElement('span', { className: 'iterate-obs-badge' }, `${summary.weakDimensions.length}`),
          ),
          React.createElement('div', { className: 'iterate-obs-block-body' },
            ...summary.weakDimensions.map((d) => React.createElement('div', { key: `sticky-${d.dimension}`, className: 'iterate-obs-row' },
              React.createElement('span', { className: 'iterate-obs-chip', 'data-status': d.status === 'fail' ? 'fail' : d.status === 'warn' ? 'pass' : undefined },
                d.status.toUpperCase()),
              React.createElement('span', { className: 'iterate-obs-msg' }, d.dimension),
              React.createElement('span', { className: 'iterate-obs-head-meta' }, `${d.score}`),
              React.createElement('span', { className: 'iterate-obs-msg' }, tf('连续 {a0} 次未通过', { a0: d.streak })),
            )),
          ),
        )
      : null

    const scores = summary.series.gateScores
    const sparkBlock = scores.some((s) => s !== null)
      ? React.createElement('div', { className: 'iterate-obs-block' },
          React.createElement('div', { className: 'iterate-obs-block-head' },
            React.createElement('span', {}, t('门禁得分趋势')),
            React.createElement('span', { className: 'iterate-obs-head-meta' }, `${scores.length}`),
          ),
          React.createElement('div', { className: 'iterate-obs-block-body' },
            React.createElement('div', {
              className: 'iterate-trend',
              role: 'img',
              'aria-label': tf('门禁得分趋势（最近 {a0} 个会话）', { a0: scores.length }),
            }, ...scores.map((s, i) => React.createElement('div', {
              key: `score-${i}`,
              className: 'iterate-trend-bar',
              'data-hot': s !== null && s < 60 ? '' : undefined,
              title: `gate ${s === null ? '—' : s}`,
              style: { height: `${Math.max(4, Math.round(((s ?? 0) / 100) * 24))}px` },
            }))),
          ),
        )
      : null

    const rowRuns = summary.runs.slice(0, 12)
    const th = (label: string) => React.createElement('th', {}, label)
    const runsTable = React.createElement('div', { className: 'iterate-obs-block' },
      React.createElement('div', { className: 'iterate-obs-block-head' },
        React.createElement('span', {}, t('会话趋势表')),
        React.createElement('span', { className: 'iterate-obs-head-meta' }, tf('显示最近 {a0} / {a1}', { a0: rowRuns.length, a1: summary.count })),
      ),
      React.createElement('div', { className: 'iterate-obs-block-body', style: { overflowX: 'auto' } },
        React.createElement('table', { className: 'iterate-obs-table' },
          React.createElement('thead', {},
            React.createElement('tr', {},
              th(t('时间')), th(t('模式')), th(t('目标')), th(t('轮次')), th(t('发现')),
              th(t('修复数')), th(t('门禁')), th(t('验证通过率')), th(''),
            ),
          ),
          React.createElement('tbody', {},
            ...rowRuns.map((run) => {
              const gate = run.gate.status
                ? `${run.gate.status.toUpperCase()}${run.gate.score !== null ? ` ${run.gate.score}` : ''}`
                : '—'
              const removeKey = `trend-rm-${run.runId}`
              return React.createElement('tr', { key: run.runId },
                React.createElement('td', {}, formatObsLiveTime(run.recordedAt)),
                React.createElement('td', {}, run.mode ?? '—'),
                React.createElement('td', { title: run.goal },
                  run.goal ? (run.goal.length > 40 ? `${run.goal.slice(0, 40)}…` : run.goal) : '—'),
                React.createElement('td', {}, String(run.round)),
                React.createElement('td', {}, `${run.findings.total}/${run.findings.critical}`),
                React.createElement('td', {}, String(run.fixedCount)),
                React.createElement('td', {}, gate),
                React.createElement('td', {}, run.gate.verificationPassRate !== null ? `${run.gate.verificationPassRate}%` : '—'),
                React.createElement('td', {},
                  React.createElement('button', {
                    className: 'iterate-btn', 'data-ghost': '', 'data-copied': copiedKey === removeKey ? '' : undefined,
                    title: t('复制移除该归档会话的指令'),
                    onClick: () => copyInstruction(removeKey, buildTrendRemoveInstruction(run.runId)),
                  }, copiedKey === removeKey ? t('已复制') : t('移除')),
                ),
              )
            }),
          ),
        ),
      ),
    )

    return React.createElement('div', {},
      headerBar,
      latestBlock,
      regressionsBlock,
      stickyBlock,
      sparkBlock,
      runsTable,
    )
  }

  const renderBody = () => {
    switch (tab) {
      case 'live': return renderLive()
      case 'f1': return renderThreads()
      case 'f2': return renderTrend()
      case 'f3': return renderFindings()
      case 'f4': return renderFixes()
      case 'f5': return renderCheckpoint()
      case 'f6': return renderConsole()
      case 'f7': return renderTimeline()
      // v3.0: Quality Command Center tabs
      case 'f8': return renderQualityGate()
      case 'f9': return renderExperienceBank()
      case 'f10': return renderDefenseEvents()
      case 'f11': return renderPreflight()
      case 'f12': return renderSessionTrend()
      default: return null
    }
  }

  return React.createElement('div', { 'data-iterate-root': '', 'data-iterate': 'obs', className: 'iterate-obs' },
    React.createElement('div', { className: 'iterate-obs-head', 'data-closed': open ? undefined : '', onClick: () => setOpen((v) => !v) },
      React.createElement('span', { className: 'iterate-obs-title' }, t('iterate 观测台')),
      React.createElement('span', { className: 'iterate-obs-badge', 'data-live': live ? '' : undefined }, runStatusText(live, manifest)),
      React.createElement('span', { className: 'iterate-obs-head-meta' }, headMeta || 'runtime'),
      // Gap #14: make the tab system discoverable without expanding it.
      React.createElement('span', {
        className: 'iterate-obs-head-meta',
        title: obsHotkeyHint(),
      }, obsHotkeyHint()),
      React.createElement('button', {
        className: 'iterate-btn', 'data-ghost': '',
        onClick: (e: React.MouseEvent<HTMLButtonElement>) => { e.stopPropagation(); setOpen((v) => !v) },
      }, open ? t('收起') : t('展开')),
    ),
    open
      ? React.createElement('div', {},
          copyFailText
            ? React.createElement('div', { className: 'iterate-obs-block' },
                React.createElement('div', { className: 'iterate-obs-block-head' },
                  React.createElement('b', {}, t('复制未成功')),
                  React.createElement('span', { className: 'iterate-obs-head-meta' }, t('剪贴板写入被拒绝，请手动选中下方指令复制')),
                  React.createElement('button', {
                    className: 'iterate-btn', 'data-ghost': '', 'aria-label': t('关闭复制失败提示'),
                    onClick: () => setCopyFailText(null),
                  }, t('关闭')),
                ),
                React.createElement('div', { className: 'iterate-obs-code' }, copyFailText),
              )
            : null,
          React.createElement('div', { className: 'iterate-obs-bar', style: { marginBottom: 8, flexWrap: 'wrap' } },
            React.createElement('span', { className: 'iterate-obs-head-meta' },
              `${manifest.mode || 'runtime'} · ${String(manifest.updatedAt || '')}`,
            ),
            React.createElement('button', {
              className: 'iterate-btn', 'data-primary': '', 'data-copied': copiedKey === 'export' ? '' : undefined,
              onClick: exportObservatory,
              title: t('将观测台全部数据导出为 JSON（优先下载，失败则复制）'),
            }, copiedKey === 'export' ? t('已导出') : t('导出 JSON')),
            // v3.9: portable report export — Markdown for a PR body, SARIF for
            // CI / GitHub Code Scanning, JSON for CI dashboards / PR bots.
            // Rendered from the same data model as the `iterate_report` tool.
            React.createElement('button', {
              className: 'iterate-btn', 'data-copied': copiedKey === 'report-markdown' ? '' : undefined,
              onClick: () => exportReport('markdown'),
              title: t('导出可粘贴进 PR 的 Markdown 运行报告（优先下载，失败则复制）'),
            }, copiedKey === 'report-markdown' ? t('已导出') : t('导出报告')),
            React.createElement('button', {
              className: 'iterate-btn', 'data-copied': copiedKey === 'report-sarif' ? '' : undefined,
              onClick: () => exportReport('sarif'),
              title: t('导出 SARIF 2.1.0（供 CI / GitHub Code Scanning 消费）'),
            }, copiedKey === 'report-sarif' ? t('已导出') : t('导出 SARIF')),
            // v3.11: lossless JSON export — the complete normalized run model
            // (findings + fixes + validations + quality gate + experience bank
            // + defense events) for CI dashboards and PR bots.
            React.createElement('button', {
              className: 'iterate-btn', 'data-copied': copiedKey === 'report-json' ? '' : undefined,
              onClick: () => exportReport('json'),
              title: t('导出完整运行模型的 JSON（供 CI 仪表盘 / PR 机器人消费，无损格式）'),
            }, copiedKey === 'report-json' ? t('已导出') : t('导出 JSON 报告')),
            // v3.26: self-contained single-file HTML report — inline CSS, no
            // scripts, no external assets; opens offline in any browser.
            React.createElement('button', {
              className: 'iterate-btn', 'data-copied': copiedKey === 'report-html' ? '' : undefined,
              onClick: () => exportReport('html'),
              title: t('导出自包含的单文件 HTML 运行报告（内联样式、无脚本，离线浏览器可直接打开）'),
            }, copiedKey === 'report-html' ? t('已导出') : t('导出 HTML 报告')),
            // Gap #4: `.iterate/` artifacts are unreachable from the browser;
            // this copies the one instruction that makes the model echo them
            // into the session stream (which is what every panel scans).
            React.createElement('button', {
              className: 'iterate-btn', 'data-copied': copiedKey === 'pull-snapshot' ? '' : undefined,
              onClick: () => copyInstruction('pull-snapshot', pullInstruction),
              title: pullTitle,
            }, copiedKey === 'pull-snapshot' ? t('已复制') : t('拉取磁盘快照')),
            // v3.19: the chat report card — copies the exact ```iterate-report
            // fence Chat renders as an interactive run card (metrics, gate,
            // findings, copy actions). Paste it into a reply / PR comment.
            React.createElement('button', {
              className: 'iterate-btn', 'data-copied': copiedKey === 'chat-card' ? '' : undefined,
              onClick: copyChatCard,
              title: t('复制 ```iterate-report 代码块：粘贴到回复里，Chat 会渲染成可交互运行卡片（指标 / 质量闸门 / 发现 / 复制按钮）'),
            }, copiedKey === 'chat-card' ? t('已复制') : t('复制聊天卡片')),
          ),
          React.createElement('div', { className: 'iterate-obs-tabs', role: 'tablist', 'aria-label': t('观测台页签（快捷键 1-9 / 0 / -）') },
            ...OBS_TABS.map((t) =>
              React.createElement('button', {
                key: t.key,
                className: 'iterate-obs-tab',
                role: 'tab',
                'aria-selected': tab === t.key,
                'data-active': tab === t.key ? '' : undefined,
                onClick: () => setTab(t.key),
                title: t.hotkey ? tf(`{a0}（按 {a1} 切换）`, { a0: obsTabLabel(t), a1: t.hotkey }) : tf(`{a0}（按 - 切换）`, { a0: obsTabLabel(t) }),
              }, obsTabLabel(t)),
            ),
          ),
          React.createElement('div', { className: 'iterate-obs-body' }, renderBody()),
        )
      : null,
  )
}

// ─── Registration ────────────────────────────────────────────────────────────

/**
 * Chain selector for conversation.chat.turnTail.
 * Returns a marker when the turn contains an iterate review report, null otherwise.
 */
function selectTurnTail(owner: SlotProps): { matched: boolean } | null {
  if (!owner) return null
  if (findReportInObject(owner.turn, undefined, 24) || scanSessionForReport(owner.turn)) return { matched: true }
  if (scanSessionForRunSummary(owner.turn)) return { matched: true }
  return null
}

/**
 * Slot components wrapped once at module scope so the wrapper identity is
 * stable — creating the wrapper inside the render callback would remount the
 * subtree (and wipe triage verdicts, expanded tabs …) on every render.
 */
/**
 * v3.21 — empty-composer inline run hint (dsh 0.2.3-alpha.1
 * `conversation.input.placeholder` chain slot).
 *
 * Renders the iterate run state inside the empty composer for a session that
 * carries iterate context, and DECLINES (its chain `select` returns null) for
 * every other session so the host's built-in prompt stays. This is the first
 * thing a user sees when the dashboard is collapsed or scrolled out of view —
 * "which phase are we in, what do I press" — instead of a generic prompt.
 *
 * The chain `select` reads the keyed session cache (primed synchronously by
 * the dock dashboard in the same render pass), so the decision is a function
 * of the session identity and the already-published session, never of a
 * mounted component probing its own props.
 */
function ComposerHint(props: SlotProps): React.ReactElement | null {
  const sessionId = props && typeof props.sessionId === 'string' ? props.sessionId : null
  const session = useSessionById(sessionId)
  const state = composerHintState(session)
  if (!state) return null
  let text = ''
  if (state.kind === 'running') {
    text = tf(
      `输入消息 · iterate 第 {a0} 轮 · {a1} — F8 质量面板 · F9 经验库`,
      { a0: String(state.round), a1: state.phase || t('…') },
    )
  } else if (state.kind === 'done') {
    text = tf(
      `输入消息 · iterate 已停止{a0} · 第 {b0} 轮 — F8 质量面板 · F9 经验库`,
      { a0: state.reason ? parenthesize(stoppedReasonLabel(state.reason, getLang())) : '', b0: String(state.round) },
    )
  } else if (state.kind === 'converged') {
    text = tf(
      `输入消息 · iterate 已收敛 · {a0}/{b0} 轮 · {c0} 项发现 — F8 质量面板`,
      { a0: String(state.round), b0: String(state.total), c0: String(state.findings) },
    )
  } else {
    text = tf(
      `输入消息 · iterate 第 {a0} 轮 · {b0} 项发现 — F8 质量面板 · F9 经验库`,
      { a0: String(state.round), b0: String(state.findings) },
    )
  }
  return React.createElement(
    'span',
    { className: 'iterate-composer-hint', 'data-iterate': 'composer-hint', 'data-run-state': state.kind },
    text,
  )
}

/**
 * v3.21 — session panel-toggle run indicator (dsh
 * `conversation.session.panel.indicator` list slot).
 *
 * A tiny status glyph on the session header toggle so a running / converged /
 * in-flight iterate run stays visible even while the session panel (and the
 * composer dashboard) is hidden or collapsed. Renders nothing for a session
 * with no iterate context.
 */
function SessionRunIndicator(props: SlotProps): React.ReactElement | null {
  const sessionId = props && typeof props.sessionId === 'string' ? props.sessionId : null
  const session = useSessionById(sessionId)
  const state = composerHintState(session)
  if (!state) return null
  if (state.kind === 'running') {
    const title = tf(`iterate 运行中 · 第 {a0} 轮`, { a0: String(state.round) })
    return React.createElement('span', {
      className: 'iterate-session-indicator', 'data-run-state': 'running',
      title, 'aria-label': title,
    })
  }
  if (state.kind === 'converged') {
    return React.createElement('span', {
      className: 'iterate-session-indicator', 'data-run-state': 'converged',
      title: t('iterate 已收敛'), 'aria-label': t('iterate 已收敛'),
    }, '✓')
  }
  const title = t('iterate 进行中')
  return React.createElement('span', {
    className: 'iterate-session-indicator', 'data-run-state': 'active',
    title, 'aria-label': title,
  })
}

/**
 * v3.27 — format a pure tool-call annotation descriptor (lib/parse.js) into
 * localized copy: `{ text, title }`. Every branch is driven by real result
 * fields; unknown kinds return null (the component renders nothing).
 */
function formatToolAnnotation(ann: Record<string, unknown>): { text: string; title: string } | null {
  const kind = typeof ann.kind === 'string' ? ann.kind : ''
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const str = (v: unknown): string => (typeof v === 'string' ? v : '')
  if (kind === 'error') {
    const tool = str(ann.tool)
    let label = t('失败')
    if (tool === 'review') label = t('审查失败')
    else if (tool === 'gate') label = t('门禁失败')
    else if (tool === 'validate') label = t('验证失败')
    else if (tool === 'preflight') label = t('预检失败')
    else if (tool === 'fix') label = t('修复失败')
    else if (tool === 'rollback') label = t('回滚失败')
    else if (tool === 'triage') label = t('分诊失败')
    const message = str(ann.message)
    return { text: label, title: message ? `${label}: ${message}` : label }
  }
  if (kind === 'review-plan') {
    return { text: t('审查 · 计划已生成'), title: t('审查计划已生成，等待评审子智能体执行') }
  }
  if (kind === 'review') {
    const total = num(ann.total)
    const critical = num(ann.critical)
    const high = num(ann.high)
    const medium = num(ann.medium)
    const low = num(ann.low)
    const highPlus = critical + high
    const title = tf('审查报告：{a0} 项发现（严重 {b0} · 高 {c0} · 中 {d0} · 低 {e0}）', {
      a0: total, b0: critical, c0: high, d0: medium, e0: low,
    })
    let text = ''
    if (total === 0) text = t('审查 · 无发现')
    else if (highPlus > 0) text = tf('审查 · {a0} 发现 · 高危 {b0}', { a0: total, b0: highPlus })
    else text = tf('审查 · {a0} 发现', { a0: total })
    return { text, title }
  }
  if (kind === 'gate') {
    const status = str(ann.status) || 'pending'
    const statusLabel = status.toUpperCase()
    const rawScore = num(ann.score)
    const score = Number.isInteger(rawScore) ? String(rawScore) : rawScore.toFixed(1)
    const failed = num(ann.failedChecks)
    const title = tf('质量门禁 {a0} · 得分 {a1} · 失败检查 {a2} 项', { a0: statusLabel, a1: score, a2: failed })
    return { text: tf('门禁 {a0} · {a1}', { a0: statusLabel, a1: score }), title }
  }
  if (kind === 'gate-clear') {
    return { text: t('门禁已清除'), title: t('质量门禁证书已清除，下次迭代将重新计算') }
  }
  if (kind === 'validate') {
    const command = str(ann.command)
    const exitCode = num(ann.exitCode)
    const duration = num(ann.durationMs)
    if (ann.allowed === false) {
      const reason = str(ann.reason)
      return {
        text: t('验证命令被拒'),
        title: reason ? tf('验证命令被拒：{a0}', { a0: reason }) : t('验证命令被拒'),
      }
    }
    const title = command
      ? tf('验证 {a0}：exit {b0}，耗时 {c0} ms', { a0: command, b0: exitCode, c0: duration })
      : tf('验证退出码 {a0}，耗时 {b0} ms', { a0: exitCode, b0: duration })
    if (ann.ok === true) return { text: tf('验证通过 · exit {a0}', { a0: exitCode }), title }
    if (ann.timedOut === true) return { text: t('验证超时'), title }
    if (ann.canceled === true) return { text: t('验证已取消'), title }
    return { text: tf('验证失败 · exit {a0}', { a0: exitCode }), title }
  }
  if (kind === 'preflight') {
    const blocking = num(ann.blocking)
    const warnings = num(ann.warnings)
    const title = tf('开跑预检：阻断 {a0} 项，警告 {a1} 项', { a0: blocking, a1: warnings })
    if (ann.ready === true) return { text: tf('预检就绪 · 警告 {a0}', { a0: warnings }), title }
    return { text: tf('预检 · {a0} 项阻断', { a0: blocking }), title }
  }
  if (kind === 'fix') {
    const file = str(ann.file)
    const added = num(ann.added)
    const removed = num(ann.removed)
    const summary = str(ann.diffSummary)
    const warning = str(ann.warning)
    const text = file
      ? tf('已修复 {a0}（+{b0}/-{c0}）', { a0: file, b0: added, c0: removed })
      : tf('已修复（+{a0}/-{b0}）', { a0: added, b0: removed })
    const base = summary ? `${text} · ${summary}` : text
    return { text, title: warning ? `${base} · ${warning}` : base }
  }
  if (kind === 'rollback') {
    const file = str(ann.file)
    if (file) {
      const text = tf('已回滚 {a0}', { a0: file })
      return { text, title: text }
    }
    return { text: t('已回滚'), title: t('已回滚') }
  }
  if (kind === 'triage') {
    const op = str(ann.op)
    const count = num(ann.count)
    if (op === 'apply') {
      const text = tf('分诊已写入 · +{a0}', { a0: count })
      return { text, title: text }
    }
    if (op === 'remove') {
      const text = tf('分诊已移除 · -{a0}', { a0: count })
      return { text, title: text }
    }
    if (op === 'clear') {
      const text = tf('分诊已清空 · {a0} 条', { a0: count })
      return { text, title: text }
    }
    if (op === 'list') {
      const text = tf('分诊清单 · {a0} 条', { a0: count })
      return { text, title: text }
    }
    return null
  }
  return null
}

/**
 * v3.27 — inline verdict badge in the tool-call row accessory seat (dsh
 * 0.4.1-alpha.1 `tool.call.annotation` list slot).
 *
 * The host supplies only `{ callId, toolName }`; the verdict is derived from
 * the SAME real session snapshots the dashboard renders (session cache), so it
 * can never disagree with the panels or invent a result. Renders nothing when
 * the call is not cached or its result is not a recognized iterate result —
 * the row keeps its original layout.
 */
function ToolCallAnnotation(props: SlotProps): React.ReactElement | null {
  const callId = props && typeof props.callId === 'string' ? props.callId : ''
  const toolName = props && typeof props.toolName === 'string' ? props.toolName : ''
  // Primitive version snapshot: re-renders when a session slot publishes data.
  React.useSyncExternalStore(subscribeSession, readSessionVersion, readSessionVersion)
  if (!callId || !toolName) return null
  const ann = toolCallAnnotationFromSessions(readCachedSessions(), callId, toolName)
  if (!ann) return null
  const formatted = formatToolAnnotation(ann as Record<string, unknown>)
  if (!formatted) return null
  return React.createElement(
    'span',
    {
      className: 'iterate-tool-annotation',
      'data-iterate': 'tool-annotation',
      'data-annotation-kind': typeof ann.kind === 'string' ? ann.kind : '',
      'data-tone': typeof ann.tone === 'string' ? ann.tone : 'info',
      title: formatted.title,
      'aria-label': formatted.title || formatted.text,
    },
    formatted.text,
  )
}

const LangDashboard = withLang(ConvergenceDashboard)
const LangObservatory = withLang(ObservatoryPanel)
const LangTurnTail = withLang(TurnTailEntry)
const LangProgress = withLang(ProgressCapsule)
const LangSettings = withLang(SettingsPanel)
const LangComposerHint = withLang(ComposerHint)
const LangSessionIndicator = withLang(SessionRunIndicator)
const LangUserMessageActions = withLang(UserMessageActions)
const LangToolCallAnnotation = withLang(ToolCallAnnotation)

/**
 * v3.24 — iterate actions on the user message that starts a turn (dsh
 * `conversation.chat.user-actions` list slot).
 *
 * Renders a compact icon-action row on every durable user message: preflight,
 * recompute the quality gate, pull the disk snapshot. Every button only ever
 * *copies an instruction* — the model then runs the matching tool through the
 * normal approval gate, so a user action can never bypass the `tools/pre-execute`
 * gate or write to disk on click. A synthetic projection (no durable message id)
 * renders nothing; a host that predates the slot never declares it, so the
 * inject is a no-op and the host's built-in action row stays intact.
 */
function UserMessageActions(props: SlotProps): React.ReactElement | null {
  const session = useSessionSnapshot()
  const [copied, setCopied] = React.useState<string | null>(null)
  const [copyFailed, setCopyFailed] = React.useState<string | null>(null)
  // A synthetic projection has no durable message id — no actions for it.
  const messageId = props && typeof props.messageId === 'string' && props.messageId ? props.messageId : null
  if (messageId === null) return null
  const lang = getLang()
  // The recompute-gate instruction carries a session-derived `compute` payload
  // (never fabricated); when the session has no transcript yet it falls back to
  // the bare `{operation:"compute"}` form the builder emits.
  const manifest = latestTranscript(session)
  const computeInput = manifest
    ? deriveQualityGateComputeInput(
        manifest as unknown as Record<string, unknown> | null | undefined,
        latestQualityGate(session) as unknown as Record<string, unknown> | null | undefined,
      )
    : undefined
  const copyAction = (id: UserActionId, zh: string): void => {
    const text = instructionForUserAction(id, computeInput)
    void copyText(text).then((ok) => {
      if (ok) {
        setCopyFailed(null)
        setCopied(id)
      } else {
        setCopied(null)
        setCopyFailed(zh)
      }
    })
  }
  return React.createElement(
    'span',
    { className: 'iterate-user-actions', 'data-iterate': 'user-actions', role: 'group' },
    USER_ACTIONS.map((a) => {
      const isCopied = copied === a.id
      const isFailed = copyFailed === a.zh
      const tip = isCopied ? t('已复制') : isFailed ? t('复制失败') : a.tooltip(lang)
      return React.createElement(
        'button',
        {
          key: a.id,
          type: 'button',
          className: 'iterate-user-action',
          title: tip,
          'aria-label': tip,
          'data-copied': isCopied ? '' : undefined,
          'data-copy-error': isFailed ? '' : undefined,
          onClick: () => copyAction(a.id, a.zh),
        },
        React.createElement(
          'svg',
          { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
          isCopied
            ? React.createElement('path', { d: 'M3.5 8.5 L6.5 11.5 L12.5 4.5', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' })
            : React.createElement(
                'path',
                { d: a.icon, stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' },
              ),
          !isCopied && a.icon2
            ? React.createElement('path', { d: a.icon2, stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' })
            : null,
        ),
      )
    }),
  )
}

/**
 * v3.18 — iterate settings-page navigation icon (dsh 0.2.2-rc.1 capability).
 *
 * The shell lets a settings surface supply its own navigation glyph: register a
 * `settings.section.icon` contribution with the SAME `id` as the `settings.section`
 * it belongs to. The shell owns the button, label and decorative icon wrapper, so
 * this component only draws the glyph (`size` in px, `active` state). Disposing the
 * contribution restores the default glyph, so it degrades cleanly on hosts that do
 * not declare the slot yet.
 */
function IterateSettingsIcon(props: { size?: number; active?: boolean }): React.ReactElement {
  const size = typeof props.size === 'number' && props.size > 0 ? props.size : 16
  return React.createElement(
    'svg',
    { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
    // Iterate loop: an open circular arrow plus a terminal head.
    React.createElement('path', {
      d: 'M13.5 8 A5.5 5.5 0 1 1 8 2.5',
      stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round',
    }),
    React.createElement('path', {
      d: 'M8 1 L10.2 3.2 L8 5.4',
      stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
    }),
    React.createElement('circle', { cx: 8, cy: 8, r: 1.2, fill: 'currentColor' }),
  )
}

/**
 * Plugin client entry. Called by the dsh client runtime with its context.
 */
export function apply(ctx: ClientContext): void {
  // 1. Resolve optional services (degrade, never throw).
  slotsSvc = readSlots(ctx)
  themeSvc = readTheme(ctx)
  storage = createStorage()

  // 1b. Language: an explicit stored choice wins, then the browser locale.
  //     Deliberately NOT persisted here (see setLang's `persist` flag) — an
  //     auto-detected language must not shadow a choice the user never made.
  configureLangStorage(storage)
  setLang(
    detectLang(storage.get(LANG_STORAGE_KEY), typeof navigator !== 'undefined' ? navigator.language : ''),
    false,
  )

  // 2. Theme preference bootstrap.
  const savedTheme = storage.get(THEME_STORAGE_KEY)
  themeEnabled = savedTheme === null ? true : savedTheme === '1'
  if (themeEnabled) applyThemeSkin()

  // 3. Inject styles (independent of slots / React availability). Guarded so a
  // re-`apply()` never appends a duplicate <style>: the tag is keyed by a
  // `dataset.iterateLock` marker instead of relying on the CSS content.
  if (typeof document !== 'undefined' && document.createElement && document.head) {
    if (!document.head.querySelector('style[data-iterate-lock="1"]')) {
      const style = document.createElement('style')
      style.dataset.iterateLock = '1'
      style.dataset.plugin = PLUGIN_TAG
      style.dataset.pluginCss = 'iterate-main'
      style.textContent = ITERATE_CSS
      document.head.appendChild(style)
      if (typeof ctx.effect === 'function') {
        ctx.effect(() => { try { style.remove() } catch { /* noop */ } })
      }
    }
  }

  // 4. Slot UI requires the slots service.
  if (slotsSvc === undefined) {
    log('slots service unavailable — slot UI disabled')
    return
  }

  // 5. Register the six-part UI.
  if (typeof slotsSvc.inject === 'function') {
    // 1 + 5: convergence dashboard + round pulse (session scope).
    slotsSvc.inject('conversation.input.dock', () =>
      slotsSvc?.register(
        { name: 'conversation.input.dock', id: 'iterate-dashboard', order: 90 },
        (props) => React.createElement(LangDashboard, props),
      ),
    )

    // F1–F12: runtime observatory board (order 91, below the dashboard's 90 so
    // its collapsed header never occludes the main convergence dashboard).
    slotsSvc.inject('conversation.input.dock', () =>
      slotsSvc?.register(
        { name: 'conversation.input.dock', id: 'iterate-observatory', order: 91 },
        (props) => React.createElement(LangObservatory, props),
      ),
    )

    // 2 + 3: triage panel / stats card (turn-tail chain, session scope).
    slotsSvc.inject('conversation.chat.turnTail', () =>
      slotsSvc?.register(
        { name: 'conversation.chat.turnTail', id: 'iterate-turn-tail', select: selectTurnTail },
        (props) => React.createElement(LangTurnTail, props),
      ),
    )

    // 5: progress capsule (frame overlay, root scope).
    slotsSvc.inject('shell.overlay', () =>
      slotsSvc?.register(
        { name: 'shell.overlay', id: 'iterate-progress', order: 0 },
        (props) => React.createElement(LangProgress, props),
      ),
    )

    // 6: settings page section (root scope).
    slotsSvc.inject('settings.section', () =>
      slotsSvc?.register(
        { name: 'settings.section', id: 'iterate-settings', order: 30, label: () => 'iterate' },
        (props) => React.createElement(LangSettings, props),
      ),
    )

    // v3.18: settings-page navigation icon (dsh 0.2.2-rc.1 `settings.section.icon`).
    // Same `id` as the section contribution above so the shell swaps the default glyph.
    slotsSvc.inject('settings.section.icon', () =>
      slotsSvc?.register(
        { name: 'settings.section.icon', id: 'iterate-settings', order: 30 },
        (props) => React.createElement(IterateSettingsIcon, props),
      ),
    )

    // v3.21: empty-composer inline run hint (dsh 0.2.3-alpha.1
    // `conversation.input.placeholder` chain slot). Chain `select` declines for
    // every session without iterate context, so the host's built-in prompt
    // stays; a session that predates the capability never declares the slot,
    // so the inject is a no-op and the prompt stays — no crash, no lost data.
    slotsSvc.inject('conversation.input.placeholder', () =>
      slotsSvc?.register(
        {
          name: 'conversation.input.placeholder',
          id: 'iterate-composer-hint',
          select: (owner) => {
            const sid = owner && typeof owner.sessionId === 'string' ? owner.sessionId : null
            if (!sid) return null
            // The dock dashboard primed this session synchronously in the SAME
            // render pass, so the decision is honest on the first frame.
            const session = readSessionById(sid)
            return composerHintState(session) ? { matched: true } : null
          },
        },
        (props) => React.createElement(LangComposerHint, props),
      ),
    )

    // v3.21: session panel-toggle run indicator (dsh
    // `conversation.session.panel.indicator` list slot). A host that predates
    // the slot never declares it, so the inject is a no-op and the toggle
    // shows no iterate glyph — no crash.
    slotsSvc.inject('conversation.session.panel.indicator', () =>
      slotsSvc?.register(
        { name: 'conversation.session.panel.indicator', id: 'iterate-run-indicator', order: 30 },
        (props) => React.createElement(LangSessionIndicator, props),
      ),
    )

    // v3.24: iterate actions on the user message that starts a turn (dsh
    // 0.2.3-alpha.4 `conversation.chat.user-actions` list slot). Every action
    // only copies an instruction (the model then runs the tool through the
    // approval gate — never on click). A host that predates the slot never
    // declares it, so the inject is a no-op and the host's built-in message
    // action row stays intact — no crash, no lost data.
    slotsSvc.inject('conversation.chat.user-actions', () =>
      slotsSvc?.register(
        { name: 'conversation.chat.user-actions', id: 'iterate-user-actions', order: 30 },
        (props) => React.createElement(LangUserMessageActions, props),
      ),
    )

    // v3.27: inline verdict badges in tool-call rows (dsh 0.4.1-alpha.1
    // `tool.call.annotation` list slot). The render receives only callId +
    // toolName; the verdict is derived from the same real session cache the
    // dashboard renders. A host that predates the slot never declares it, so
    // the inject is a no-op and the call row is unchanged — no crash.
    slotsSvc.inject('tool.call.annotation', () =>
      slotsSvc?.register(
        { name: 'tool.call.annotation', id: 'iterate-tool-annotation', order: 40 },
        (props) => React.createElement(LangToolCallAnnotation, props),
      ),
    )

    // v3.19: `iterate-report` chat Markdown fence (dsh 0.2.2-rc.2 keyed hoc slot
    // `conversation.chat.markdown.fence`). A host that predates the keyed-fence
    // capability never declares the slot, so the inject is a no-op and the raw
    // JSON block stays readable — no crash, no lost data.
    registerReportFence(slotsSvc, {
      copyText,
      openObservatory: (tab) => { openObservatory(tab === undefined ? undefined : { tab }) },
    })
  }

  // 5b. v3.14: right-click menu contributions (dsh 0.2.2-alpha.3 unified
  // context menus). Optional service: a host that predates the capability has
  // no menu entries, and the docked observatory stays the entry point.
  {
    const menuSvc = readContextMenus(ctx)
    if (menuSvc) {
      // Resolve a paste-able instruction for a menu action id. Session-level
      // ids map to the shared builders (the SAME single source of truth the
      // observatory copy buttons use); file:/dir: ids are the scoped review.
      const instructionByEntry = (id: string): string => {
        if (id === 'iterate.preflight') return buildPreflightInstruction()
        if (id === 'iterate.dry-run') return START_INSTRUCTIONS.reviewOnly
        if (id === 'iterate.resume') return buildCheckpointResumeInstruction()
        if (id === 'iterate.pull') return buildDiskSnapshotInstruction()
        if (id.startsWith('file:')) {
          const rest = id.slice('file:'.length)
          const colon = rest.lastIndexOf(':')
          const path = colon > 0 ? rest.slice(0, colon) : rest
          const line = colon > 0 ? Number(rest.slice(colon + 1)) : undefined
          return buildScopedReviewInstruction({ file: path, ...(Number.isInteger(line) && line! > 0 ? { line: line! } : {}) })
        }
        if (id.startsWith('dir:')) return buildScopedReviewInstruction({ dir: id.slice('dir:'.length) })
        return ''
      }
      if (menuDisposer) {
        try { menuDisposer() } catch { /* noop */ }
        menuDisposer = null
      }
      menuDisposer = registerIterateContextMenus(
        menuSvc,
        {
          copy: (text) => copyText(text),
          openPanel: (detail) => { openObservatory(detail) },
          notify: (text, success, action) => { menuSvc.notify(text, success, action) },
        },
        instructionByEntry,
      )
      if (typeof ctx.effect === 'function') {
        ctx.effect(() => { if (menuDisposer) { menuDisposer(); menuDisposer = null } })
      }
    }
  }

  // 5c. v3.15: keyboard-command contribution (dsh 0.2.2-rc.1 unified
  // shortcuts). Optional service: a host that predates the capability has no
  // keyboard command, and the docked observatory stays the entry point.
  {
    const shortcutSvc = readShortcuts(ctx)
    if (shortcutSvc) {
      if (shortcutDisposer) {
        try { shortcutDisposer() } catch { /* noop */ }
        shortcutDisposer = null
      }
      shortcutDisposer = registerIterateShortcuts(shortcutSvc, {
        openObservatory: (detail) => { openObservatory(detail) },
        lang: () => getLang(),
      })
      if (typeof ctx.effect === 'function') {
        ctx.effect(() => { if (shortcutDisposer) { shortcutDisposer(); shortcutDisposer = null } })
      }
    }
  }

  // 6: keep theme toggle state consistent across theme/change events.
  // Registered through registerThemeListener so repeated apply() and client
  // unmounts never leak a second listener.
  registerThemeListener(ctx)
}