/**
 * src/report-render.ts — pure renderers for the portable iterate run report.
 *
 * ONE data model, TWO consumers that must never disagree:
 *   - the `iterate_report` tool (server side), and
 *   - the observatory's "导出报告 / 导出 SARIF / 导出 JSON 报告 / 导出 HTML 报告"
 *     buttons (client side),
 * both call {@link renderRunReportMarkdown} / {@link renderRunReportSarif} /
 * {@link renderRunReportJson} / {@link renderRunReportHtml} on the same
 * normalized {@link RunReportData}.
 *
 * This module is deliberately dependency-free and DOM-free: it is compiled to
 * `dist/` for the server AND inlined into `lib/client.js` by esbuild. It must
 * import NOTHING — importing `lib/parse.js` would drag a file outside `src/`
 * into the server's tsc program and scatter the emit into `dist/src/**`. Every
 * extraction is tolerant: a hand-edited manifest can only ever produce an empty
 * section, never a thrown export.
 *
 * Formats:
 *   - **markdown** — a PR-pasteable run report (header, quality gate, findings,
 *     fixes, validations, defense events, experience bank).
 *   - **sarif**    — SARIF 2.1.0 for CI / GitHub Code Scanning (ruleId =
 *     review dimension, severity → error | warning | note, file+line
 *     locations, suggested fix attached).
 *   - **json**     — the complete normalized run model (see {@link RunReportData})
 *     as a machine-readable JSON document. This is the ONLY format that carries
 *     the full model (findings + fixes + validations + quality gate + experience
 *     bank + defense events) without lossy projection, so CI dashboards and PR
 *     bots can consume the exact same facts the human report shows.
 *   - **html**     — a self-contained single-file HTML report (inline CSS, no
 *     scripts, no external assets) that opens in any browser or can be attached
 *     to a release / PR / handoff. Every rendered field is HTML-escaped, so
 *     hostile finding text can never inject markup.
 */

/** Report formats accepted by the tool and the export buttons. */
export const REPORT_FORMATS = ['markdown', 'sarif', 'json', 'html', 'fence'] as const

/** Fence language Chat renders as the iterate run card (see src/client/fence.ts). */
export const CHAT_FENCE_LANG = 'iterate-report'

/** Severity ordering (lowest index = most severe). */
const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low'] as const

/** One normalized finding. */
export interface ReportFinding {
  dimension: string
  file: string
  line: number
  severity: string
  summary: string
  failureScenario: string
  suggestedFix: string
  isAtomic: boolean
  acknowledged: boolean
}

/** One normalized applied fix. */
export interface ReportFix {
  round: number
  file: string
  summary: string
  linesAdded: number
  linesRemoved: number
  success: boolean
}

/** One normalized validation outcome. */
export interface ReportValidation {
  round: number
  command: string
  exitCode: number | null
  allowed: boolean
  rejectReason: string
}

/** The one shape both renderers consume. */
export interface RunReportData {
  project: string
  goal: string
  mode: string | null
  taskMode: string | null
  round: number
  maxRounds: number
  active: boolean
  stoppedReason: string | null
  updatedAt: string
  convergence: number[]
  findings: ReportFinding[]
  severityCounts: { critical: number; high: number; medium: number; low: number }
  fixes: ReportFix[]
  validations: ReportValidation[]
  qualityGate: Record<string, unknown> | null
  experienceBank: Record<string, unknown> | null
  defenseEvents: Record<string, unknown> | null
}

/** Options accepted by both renderers. */
export interface ReportRenderOptions {
  lang?: 'zh' | 'en'
  now?: string
  toolVersion?: string
  informationUri?: string
}

/** Human labels for the report, keyed by language. */
const REPORT_LABELS: Record<'en' | 'zh', Record<string, string>> = {
  en: {
    title: 'iterate run report',
    project: 'Project',
    goal: 'Goal',
    mode: 'Mode',
    status: 'Status',
    round: 'Round',
    updated: 'Updated',
    converged: 'converged',
    running: 'running',
    stopped: 'stopped',
    qualityGate: 'Quality gate',
    overall: 'Overall',
    verification: 'Verification',
    dimension: 'Dimension',
    qstatus: 'Status',
    score: 'Score',
    findingsCount: 'Findings',
    fixed: 'Fixed',
    convergence: 'Convergence',
    findings: 'Findings',
    severity: 'Severity',
    location: 'Location',
    summary: 'Summary',
    defensiveType: 'Type',
    none: '_none_',
    fixes: 'Fixes',
    file: 'File',
    delta: 'Δ',
    result: 'Result',
    applied: 'applied',
    failed: 'failed',
    validations: 'Validations',
    command: 'Command',
    exit: 'Exit',
    allowed: 'Allowed',
    yes: 'yes',
    no: 'no',
    defenseEvents: 'Defense events',
    experienceBank: 'Experience bank',
    hits: 'hits',
    entries: 'entries',
    generatedAt: 'Generated at',
    notRecorded: 'not recorded',
    failureScenario: 'Failure scenario',
    suggestedFix: 'Suggested fix',
    empty: 'No records',
    fixesApplied: 'Fixes applied',
    validationsPassed: 'Validations passed',
    severityMix: 'Severity mix',
    perRound: 'Findings per round',
  },
  zh: {
    title: 'iterate 运行报告',
    project: '项目',
    goal: '目标',
    mode: '模式',
    status: '状态',
    round: '轮次',
    updated: '更新时间',
    converged: '已收敛',
    running: '运行中',
    stopped: '已结束',
    qualityGate: '质量门禁',
    overall: '总体',
    verification: '验证',
    dimension: '维度',
    qstatus: '状态',
    score: '得分',
    findingsCount: '发现数',
    fixed: '已修复',
    convergence: '收敛率',
    findings: '发现',
    severity: '严重度',
    location: '位置',
    summary: '摘要',
    defensiveType: '类型',
    none: '无',
    fixes: '修复',
    file: '文件',
    delta: '变更',
    result: '结果',
    applied: '成功',
    failed: '失败',
    validations: '验证',
    command: '命令',
    exit: '退出码',
    allowed: '已授权',
    yes: '是',
    no: '否',
    defenseEvents: '防御事件',
    experienceBank: '经验银行',
    hits: '命中',
    entries: '条目',
    generatedAt: '生成时间',
    notRecorded: '未记录',
    failureScenario: '失败场景',
    suggestedFix: '建议修复',
    empty: '暂无记录',
    fixesApplied: '已应用修复',
    validationsPassed: '验证通过',
    severityMix: '严重度分布',
    perRound: '每轮发现数',
  },
}

