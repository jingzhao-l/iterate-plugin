/** Parsed iterate.config.yaml */
export interface IterateConfig {
  goal: string
  max_rounds: number
  language: 'zh' | 'en'
  dimensions: string[]
  review: { scope: 'full' | 'changed-only' }
  atomic: { max_lines: number; max_adjacent_methods: number }
  git: {
    target_branch: string
    use_worktree: boolean
    push_per_round: boolean
    auto_merge: boolean
  }
  validation: {
    command_whitelist: string[]
    commands: Record<string, string[]>
  }
  /**
   * LLM reasoning effort for review passes ('low' | 'medium' | 'high').
   * Absent → follow the provider default. Accepted by `iterate_config` write
   * validation (config-write), exposed in the settings guide, and carried on
   * the review plan (`buildReviewPlan.reasoningEffort`, plus an effort
   * directive injected into every reviewer prompt) so the orchestrating
   * harness can honor it per reviewer subagent. The plugin itself never reads
   * or modifies the provider request body.
   */
  reasoning_effort?: 'low' | 'medium' | 'high'
  reviewer: {
    output_schema_validation: boolean
    evidence_validation: boolean
    coverage_validation: boolean
    scope_chunk_size: number
  }
  /**
   * Runtime observatory: live review-transcript capture and the destructive
   * tool approval gate. Absent → defaults (capture on, approval per `policy`).
   */
  observatory?: {
    /** Persist a review transcript to `.iterate/transcript.json` for the client observatory. */
    capture?: boolean
    /**
     * Approval policy for destructive iterate tools (iterate_fix /
     * iterate_rollback / iterate_prune with dryRun:false /
     * iterate_config with operation:"write").
     * - 'ask': prompt the human through the dsh approval service before running.
     * - 'deny': refuse the call outright (fail-closed).
     * - 'allow': always run (debug/trusted). Default 'ask'.
     */
    approval?: 'ask' | 'deny' | 'allow'
  }
  onboarding?: Record<string, unknown>
  personalization?: Record<string, unknown>
}

/**
 * The decision kinds THIS plugin's own producers write.
 *
 * DISPLAY AND DOCUMENTATION ONLY — never a validity rule. Membership in this list
 * used to be the gate on `iterate_decision_log` appends, and it disagreed with the
 * Python harness's own list (which rejected `round_failed` and `resume` outright):
 * two shells, two closed sets, one shared ledger. The disagreement WAS the bug.
 * Validity is now the kernel's kind GRAMMAR (`DECISION_KIND_PATTERN`,
 * `^[a-z][a-z0-9_]{0,31}$`) — see `src/tools/decision-log.ts` `isDecisionKind` —
 * deliberately open so adding a kind does not need a kernel release, and so a kind
 * produced by either shell is readable by the other.
 */
export const KNOWN_DECISION_KINDS = [
  'round_start',
  'review_result',
  'atomic_fix',
  'architectural_fix',
  'revert',
  'validation',
  'decision',
  'report',
  'round_failed',
  'resume',
] as const

/** One of the kinds this plugin emits itself (a label, not an exhaustive set). */
export type KnownDecisionKind = (typeof KNOWN_DECISION_KINDS)[number]

/**
 * One entry in the append-only decision log — the loop's RECORD shape.
 *
 * This is what a producer hands to `appendDecisionEntry` and what every reader sees
 * back. It is NOT the shape on disk: the ledger stores the kernel's canonical
 * hash-chained entry, and `decision-log.ts` transcribes on the way in
 * (`type`→`kind`, `data`→`payload`, `timestamp`→`createdAt`) and projects back out
 * on the way read (`projectDecisionRecord`).
 *
 * `type` is an open string (kernel grammar) — see {@link KNOWN_DECISION_KINDS} for
 * what this plugin actually emits.
 */
export interface DecisionLogEntry {
  timestamp: string
  round: number
  type: string
  data: Record<string, unknown>
}

/** Result of running a validation command */
export interface ValidationResult {
  command: string
  exitCode: number
  stdout: string
  stderr: string
  timedOut: boolean
  /** True when the caller's AbortSignal fired before the command finished. */
  canceled: boolean
  durationMs: number
}

/**
 * An image (or other visual) attachment threaded into a review.
 *
 * The user/context can attach screenshots, UI mockups, or reproduced-failure
 * images that reviewers should weigh alongside the code. Only ``path`` or
 * ``data`` need be present; ``media_type`` describes ``data`` (base64);
 * ``caption`` supplies human context for the reviewer prompt.
 */
export interface ReviewAttachment {
  /** Local path to the image (resolved relative to the project root). */
  path?: string
  /** Base64-encoded image content (alternative to ``path``). */
  data?: string
  /** MIME type of ``data`` (e.g. image/png, image/jpeg, image/webp). */
  media_type?: string
  /** Short human caption explaining what the attachment shows and why it matters. */
  caption?: string
}

/** A single finding from a dimension review */
export interface ReviewFinding {
  dimension: string
  file: string
  line?: number
  severity: 'critical' | 'high' | 'medium' | 'low'
  summary: string
  failure_scenario: string
  suggested_fix: string
  /** true if the fix fits within atomic thresholds (single file, single function, ≤ max_lines). */
  is_atomic: boolean
}

/** Review report (dry-run or normal mode) */
export interface ReviewReport {
  mode: 'dry-run' | 'normal'
  goal: string
  dimensions: string[]
  maxReviewRounds: number
  rounds: ReviewRound[]
  /** Globally deduped, known-intentional-filtered, severity-sorted findings. */
  findings: ReviewFinding[]
  /**
   * Every file the reviewers self-reported opening (readFiles across rounds).
   * Consumed by the meta-review coverage gate. Optional for back-compat.
   */
  readFiles?: string[]
  convergence: {
    totalRounds: number
    findingsByRound: number[]
    converged: boolean
    stoppedReason: 'converged' | 'max_rounds_reached'
  }
  summary: {
    totalFindings: number
    critical: number
    high: number
    medium: number
    low: number
    byDimension: Record<string, number>
    /** Number of atomic fixes applied so far (normal mode only; absent in dry-run). */
    fixedCount?: number
  }
}

/** One round of review */
export interface ReviewRound {
  round: number
  findings: ReviewFinding[]
  /**
   * Files the reviewer subagents actually opened with read_file (from their
   * `readFiles` output). Threaded through aggregate → report → meta-review so
   * the coverage gate can compare self-reported reads against the assigned
   * inventory. Optional — older callers omit it.
   */
  readFiles?: string[]
}

/** Known intentional entry (filtered out from findings) */
export interface KnownIntentional {
  file: string
  line?: number
  dimension: string
  reason: string
}

/** ─── Fix system ──────────────────────────────────────────────────────────── */

/** A single fix record: one finding → one fix operation on one file. */
export interface FixRecord {
  id: string
  timestamp: string
  round: number
  finding: ReviewFinding
  backupPath: string
  diffSummary: string
  linesAdded: number
  linesRemoved: number
  success: boolean
  error?: string
  /**
   * Unified diff of the applied change (v3.20). Optional so registries written
   * by earlier versions keep loading; bounded by MAX_FIX_DIFF_CHARS.
   */
  diff?: string
}

/** Fix registry metadata (per-round summary). */
export interface FixRegistry {
  rounds: FixRoundRecord[]
}
export interface FixRoundRecord {
  round: number
  fixedCount: number
  failedCount: number
  records: FixRecord[]
}

/** Hunk-level diff for a single file. */
export interface FileDiffHunk {
  oldStart: number
  oldLines: number
  newStart: number
  newLines: number
  content: string
}

/** ─── Checkpoint / resume ─────────────────────────────────────────────────── */

export interface IterationCheckpoint {
  mode: 'dry-run' | 'normal'
  round: number
  maxRounds: number
  fixedCount: number
  architecturalCount: number
  /** How many times this checkpoint has been resumed after an interruption/abort. */
  resumeCount: number
  findings: ReviewFinding[]
  startedAt: string
  updatedAt: string
}

/** ─── Status summary ──────────────────────────────────────────────────────── */