function reportLabels(lang: 'zh' | 'en'): Record<string, string> {
  return lang === 'en' ? REPORT_LABELS.en : REPORT_LABELS.zh
}

/** Proxy-safe object read (never lets a hostile getter trap throw). */
function get(source: unknown, key: string): unknown {
  if (!source || typeof source !== 'object') return undefined
  try {
    return (source as Record<string, unknown>)[key]
  } catch {
    return undefined
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

/** Non-negative integer (floors fractions); 0 for anything else. */
function asInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/** Escape a value for a Markdown table cell / inline text. */
function mdCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value)
  return s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim()
}

/** Severity of a finding, defaulting to the least-severe bucket. */
function findingSeverity(f: unknown): string {
  const s = get(f, 'severity')
  return typeof s === 'string' && (SEVERITY_ORDER as readonly string[]).includes(s) ? s : 'low'
}

/** Repo-relative POSIX uri for SARIF artifact locations. */
function sarifUri(file: unknown): string {
  const s = typeof file === 'string' ? file.trim() : ''
  if (!s) return ''
  return s.replace(/\\/g, '/').replace(/^\.\//, '')
}

/** SARIF result level for an iterate severity. */
export function sarifLevel(severity: string): 'error' | 'warning' | 'note' {
  if (severity === 'critical' || severity === 'high') return 'error'
  if (severity === 'medium') return 'warning'
  return 'note'
}

/**
 * Normalize a manifest (+ the pulled disk artifacts) into ONE shape. Pure;
 * tolerates junk at every field.
 */
export function buildRunReportData(
  manifest: unknown,
  extra?: { qualityGate?: unknown; experienceBank?: unknown; defenseEvents?: unknown } | null,
): RunReportData {
  const src = asObject(manifest) ?? {}
  const ex = asObject(extra)
  const qg = asObject(get(ex, 'qualityGate'))
  const bank = asObject(get(ex, 'experienceBank'))
  const defense = asObject(get(ex, 'defenseEvents'))

  const findings: ReportFinding[] = asArray(get(src, 'findings')).map((f) => ({
    dimension: asString(get(f, 'dimension')),
    file: asString(get(f, 'file')),
    line: asInt(get(f, 'line')),
    severity: findingSeverity(f),
    summary: asString(get(f, 'summary')),
    failureScenario: asString(get(f, 'failure_scenario')),
    suggestedFix: asString(get(f, 'suggested_fix')),
    isAtomic: get(f, 'is_atomic') === true,
    acknowledged: get(f, 'acknowledged') === true,
  }))
  findings.sort(
    (a, b) =>
      (SEVERITY_ORDER as readonly string[]).indexOf(a.severity) -
      (SEVERITY_ORDER as readonly string[]).indexOf(b.severity),
  )

  const fixes: ReportFix[] = asArray(get(src, 'fixes')).map((f) => ({
    round: asNumber(get(f, 'round')),
    file: asString(get(f, 'file')),
    summary: asString(get(f, 'summary')),
    linesAdded: asNumber(get(f, 'linesAdded')),
    linesRemoved: asNumber(get(f, 'linesRemoved')),
    success: get(f, 'success') !== false,
  }))

  const validations: ReportValidation[] = asArray(get(src, 'validations')).map((v) => ({
    round: asNumber(get(v, 'round')),
    command: asString(get(v, 'command')),
    exitCode: typeof get(v, 'exitCode') === 'number' ? asInt(get(v, 'exitCode')) : null,
    allowed: get(v, 'allowed') === true,
    rejectReason: asString(get(v, 'rejectReason')),
  }))

  const severityCounts = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const f of findings) {
    const key = f.severity as keyof typeof severityCounts
    if (key in severityCounts) severityCounts[key] += 1
  }

  const mode = get(src, 'mode')
  const taskMode = get(src, 'taskMode')
  const stoppedReason = get(src, 'stoppedReason')

  return {
    project: asString(get(src, 'project')),
    goal: asString(get(src, 'goal')),
    mode: mode === 'normal' || mode === 'dry-run' ? mode : null,
    taskMode: taskMode === 'code' || taskMode === 'iterate' ? taskMode : null,
    round: asNumber(get(src, 'round')),
    maxRounds: asNumber(get(src, 'maxRounds')),
    // An ABSENT `active` means "no run / unknown", not "running": a missing or
    // empty transcript used to render a live, pulsing run at round 0. The
    // transcript builder always writes an explicit boolean, so a strict `true`
    // only ever loses the phantom run, never a real one.
    active: get(src, 'active') === true,
    stoppedReason: typeof stoppedReason === 'string' && stoppedReason ? stoppedReason : null,
    updatedAt: asString(get(src, 'updatedAt')),
    convergence: asArray(get(src, 'convergence')).filter(
      (n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0,
    ),
    findings,
    severityCounts,
    fixes,
    validations,
    qualityGate: qg,
    experienceBank: bank,
    defenseEvents: defense,
  }
}

/** One-line human status for the report header. */
function reportStatus(data: RunReportData, labels: Record<string, string>): string {
  if (data.active === true) return labels.running!
  if (data.stoppedReason) return `${labels.stopped} · ${data.stoppedReason}`
  return labels.stopped!
}

/** Render a PR-pasteable Markdown run report. */
export function renderRunReportMarkdown(
  manifest: unknown,
  extra?: { qualityGate?: unknown; experienceBank?: unknown; defenseEvents?: unknown } | null,
  opts?: ReportRenderOptions,
): string {
  const data = buildRunReportData(manifest, extra)
  const o = opts ?? {}
  const labels = reportLabels(o.lang === 'en' ? 'en' : 'zh')
  const when = o.now && o.now ? o.now : new Date().toISOString()
  const lines: string[] = []

  lines.push(`# ${labels.title}`)
  lines.push('')
  lines.push(`- **${labels.project}**: \`${mdCell(data.project || labels.notRecorded)}\``)
  if (data.goal) lines.push(`- **${labels.goal}**: ${mdCell(data.goal)}`)
  lines.push(
    `- **${labels.mode}**: ${mdCell(data.mode || labels.notRecorded)}${data.taskMode ? ` · task_mode: ${data.taskMode}` : ''}`,
  )
  const roundText = data.maxRounds > 0 ? `${data.round}/${data.maxRounds}` : String(data.round)
  lines.push(`- **${labels.round}**: ${mdCell(roundText)} · **${labels.status}**: ${mdCell(reportStatus(data, labels))}`)
  lines.push(`- **${labels.updated}**: ${mdCell(data.updatedAt || when)}`)
  lines.push(`- **${labels.generatedAt}**: ${mdCell(when)}`)
  lines.push('')

  // ── Quality gate ──
  const qg = data.qualityGate
  if (qg) {
    lines.push(`## ${labels.qualityGate}`)
    lines.push('')
    const status = typeof qg.overallStatus === 'string' ? qg.overallStatus.toUpperCase() : 'PENDING'
    lines.push(`- **${labels.overall}**: ${mdCell(status)} (${labels.score} ${asNumber(qg.overallScore)})`)
    lines.push(
      `- **${labels.verification}**: ${asNumber(qg.passedChecks)}/${asNumber(qg.totalChecks)} (${asNumber(qg.verificationPassRate)}%)`,
    )
    if (typeof qg.failReason === 'string' && qg.failReason) {
      lines.push(`- ${labels.status}: ${mdCell(qg.failReason)}`)
    }
    lines.push('')
    const dims = asArray(qg.dimensions)
    if (dims.length > 0) {
      lines.push(
        `| ${labels.dimension} | ${labels.qstatus} | ${labels.score} | ${labels.findingsCount} | ${labels.fixed} | ${labels.convergence} |`,
      )
      lines.push('| --- | --- | --- | --- | --- | --- |')
      for (const d of dims) {
        lines.push(
          `| ${mdCell(get(d, 'dimension'))} | ${mdCell(get(d, 'status'))} | ${mdCell(get(d, 'score'))} | ${mdCell(get(d, 'findingsCount'))} | ${mdCell(get(d, 'fixedCount'))} | ${mdCell(get(d, 'convergenceRate'))}% |`,
        )
      }
      lines.push('')
    }
  }

  // ── Findings ──
  lines.push(`## ${labels.findings} (${data.findings.length})`)
  lines.push('')
  if (data.findings.length === 0) {
    lines.push(labels.none!)
  } else {
    lines.push(`| ${labels.severity} | ${labels.dimension} | ${labels.location} | ${labels.summary} |`)
    lines.push('| --- | --- | --- | --- |')
    for (const f of data.findings) {
      const loc = f.file ? `${f.file}${f.line > 0 ? `:${f.line}` : ''}` : ''
      lines.push(`| ${mdCell(f.severity)} | ${mdCell(f.dimension)} | ${mdCell(loc)} | ${mdCell(f.summary)} |`)
    }
  }
  lines.push('')

  // ── Fixes ──
  lines.push(`## ${labels.fixes} (${data.fixes.length})`)
  lines.push('')
  if (data.fixes.length === 0) {
    lines.push(labels.none!)
  } else {
    lines.push(`| # | ${labels.file} | ${labels.delta} | ${labels.result} | ${labels.summary} |`)
    lines.push('| --- | --- | --- | --- | --- |')
    for (const f of data.fixes) {
      lines.push(
        `| ${mdCell(f.round)} | ${mdCell(f.file)} | ${mdCell(`+${f.linesAdded}/-${f.linesRemoved}`)} | ${f.success ? labels.applied : labels.failed} | ${mdCell(f.summary)} |`,
      )
    }
  }
  lines.push('')

  // ── Validations ──
  if (data.validations.length > 0) {
    lines.push(`## ${labels.validations}`)
    lines.push('')
    lines.push(`| # | ${labels.command} | ${labels.exit} | ${labels.allowed} |`)
    lines.push('| --- | --- | --- | --- |')
    for (const v of data.validations) {
      lines.push(
        `| ${mdCell(v.round)} | \`${mdCell(v.command)}\` | ${v.exitCode === null ? '—' : mdCell(v.exitCode)} | ${v.allowed ? labels.yes : labels.no} |`,
      )
    }
    lines.push('')
  }

  // ── Defense events ──
  const deEvents = asArray(get(data.defenseEvents, 'events'))
  if (deEvents.length > 0) {
    lines.push(`## ${labels.defenseEvents} (${deEvents.length})`)
    lines.push('')
    lines.push(`| ${labels.severity} | ${labels.defensiveType} | ${labels.round} | ${labels.summary} |`)
    lines.push('| --- | --- | --- | --- |')
    for (const e of deEvents) {
      lines.push(
        `| ${mdCell(get(e, 'severity'))} | ${mdCell(get(e, 'type'))} | ${mdCell(get(e, 'round'))} | ${mdCell(get(e, 'description') || get(e, 'outcome'))} |`,
      )
    }
    lines.push('')
  }

  // ── Experience bank ──
  const entries = asArray(get(data.experienceBank, 'entries'))
  if (entries.length > 0) {
    const totalHits = asNumber(get(data.experienceBank, 'totalHits'))
    lines.push(`## ${labels.experienceBank} (${entries.length} ${labels.entries}, ${totalHits} ${labels.hits})`)
    lines.push('')
    for (const e of entries) {
      lines.push(
        `- **[${mdCell(get(e, 'id'))}]** ${mdCell(get(e, 'pattern'))} — ${mdCell(get(e, 'description'))} (${labels.hits}: ${mdCell(get(e, 'hitCount'))})`,
      )
    }
    lines.push('')
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}

/** Escape a value for HTML text and quoted-attribute contexts. */
function escHtml(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value)
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Whitelisted CSS modifier for a severity value (never reflects raw input). */
function severityClass(value: unknown): string {
  const s = typeof value === 'string' ? value : ''
  return (SEVERITY_ORDER as readonly string[]).includes(s) ? s : 'low'
}

/** Self-contained inline stylesheet for the HTML report (no external assets). */
const HTML_REPORT_CSS = `
:root{color-scheme:light dark;--bg:#f6f7f9;--surface:#ffffff;--surface-2:#f0f2f5;--text:#18202c;--muted:#5b6675;--border:#dde2e9;--accent:#2f6fed;--critical:#c62828;--high:#d95a00;--medium:#a67c00;--low:#3d7a4a;--pass:#1f7a3d;--fail:#c62828;--warn:#a67c00;--shadow:0 1px 2px rgba(16,24,40,.06),0 4px 14px rgba(16,24,40,.05)}
@media (prefers-color-scheme:dark){:root{--bg:#10141a;--surface:#181e27;--surface-2:#1f2732;--text:#e7ecf2;--muted:#9aa7b8;--border:#2c3644;--accent:#6ea0ff;--critical:#ff6b6b;--high:#ff9a45;--medium:#e6c14a;--low:#6fce8b;--pass:#5ecf85;--fail:#ff6b6b;--warn:#e6c14a;--shadow:none}}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:var(--bg);color:var(--text);font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
main.report{max-width:1060px;margin:0 auto;padding:32px 24px 48px}
header.hero{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:26px 28px;box-shadow:var(--shadow)}
.eyebrow{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600}
h1{font-size:26px;line-height:1.25;margin:8px 0 6px;letter-spacing:-.01em}
h2{font-size:16px;margin:0 0 14px;letter-spacing:-.005em;display:flex;align-items:baseline;gap:8px}
h2 .count{color:var(--muted);font-weight:500;font-size:13px}
.goal{margin:0 0 14px;color:var(--muted);max-width:78ch;white-space:pre-wrap;overflow-wrap:anywhere}
.badges{display:flex;flex-wrap:wrap;gap:8px}
.badge{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--border);background:var(--surface-2);border-radius:999px;padding:3px 11px;font-size:12px;font-weight:600;max-width:100%;overflow-wrap:anywhere}
.badge.running{color:var(--accent);border-color:color-mix(in srgb,var(--accent) 35%,var(--border))}
.badge.pass{color:var(--pass);border-color:color-mix(in srgb,var(--pass) 35%,var(--border))}
.badge.fail{color:var(--fail);border-color:color-mix(in srgb,var(--fail) 35%,var(--border))}
.badge.warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 35%,var(--border))}
section.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:22px 24px;margin-top:18px;box-shadow:var(--shadow)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.metric{background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:12px 14px;min-width:0}
.metric .k{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);font-weight:600}
.metric .v{font-size:21px;font-weight:700;margin-top:3px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.metric .sub{font-size:12px;color:var(--muted);margin-top:2px}
.meta-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px 22px;margin:0;padding:0;list-style:none}
.meta-list li{display:flex;gap:8px;flex-wrap:wrap;min-width:0}
.meta-list .k{color:var(--muted);flex:none}
.meta-list .v{overflow-wrap:anywhere;min-width:0}
.chart{display:flex;flex-direction:column;gap:7px}
.chart-row{display:grid;grid-template-columns:56px 1fr 42px;align-items:center;gap:10px;font-size:12px}
.chart-row .lbl{color:var(--muted);font-variant-numeric:tabular-nums}
.chart-row .track{height:12px;border-radius:6px;background:var(--surface-2);overflow:hidden}
.chart-row .bar{height:100%;border-radius:6px;background:var(--accent);min-width:2px}
.chart-row .val{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
.table-wrap{overflow-x:auto;border:1px solid var(--border);border-radius:10px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;vertical-align:top;padding:9px 11px;border-bottom:1px solid var(--border);overflow-wrap:anywhere}
th{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);background:var(--surface-2);font-weight:600;white-space:nowrap}
tr:last-child td{border-bottom:none}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}
.pill{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;letter-spacing:.02em;text-transform:lowercase;border:1px solid transparent;white-space:nowrap}
.sev-critical{color:var(--critical);background:color-mix(in srgb,var(--critical) 12%,transparent);border-color:color-mix(in srgb,var(--critical) 35%,transparent)}
.sev-high{color:var(--high);background:color-mix(in srgb,var(--high) 12%,transparent);border-color:color-mix(in srgb,var(--high) 35%,transparent)}
.sev-medium{color:var(--medium);background:color-mix(in srgb,var(--medium) 14%,transparent);border-color:color-mix(in srgb,var(--medium) 35%,transparent)}
.sev-low{color:var(--low);background:color-mix(in srgb,var(--low) 12%,transparent);border-color:color-mix(in srgb,var(--low) 35%,transparent)}
.ok{color:var(--pass)}.bad{color:var(--fail)}
.sub{color:var(--muted);font-size:12px;margin-top:3px;white-space:pre-wrap}
.fixline{color:var(--muted);font-size:12px;margin-top:3px}
.fixline b{color:var(--text);font-weight:600}
.empty{color:var(--muted);font-style:italic}
ul.entries{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px}
ul.entries li{border:1px solid var(--border);border-radius:9px;padding:9px 12px;overflow-wrap:anywhere}
ul.entries .id{font-weight:700;margin-right:6px}
ul.entries .hits{color:var(--muted);font-size:12px;margin-left:8px}
footer{margin-top:20px;color:var(--muted);font-size:12px;text-align:center}
@media (max-width:640px){main.report{padding:16px 12px 32px}header.hero,section.card{padding:16px 14px;border-radius:12px}h1{font-size:21px}}
@media print{body{background:#fff}main.report{max-width:none;padding:0}header.hero,section.card{box-shadow:none;break-inside:avoid}section.card{margin-top:12px}}
`.trim()

/**
 * Render a self-contained single-file HTML report from the same normalized
 * data as the Markdown / JSON / SARIF exports.
 *
 * The document has NO scripts and loads NO external assets (inline CSS only),
 * so it opens offline, renders identically in every browser, and can be
 * attached to a PR / release note / handoff. Every value is HTML-escaped and
 * every CSS class is chosen from a fixed allowlist — a hostile finding or
 * project name can never inject markup or styles.
 */
export function renderRunReportHtml(
  manifest: unknown,
  extra?: { qualityGate?: unknown; experienceBank?: unknown; defenseEvents?: unknown } | null,
  opts?: ReportRenderOptions,
): string {
  const data = buildRunReportData(manifest, extra)
  const o = opts ?? {}
  const lang: 'zh' | 'en' = o.lang === 'en' ? 'en' : 'zh'
  const labels = reportLabels(lang)
  const when = o.now && o.now ? o.now : new Date().toISOString()
  const htmlLang = lang === 'zh' ? 'zh-CN' : 'en'

  // Header meta: project / mode / round / status / updated / generated.
  const projectText = data.project || labels.notRecorded!
  const modeText = data.mode || labels.notRecorded!
  const roundText = data.maxRounds > 0 ? `${data.round}/${data.maxRounds}` : String(data.round)
  const statusText = reportStatus(data, labels)

  // Summary metrics.
  const totalFindings = data.findings.length
  const fixesApplied = data.fixes.filter((f) => f.success).length
  const fixesFailed = data.fixes.length - fixesApplied
  const validationPassed = data.validations.filter((v) => v.exitCode === 0).length
  const validationTotal = data.validations.length
  const qg = data.qualityGate
  const qgStatusRaw = qg && typeof qg.overallStatus === 'string' ? qg.overallStatus.toLowerCase() : ''
  const qgStatusText = qgStatusRaw ? qgStatusRaw.toUpperCase() : 'PENDING'
  const qgClass = qgStatusRaw === 'pass' ? 'pass' : qgStatusRaw === 'fail' ? 'fail' : 'warn'
  const qgScore = qg ? asNumber(qg.overallScore) : null
  const entries = asArray(get(data.experienceBank, 'entries'))
  const totalHits = asNumber(get(data.experienceBank, 'totalHits'))
  const defenseEvents = asArray(get(data.defenseEvents, 'events'))

  const out: string[] = []
  out.push('<!DOCTYPE html>')
  out.push(`<html lang="${htmlLang}">`)
  out.push('<head>')
  out.push('<meta charset="utf-8">')
  out.push('<meta name="viewport" content="width=device-width, initial-scale=1">')
  out.push('<meta name="generator" content="iterate-plugin">')
  out.push(`<title>${escHtml(`${labels.title} · ${projectText}`)}</title>`)
  out.push(`<style>${HTML_REPORT_CSS}</style>`)
  out.push('</head>')
  out.push('<body>')
  out.push('<main class="report">')

  // ── Hero ──
  out.push('<header class="hero">')
  out.push(`<div class="eyebrow">iterate-plugin${o.toolVersion ? ` · v${escHtml(o.toolVersion)}` : ''} · ${escHtml(labels.generatedAt)}: ${escHtml(when)}</div>`)
  out.push(`<h1>${escHtml(labels.title)}</h1>`)
  if (data.goal) out.push(`<p class="goal">${escHtml(data.goal)}</p>`)
  out.push('<div class="badges">')
  out.push(`<span class="badge ${data.active ? 'running' : ''}">${escHtml(statusText)}</span>`)
  out.push(`<span class="badge">${escHtml(labels.mode)}: ${escHtml(modeText)}${data.taskMode ? ` · task_mode: ${escHtml(data.taskMode)}` : ''}</span>`)
  out.push(`<span class="badge">${escHtml(labels.round)}: ${escHtml(roundText)}</span>`)
  if (qg) out.push(`<span class="badge ${qgClass}">${escHtml(labels.qualityGate)}: ${escHtml(qgStatusText)}</span>`)
  out.push('</div>')
  out.push('</header>')

  // ── Summary metrics ──
  out.push('<section class="card">')
  out.push('<div class="grid">')
  out.push(
    `<div class="metric"><div class="k">${escHtml(labels.findings)}</div><div class="v">${totalFindings}</div>` +
      `<div class="sub">${escHtml(labels.severityMix)}: C ${data.severityCounts.critical} · H ${data.severityCounts.high} · M ${data.severityCounts.medium} · L ${data.severityCounts.low}</div></div>`,
  )
  out.push(
    `<div class="metric"><div class="k">${escHtml(labels.fixesApplied)}</div><div class="v">${fixesApplied}/${data.fixes.length}</div>` +
      `<div class="sub">${escHtml(labels.failed)}: ${fixesFailed}</div></div>`,
  )
  out.push(
    `<div class="metric"><div class="k">${escHtml(labels.validationsPassed)}</div><div class="v">${validationTotal > 0 ? `${validationPassed}/${validationTotal}` : '—'}</div>` +
      `<div class="sub">${escHtml(labels.verification)}: ${qg ? `${asNumber(qg.passedChecks)}/${asNumber(qg.totalChecks)} (${asNumber(qg.verificationPassRate)}%)` : escHtml(labels.notRecorded!)}</div></div>`,
  )
  out.push(
    `<div class="metric"><div class="k">${escHtml(labels.qualityGate)}</div><div class="v ${qg ? (qgClass === 'pass' ? 'ok' : qgClass === 'fail' ? 'bad' : '') : ''}">${qg ? escHtml(qgStatusText) : '—'}</div>` +
      `<div class="sub">${escHtml(labels.score)}: ${qgScore === null ? '—' : qgScore}</div></div>`,
  )
  out.push(
    `<div class="metric"><div class="k">${escHtml(labels.experienceBank)}</div><div class="v">${entries.length}</div>` +
      `<div class="sub">${escHtml(labels.entries)} · ${totalHits} ${escHtml(labels.hits)}</div></div>`,
  )
  out.push('</div>')
  out.push('</section>')

  // ── Convergence ──
  if (data.convergence.length > 0) {
    const maxValue = Math.max(1, ...data.convergence)
    out.push('<section class="card">')
    out.push(`<h2>${escHtml(labels.convergence)} <span class="count">${escHtml(labels.perRound)}</span></h2>`)
    out.push('<div class="chart">')
    data.convergence.forEach((value, index) => {
      const pct = Math.max(0, Math.min(100, Math.round((value / maxValue) * 100)))
      out.push(
        `<div class="chart-row"><span class="lbl">#${index + 1}</span>` +
          `<span class="track"><span class="bar" style="width:${pct}%"></span></span>` +
          `<span class="val">${value}</span></div>`,
      )
    })
    out.push('</div>')
    out.push('</section>')
  }

  // ── Quality gate ──
  if (qg) {
    out.push('<section class="card">')
    out.push(`<h2>${escHtml(labels.qualityGate)}</h2>`)
    out.push('<ul class="meta-list">')
    out.push(`<li><span class="k">${escHtml(labels.overall)}</span><span class="v">${escHtml(qgStatusText)} · ${escHtml(labels.score)} ${qgScore ?? 0}</span></li>`)
    out.push(
      `<li><span class="k">${escHtml(labels.verification)}</span><span class="v">${asNumber(qg.passedChecks)}/${asNumber(qg.totalChecks)} (${asNumber(qg.verificationPassRate)}%)</span></li>`,
    )
    if (typeof qg.failReason === 'string' && qg.failReason) {
      out.push(`<li><span class="k">${escHtml(labels.status)}</span><span class="v">${escHtml(qg.failReason)}</span></li>`)
    }
    out.push('</ul>')
    const dims = asArray(qg.dimensions)
    if (dims.length > 0) {
      out.push('<div class="table-wrap" style="margin-top:14px"><table>')
      out.push(
        `<thead><tr><th>${escHtml(labels.dimension)}</th><th>${escHtml(labels.qstatus)}</th><th class="num">${escHtml(labels.score)}</th>` +
          `<th class="num">${escHtml(labels.findingsCount)}</th><th class="num">${escHtml(labels.fixed)}</th><th class="num">${escHtml(labels.convergence)}</th></tr></thead>`,
      )
      out.push('<tbody>')
      for (const d of dims) {
        const dimStatus = asString(get(d, 'status')).toLowerCase()
        const dimClass = dimStatus === 'pass' ? 'ok' : dimStatus === 'fail' ? 'bad' : ''
        out.push(
          `<tr><td>${escHtml(get(d, 'dimension'))}</td><td class="${dimClass}">${escHtml(dimStatus)}</td>` +
            `<td class="num">${escHtml(get(d, 'score'))}</td><td class="num">${escHtml(get(d, 'findingsCount'))}</td>` +
            `<td class="num">${escHtml(get(d, 'fixedCount'))}</td><td class="num">${escHtml(get(d, 'convergenceRate'))}%</td></tr>`,
        )
      }
      out.push('</tbody></table></div>')
    }
    out.push('</section>')
  }

  // ── Findings ──
  out.push('<section class="card">')
  out.push(`<h2>${escHtml(labels.findings)} <span class="count">${totalFindings}</span></h2>`)
  if (totalFindings === 0) {
    out.push(`<p class="empty">${escHtml(labels.empty!)}</p>`)
  } else {
    out.push('<div class="table-wrap"><table>')
    out.push(
      `<thead><tr><th>${escHtml(labels.severity)}</th><th>${escHtml(labels.dimension)}</th><th>${escHtml(labels.location)}</th><th>${escHtml(labels.summary)}</th></tr></thead>`,
    )
    out.push('<tbody>')
    for (const f of data.findings) {
      const loc = f.file ? `${f.file}${f.line > 0 ? `:${f.line}` : ''}` : '—'
      const detail =
        (f.failureScenario ? `<div class="sub">${escHtml(labels.failureScenario)}: ${escHtml(f.failureScenario)}</div>` : '') +
        (f.suggestedFix ? `<div class="fixline"><b>${escHtml(labels.suggestedFix)}:</b> ${escHtml(f.suggestedFix)}</div>` : '')
      out.push(
        `<tr><td><span class="pill sev-${severityClass(f.severity)}">${escHtml(f.severity)}</span></td>` +
          `<td>${escHtml(f.dimension)}</td><td class="mono">${escHtml(loc)}</td>` +
          `<td>${escHtml(f.summary)}${detail}</td></tr>`,
      )
    }
    out.push('</tbody></table></div>')
  }
  out.push('</section>')

  // ── Fixes ──
  out.push('<section class="card">')
  out.push(`<h2>${escHtml(labels.fixes)} <span class="count">${data.fixes.length}</span></h2>`)
  if (data.fixes.length === 0) {
    out.push(`<p class="empty">${escHtml(labels.empty!)}</p>`)
  } else {
    out.push('<div class="table-wrap"><table>')
    out.push(
      `<thead><tr><th class="num">#</th><th>${escHtml(labels.file)}</th><th class="num">${escHtml(labels.delta)}</th><th>${escHtml(labels.result)}</th><th>${escHtml(labels.summary)}</th></tr></thead>`,
    )
    out.push('<tbody>')
    for (const f of data.fixes) {
      out.push(
        `<tr><td class="num">${f.round}</td><td class="mono">${escHtml(f.file)}</td>` +
          `<td class="num">+${f.linesAdded}/-${f.linesRemoved}</td>` +
          `<td class="${f.success ? 'ok' : 'bad'}">${escHtml(f.success ? labels.applied! : labels.failed!)}</td>` +
          `<td>${escHtml(f.summary)}</td></tr>`,
      )
    }
    out.push('</tbody></table></div>')
  }
  out.push('</section>')

  // ── Validations ──
  if (data.validations.length > 0) {
    out.push('<section class="card">')
    out.push(`<h2>${escHtml(labels.validations)} <span class="count">${data.validations.length}</span></h2>`)
    out.push('<div class="table-wrap"><table>')
    out.push(
      `<thead><tr><th class="num">#</th><th>${escHtml(labels.command)}</th><th class="num">${escHtml(labels.exit)}</th><th>${escHtml(labels.allowed)}</th><th>${escHtml(labels.status)}</th></tr></thead>`,
    )
    out.push('<tbody>')
    for (const v of data.validations) {
      const exitClass = v.exitCode === null ? '' : v.exitCode === 0 ? 'ok' : 'bad'
      const note = v.rejectReason || ''
      out.push(
        `<tr><td class="num">${v.round}</td><td class="mono">${escHtml(v.command)}</td>` +
          `<td class="num ${exitClass}">${v.exitCode === null ? '—' : v.exitCode}</td>` +
          `<td>${escHtml(v.allowed ? labels.yes! : labels.no!)}</td><td>${escHtml(note || '—')}</td></tr>`,
      )
    }
    out.push('</tbody></table></div>')
    out.push('</section>')
  }

  // ── Defense events ──
  if (defenseEvents.length > 0) {
    out.push('<section class="card">')
    out.push(`<h2>${escHtml(labels.defenseEvents)} <span class="count">${defenseEvents.length}</span></h2>`)
    out.push('<div class="table-wrap"><table>')
    out.push(
      `<thead><tr><th>${escHtml(labels.severity)}</th><th>${escHtml(labels.defensiveType)}</th><th class="num">${escHtml(labels.round)}</th><th>${escHtml(labels.summary)}</th></tr></thead>`,
    )
    out.push('<tbody>')
    for (const e of defenseEvents) {
      const evSeverity = asString(get(e, 'severity'))
      const desc = asString(get(e, 'description')) || asString(get(e, 'outcome'))
      out.push(
        `<tr><td><span class="pill sev-${severityClass(evSeverity)}">${escHtml(evSeverity || 'low')}</span></td>` +
          `<td>${escHtml(get(e, 'type'))}</td><td class="num">${escHtml(get(e, 'round'))}</td><td>${escHtml(desc)}</td></tr>`,
      )
    }
    out.push('</tbody></table></div>')
    out.push('</section>')
  }

  // ── Experience bank ──
  if (entries.length > 0) {
    out.push('<section class="card">')
    out.push(
      `<h2>${escHtml(labels.experienceBank)} <span class="count">${entries.length} ${escHtml(labels.entries)} · ${totalHits} ${escHtml(labels.hits)}</span></h2>`,
    )
    out.push('<ul class="entries">')
    for (const e of entries) {
      out.push(
        `<li><span class="id">[${escHtml(get(e, 'id'))}]</span>${escHtml(get(e, 'pattern'))}` +
          ` — ${escHtml(get(e, 'description'))}<span class="hits">${escHtml(labels.hits)}: ${escHtml(get(e, 'hitCount'))}</span></li>`,
      )
    }
    out.push('</ul>')
    out.push('</section>')
  }

  out.push(`<footer>${escHtml(labels.generatedBy ?? 'iterate-plugin')} · ${escHtml(labels.generatedAt)}: ${escHtml(when)}</footer>`)
  out.push('</main>')
  out.push('</body>')
  out.push('</html>')
  return out.join('\n') + '\n'
}

/** A SARIF 2.1.0 log (structurally typed; not a full SARIF model). */
export interface SarifLog {
  $schema: string
  version: string
  runs: Array<Record<string, unknown>>
}

/** Render a SARIF 2.1.0 document from the same normalized data. */
export function renderRunReportSarif(
  manifest: unknown,
  extra?: { qualityGate?: unknown; experienceBank?: unknown; defenseEvents?: unknown } | null,
  opts?: ReportRenderOptions,
): SarifLog {
  const data = buildRunReportData(manifest, extra)
  const o = opts ?? {}
  const rules: Array<Record<string, unknown>> = []
  const seenRules = new Set<string>()
  for (const f of data.findings) {
    const id = f.dimension || 'review'
    if (seenRules.has(id)) continue
    seenRules.add(id)
    rules.push({
      id,
      name: id,
      shortDescription: { text: `${id} review dimension` },
      defaultConfiguration: { level: 'warning' },
    })
  }
  const results = data.findings.map((f) => {
    const result: Record<string, unknown> = {
      ruleId: f.dimension || 'review',
      level: sarifLevel(f.severity),
      message: { text: f.summary || `${f.severity} finding` },
      properties: {
        severity: f.severity,
        atomic: f.isAtomic,
        acknowledged: f.acknowledged,
      },
    }
    const uri = sarifUri(f.file)
    if (uri) {
      result.locations = [
        {
          physicalLocation: {
            artifactLocation: { uri },
            ...(f.line > 0 ? { region: { startLine: f.line } } : {}),
          },
        },
      ]
    }
    if (f.suggestedFix) result.fixes = [{ description: { text: f.suggestedFix } }]
    return result
  })
  // `exitCode: null` is the documented "unknown / no exit code" value, not a
  // failure: only a concrete non-zero code makes the run unsuccessful.
  const failedValidations = data.validations.filter((v) => v.exitCode !== null && v.exitCode !== 0).length
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'iterate-plugin',
            informationUri:
              o.informationUri && o.informationUri
                ? o.informationUri
                : 'https://github.com/jingzhao-l/iterate-plugin',
            ...(o.toolVersion ? { version: o.toolVersion } : {}),
            rules,
          },
        },
        invocations: [
          {
            executionSuccessful: failedValidations === 0 && data.qualityGate?.overallStatus !== 'fail',
            ...(data.updatedAt ? { startTimeUtc: data.updatedAt } : {}),
            properties: {
              mode: data.mode,
              taskMode: data.taskMode,
              round: data.round,
              maxRounds: data.maxRounds,
              stoppedReason: data.stoppedReason,
              qualityStatus: data.qualityGate ? (data.qualityGate.overallStatus ?? null) : null,
              convergence: data.convergence,
              findingsBySeverity: data.severityCounts,
            },
          },
        ],
        results,
      },
    ],
  }
}

/**
 * Render the complete normalized run model as a JSON document.
 *
 * This is the lossless format: unlike Markdown (human projection) and SARIF
 * (findings-only code-scanning log), the JSON carries EVERY fact the run
 * recorded — findings, fixes, validations, convergence, the quality gate, the
 * experience bank, and defense events — as structured data. CI dashboards and
 * PR bots can consume it without re-parsing a human report. A missing or
 * partial transcript still yields a valid document (empty arrays, null stores),
 * so an export never fails because a run was interrupted.
 */
export interface RunReportJson {
  $schema: 'iterate-run-report/1'
  project: string
  goal: string
  mode: string | null
  taskMode: string | null
  round: number
  maxRounds: number
  active: boolean
  stoppedReason: string | null
  updatedAt: string
  convergence: number[]
  severityCounts: { critical: number; high: number; medium: number; low: number }
  findings: ReportFinding[]
  fixes: ReportFix[]
  validations: ReportValidation[]
  qualityGate: Record<string, unknown> | null
  experienceBank: Record<string, unknown> | null
  defenseEvents: Record<string, unknown> | null
}

/** Render a JSON document from the same normalized data. */
export function renderRunReportJson(
  manifest: unknown,
  extra?: { qualityGate?: unknown; experienceBank?: unknown; defenseEvents?: unknown } | null,
): RunReportJson {
  const data = buildRunReportData(manifest, extra)
  return {
    $schema: 'iterate-run-report/1',
    project: data.project,
    goal: data.goal,
    mode: data.mode,
    taskMode: data.taskMode,
    round: data.round,
    maxRounds: data.maxRounds,
    active: data.active,
    stoppedReason: data.stoppedReason,
    updatedAt: data.updatedAt,
    convergence: data.convergence,
    severityCounts: data.severityCounts,
    findings: data.findings,
    fixes: data.fixes,
    validations: data.validations,
    qualityGate: data.qualityGate,
    experienceBank: data.experienceBank,
    defenseEvents: data.defenseEvents,
  }
}