export interface IterationStatus {
  mode: 'dry-run' | 'normal' | null
  currentRound: number
  totalRounds: number
  fixedCount: number
  architecturalCount: number
  findingsCount: number
  totalDecisionLogEntries: number
  hasCheckpoint: boolean
  /** True when a checkpoint is present AND no decision-log entry is newer than
   *  it — i.e. the previous run left a checkpoint and nothing has logged since
   *  (a live run that saved progress keeps `interrupted=false`). */
  interrupted: boolean
  /** How many times the current checkpoint has already been resumed. */
  resumeCount: number
  checkpoint: IterationCheckpoint | null
  lastUpdated: string | null
  /** v3.0: Quality gate snapshot */
  qualityGate?: QualityGateSnapshot
  /** v3.0: Experience bank summary */
  experienceBank?: {
    totalEntries: number
    totalHits: number
  }
  /** v3.0: Defense events summary */
  defenseEvents?: {
    totalEvents: number
    counts: Record<DefenseEventType, number>
  }
  /** v3.0: task_mode from harness */
  taskMode?: 'code' | 'iterate' | null
}

/** ─── Runtime observatory (transcript) ───────────────────────────────────── */

/** Keyboard-control-free direction to steer the running workflow's next round. */
export interface TranscriptNudge {
  /** ISO timestamp the nudge was written. */
  timestamp: string
  /** Free-form steering text injected at the front of the next round's prompt. */
  text: string
}

/** One finding rendered for the observatory (location + evidence kept for jump/triage). */
export interface TranscriptFinding {
  dimension: string
  file: string
  line?: number
  severity: 'critical' | 'high' | 'medium' | 'low'
  summary: string
  failure_scenario?: string
  suggested_fix?: string
  is_atomic?: boolean
  /** True when this finding was already marked known_intentional (filtered from active work). */
  acknowledged?: boolean
}

/** One reviewer sub-agent's visible stream within a round. */
export interface TranscriptThread {
  /** Target dimension the reviewer was asked to review. */
  dimension: string
  /** 1-based attempt within the round (schema-validation retries bump this). */
  attempt: number
  /** Natural-language narration the reviewer produced (F1 message stream). */
  messages: string[]
  /** Files the reviewer opened with read_file (F1 "what it read"). */
  readFiles: string[]
  /** Findings the reviewer produced in this thread. */
  findings: TranscriptFinding[]
}

/** A review round grouping its reviewer threads. */
export interface TranscriptRound {
  round: number
  threads: TranscriptThread[]
}

/** A recorded atomic fix shown in the observatory (F4). */
export interface TranscriptFix {
  id: string
  timestamp: string
  round: number
  file: string
  summary: string
  linesAdded: number
  linesRemoved: number
  success: boolean
  /**
   * Unified diff of the applied change (v3.20, F4 inline diff). Optional:
   * manifests captured before the field existed render the "pull diff" action
   * instead. Bounded by MAX_FIX_DIFF_CHARS.
   */
  diff?: string
}

/** A single decision-log entry in the timeline (F7). */
export interface TranscriptEntry {
  timestamp: string
  round: number
  type: string
  data: Record<string, unknown>
}

/** Checkpoint summary surfaced for resume actions (F5). */
export interface TranscriptCheckpoint {
  mode: 'dry-run' | 'normal' | null
  round: number
  maxRounds: number
  fixedCount: number
  resumeCount: number
  updatedAt: string
}

/**
 * One validation command outcome captured for the observatory.
 *
 * Client/server contract (agreed with the client implementation — do not
 * deviate): every row is `{round, command, exitCode, allowed}` with an
 * optional `rejectReason`. `exitCode` is `null` when the run never produced
 * an exit code; `allowed:false` marks a command that is NOT in
 * `validation.commands` (a config gap, not a code failure).
 */
export interface TranscriptValidation {
  /** 1-based round that ran the command. */
  round: number
  /** The exact command string passed to `iterate_validate`. */
  command: string
  /** Process exit code, or null when unknown/never started. */
  exitCode: number | null
  /** False when the command was rejected by the allow-list (`rejectReason`). */
  allowed: boolean
  /** Why the command was rejected (present only when `allowed` is false). */
  rejectReason?: string
}