/**
 * Render a report in the requested format. Unknown formats fall back to
 * Markdown (the tool's default).
 */
export function renderRunReport(
  format: string,
  manifest: unknown,
  extra?: { qualityGate?: unknown; experienceBank?: unknown; defenseEvents?: unknown } | null,
  opts?: ReportRenderOptions,
): string | SarifLog | RunReportJson {
  if (format === 'sarif') return renderRunReportSarif(manifest, extra, opts)
  if (format === 'json') return renderRunReportJson(manifest, extra)
  if (format === 'html') return renderRunReportHtml(manifest, extra, opts)
  if (format === 'fence') return renderRunReportFence(manifest, extra)
  return renderRunReportMarkdown(manifest, extra, opts)
}

/**
 * Render the `iterate-report` fence: the complete normalized run model as JSON
 * wrapped in the fence Chat renders as an interactive run card. This is the
 * bridge between the report tool and the chat card — the exact payload the
 * observatory's "copy chat card" action produces.
 */
export function renderRunReportFence(
  manifest: unknown,
  extra?: { qualityGate?: unknown; experienceBank?: unknown; defenseEvents?: unknown } | null,
): string {
  const doc = renderRunReportJson(manifest, extra)
  return `\`\`\`${CHAT_FENCE_LANG}\n${JSON.stringify(doc, null, 2)}\n\`\`\`\n`
}

/**
 * Deterministic download filename for a report, e.g.
 * `iterate-report-2026-10-18T01-02-03-000Z.md`.
 */
export function runReportFilename(format: string, opts?: { now?: string }): string {
  const ext =
    format === 'sarif' ? 'sarif' : format === 'json' ? 'json' : format === 'html' ? 'html' : 'md'
  const stamp =
    opts?.now && opts.now ? opts.now.replace(/[:.]/g, '-') : new Date().toISOString().replace(/[:.]/g, '-')
  return `iterate-report-${stamp}.${ext}`
}