/**
 * Serializable runtime-observatory manifest the client renders. Every field is
 * `JsonValue`-safe; the builder caps growth so a long run cannot blow up memory.
 */
export interface TranscriptManifest {
  version: number
  project: string
  /** Stable run identity (v3.23): `session:<id>` when a dsh session exists. */
  runId?: string
  updatedAt: string
  active: boolean
  mode: 'dry-run' | 'normal' | null
  goal: string
  phases: string[]
  round: number
  maxRounds: number
  rounds: TranscriptRound[]
  convergence: number[]
  findings: TranscriptFinding[]
  fixes: TranscriptFix[]
  checkpoint: TranscriptCheckpoint | null
  timeline: TranscriptEntry[]
  nudge: TranscriptNudge | null
  /**
   * Per-round validation outcomes (F6/F8 console). Absent on manifests
   * captured before the field existed; always an array on new captures.
   */
  validations?: TranscriptValidation[]
  approval: {
    active: boolean
    policy: 'ask' | 'deny' | 'allow'
  }
  /** v3.0: task_mode indicator from harness status */
  taskMode?: 'code' | 'iterate' | null
  /** Why the run ended: converged / max_rounds_reached / aborted_by_validation. */
  stoppedReason?: string | null
}

// ─── v3.0: Quality Gate ──────────────────────────────────────────────────────

/** A single dimension's quality gate status. */
export interface QualityGateDimension {
  dimension: string
  convergenceRate: number
  findingsCount: number
  fixedCount: number
  /** 0-100 score based on findings severity and count */
  score: number
  status: 'pass' | 'warn' | 'fail'
}

/** Quality gate snapshot for the current iteration. */
export interface QualityGateSnapshot {
  timestamp: string
  overallStatus: 'pass' | 'fail' | 'pending'
  overallScore: number
  dimensions: QualityGateDimension[]
  verificationPassRate: number
  totalChecks: number
  passedChecks: number
  failedChecks: number
  /** Reason for overall FAIL status, if applicable */
  failReason?: string
  /** Total findings across all dimensions */
  totalFindings: number
  /** Findings by severity */
  criticalCount: number
  highCount: number
  mediumCount: number
  lowCount: number
}

// ─── v3.0: Experience Bank ───────────────────────────────────────────────────

/** A single experience entry in the experience bank. */
export interface ExperienceEntry {
  id: string
  timestamp: string
  dimension: string
  pattern: string
  description: string
  /** The fix that was applied and verified */
  verifiedFix: string
  /** Files involved in this experience */
  files: string[]
  /** How many times this pattern has been encountered */
  hitCount: number
  /** Last time this experience was hit */
  lastHitAt?: string
  /** Tags for categorization */
  tags: string[]
  /** Related finding summary */
  findingSummary: string
  /** Severity of the original finding */
  severity: 'critical' | 'high' | 'medium' | 'low'
}

/** Experience bank state for the project. */
export interface ExperienceBank {
  entries: ExperienceEntry[]
  lastUpdated: string
  totalHits: number
}

// ─── v3.0: Defense Events ────────────────────────────────────────────────────

/** Defense event types */
export type DefenseEventType =
  | 'precondition_failed'
  | 'rollback'
  | 'invariant_violated'
  | 'assumption_falsified'

/** A single defense event recorded during iteration. */
export interface DefenseEvent {
  id: string
  timestamp: string
  round: number
  type: DefenseEventType
  /** What was being checked */
  description: string
  /** The defense that was triggered */
  defense: string
  /** Outcome: what was protected against */
  outcome: string
  /** Optional file/location context */
  file?: string
  line?: number
  /** Severity of the event */
  severity: 'critical' | 'high' | 'medium' | 'low'
}

/** Defense events stream for the current iteration. */
export interface DefenseEventStream {
  events: DefenseEvent[]
  lastUpdated: string
  /** Summary counts by type */
  counts: Record<DefenseEventType, number>
}