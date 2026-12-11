/**
 * src/trend-model.ts — pure cross-session quality trend model.
 *
 * The plugin has always been able to show ONE run: the persisted transcript
 * (`.iterate/transcript.json`) is overwritten by every capture. That makes
 * regressions across sessions invisible — a project can go from gate score 92
 * to 61 and the observatory still shows a comfortable green run.
 *
 * This module is the deterministic, dependency-free half of the fix: it
 * normalizes archived run points and computes the comparison a human needs
 * (deltas, regressions, sticky dimensions, convergence speed). It deliberately
 * imports nothing — the server tool (`src/tools/trend-store.ts`) and the
 * browser bundle (`lib/client.js`) share it verbatim, so the trend the panel
 * renders can never drift from the trend the tool returns.
 *
 * All inputs are treated as hostile: archived files are hand-editable, copied
 * between machines, and may come from an older build. Every accessor is
 * guarded and every number is clamped; a malformed entry is skipped rather
 * than allowed to poison a render.
 */
/** Schema marker on a computed trend summary. */
export const TREND_SCHEMA = 'iterate-trend/1';
/** Schema marker on a single archived session point. */
export const TREND_RUN_SCHEMA = 'iterate-trend-run/1';
/** Upper bound on retained session points (oldest dropped first). */
export const MAX_TREND_RUNS = 200;
/** Points shown in the sparkline series (newest kept). */
export const TREND_SERIES_LIMIT = 12;
// ─── Small guarded helpers ──────────────────────────────────────────────────
function isObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}
/** Read a property without letting a hostile getter throw. */
function get(value, key) {
    if (!value || typeof value !== 'object')
        return undefined;
    try {
        return value[key];
    }
    catch {
        return undefined;
    }
}
function str(value) {
    return typeof value === 'string' ? value : '';
}
function int(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
    if (typeof value !== 'number' || !Number.isFinite(value))
        return min;
    return Math.min(max, Math.max(min, Math.floor(value)));
}
function num(value, min, max) {
    if (typeof value !== 'number' || !Number.isFinite(value))
        return null;
    return Math.min(max, Math.max(min, value));
}
function oneOf(value, allowed) {
    return typeof value === 'string' && allowed.includes(value)
        ? value
        : null;
}
/** Parse an ISO timestamp to epoch ms; `0` for unparseable values. */
export function trendTimeOf(iso) {
    if (typeof iso !== 'string' || !iso)
        return 0;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
}
/** Pure FNV-1a hash used only for a stable fallback identity. */
export function stableHash(input) {
    let h = 0x811c9dc5;
    for (let i = 0; i < input.length; i += 1) {
        h ^= input.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
}
/** Fallback run identity for a manifest that predates session ids. */
export function legacyRunId(project, goal, updatedAt) {
    return `run:legacy-${stableHash(`${project}\u0000${goal}\u0000${updatedAt}`)}`;
}
// ─── Normalization ──────────────────────────────────────────────────────────
/**
 * Normalize one archived point. Returns `null` when the row has no usable
 * identity at all (no `runId`/`sessionId`) — inventing one would merge
 * unrelated history. Everything else degrades to a safe default.
 */
export function normalizeTrendRunPoint(raw) {
    if (!isObject(raw))
        return null;
    const sessionIdRaw = str(get(raw, 'sessionId')).trim();
    const runId = str(get(raw, 'runId')).trim() || (sessionIdRaw ? `session:${sessionIdRaw}` : '');
    if (!runId)
        return null;
    const recordedAt = str(get(raw, 'recordedAt'));
    if (!recordedAt)
        return null;
    const findingsRaw = get(raw, 'findings');
    const total = int(get(findingsRaw, 'total'));
    const critical = int(get(findingsRaw, 'critical'));
    const high = int(get(findingsRaw, 'high'));
    const medium = int(get(findingsRaw, 'medium'));
    const low = int(get(findingsRaw, 'low'));
    const gateRaw = get(raw, 'gate');
    const status = oneOf(get(gateRaw, 'status'), ['pass', 'fail', 'pending']);
    const gateScore = num(get(gateRaw, 'score'), 0, 100);
    const passRate = num(get(gateRaw, 'verificationPassRate'), 0, 100);
    const dimensionsRaw = get(gateRaw, 'dimensions');
    const dimensions = [];
    const seenDims = new Set();
    if (Array.isArray(dimensionsRaw)) {
        for (const d of dimensionsRaw) {
            if (!isObject(d))
                continue;
            const dimension = str(get(d, 'dimension')).trim();
            if (!dimension || seenDims.has(dimension))
                continue;
            seenDims.add(dimension);
            dimensions.push({
                dimension: dimension.slice(0, 120),
                score: num(get(d, 'score'), 0, 100) ?? 0,
                status: oneOf(get(d, 'status'), ['pass', 'warn', 'fail']) ?? 'warn',
                convergenceRate: num(get(d, 'convergenceRate'), 0, 100) ?? 0,
            });
            if (dimensions.length >= 50)
                break;
        }
    }
    const convergenceRaw = get(raw, 'convergence');
    const convergence = [];
    if (Array.isArray(convergenceRaw)) {
        for (const n of convergenceRaw) {
            if (typeof n !== 'number' || !Number.isFinite(n) || n < 0)
                continue;
            convergence.push(Math.floor(n));
            if (convergence.length >= 1000)
                break;
        }
    }
    return {
        schema: TREND_RUN_SCHEMA,
        runId: runId.slice(0, 200),
        sessionId: sessionIdRaw || (runId.startsWith('session:') ? runId.slice(8) : null),
        recordedAt,
        project: str(get(raw, 'project')).slice(0, 2000),
        goal: str(get(raw, 'goal')).slice(0, 2000),
        mode: oneOf(get(raw, 'mode'), ['dry-run', 'normal']),
        taskMode: oneOf(get(raw, 'taskMode'), ['code', 'iterate']),
        round: int(get(raw, 'round'), 0, 1000),
        maxRounds: int(get(raw, 'maxRounds'), 0, 1000),
        active: get(raw, 'active') === true,
        stoppedReason: str(get(raw, 'stoppedReason')).slice(0, 120) || null,
        findings: {
            total: Math.max(total, critical + high + medium + low),
            critical,
            high,
            medium,
            low,
        },
        fixedCount: int(get(raw, 'fixedCount'), 0, 100000),
        gate: {
            status,
            score: gateScore,
            verificationPassRate: passRate,
            dimensions,
        },
        convergence,
    };
}
/**
 * Normalize a raw archive (either `{ runs: [...] }` or a bare array), dedupe
 * by `runId` (newest `recordedAt` wins), and order oldest → newest.
 */
export function normalizeTrendRuns(raw) {
    const listRaw = Array.isArray(raw) ? raw : get(raw, 'runs');
    if (!Array.isArray(listRaw))
        return [];
    const byId = new Map();
    for (const entry of listRaw) {
        const point = normalizeTrendRunPoint(entry);
        if (!point)
            continue;
        const existing = byId.get(point.runId);
        if (!existing || trendTimeOf(point.recordedAt) >= trendTimeOf(existing.recordedAt)) {
            byId.set(point.runId, point);
        }
    }
    return Array.from(byId.values()).sort((a, b) => {
        const ta = trendTimeOf(a.recordedAt);
        const tb = trendTimeOf(b.recordedAt);
        if (ta !== tb)
            return ta - tb;
        return a.runId < b.runId ? -1 : a.runId > b.runId ? 1 : 0;
    });
}
// ─── Computation ────────────────────────────────────────────────────────────
function deltaOf(latest, previous, metric) {
    if (!latest || !previous)
        return null;
    let a = null;
    let b = null;
    switch (metric) {
        case 'gateScore':
            a = latest.gate.score;
            b = previous.gate.score;
            break;
        case 'verificationPassRate':
            a = latest.gate.verificationPassRate;
            b = previous.gate.verificationPassRate;
            break;
        case 'critical':
            a = latest.findings.critical;
            b = previous.findings.critical;
            break;
        case 'findings':
            a = latest.findings.total;
            b = previous.findings.total;
            break;
        case 'rounds':
            a = latest.round;
            b = previous.round;
            break;
    }
    if (a === null || b === null)
        return null;
    const delta = Math.round((a - b) * 100) / 100;
    return delta === 0 ? null : { metric, delta };
}
/** Metrics for which a POSITIVE delta is a regression. */
const HIGHER_IS_WORSE = new Set(['critical', 'findings', 'rounds']);
/** Metrics for which a POSITIVE delta is an improvement. */
const HIGHER_IS_BETTER = new Set(['gateScore', 'verificationPassRate']);
/** True when `delta` moves the metric in the worse direction. */
export function isRegression(delta) {
    if (HIGHER_IS_WORSE.has(delta.metric))
        return delta.delta > 0;
    if (HIGHER_IS_BETTER.has(delta.metric))
        return delta.delta < 0;
    return false;
}
/**
 * Compute the trend summary from archived points (any order).
 *
 * The summary is comparison-oriented: it answers "is the project better or
 * worse than the last session, and which dimension keeps failing?" rather
 * than dumping a table the user has to interpret.
 */
export function computeTrendSummary(rawRuns, opts = {}) {
    const ascending = normalizeTrendRuns(rawRuns);
    const limit = int(opts.limit, 1, 50);
    const newestFirst = ascending.slice(-limit).reverse();
    const latest = ascending.length > 0 ? ascending[ascending.length - 1] : null;
    const previous = ascending.length > 1 ? ascending[ascending.length - 2] : null;
    const metrics = ['gateScore', 'verificationPassRate', 'critical', 'findings', 'rounds'];
    const deltas = [];
    for (const metric of metrics) {
        const d = deltaOf(latest, previous, metric);
        if (d)
            deltas.push(d);
    }
    const regressions = deltas.filter(isRegression);
    const improvements = deltas.filter((d) => !isRegression(d));
    // Sticky dimensions: walk newest → oldest while the dimension stays
    // non-pass. Only dimensions present in the LATEST point are considered —
    // a dimension that no longer runs is not "sticky", it is gone.
    const weakDimensions = [];
    if (latest) {
        for (const dim of latest.gate.dimensions) {
            if (dim.status === 'pass')
                continue;
            let streak = 0;
            let runs = 0;
            for (let i = ascending.length - 1; i >= 0 && runs < 5; i -= 1) {
                const point = ascending[i];
                const match = point.gate.dimensions.find((d) => d.dimension === dim.dimension);
                if (!match)
                    break;
                // A pass point terminates the walk and is NOT counted: `runs` is
                // "points it was not pass in" and `streak` is "consecutive non-pass",
                // so a terminating pass must neither be counted nor extend the streak.
                if (match.status === 'pass')
                    break;
                runs += 1;
                if (streak === runs - 1)
                    streak += 1;
            }
            weakDimensions.push({
                dimension: dim.dimension,
                status: dim.status,
                score: dim.score,
                streak,
                runs,
            });
        }
        weakDimensions.sort((a, b) => b.streak - a.streak || a.score - b.score || a.dimension.localeCompare(b.dimension));
    }
    const seriesPoints = ascending.slice(-TREND_SERIES_LIMIT);
    const series = {
        runIds: seriesPoints.map((p) => p.runId),
        gateScores: seriesPoints.map((p) => p.gate.score),
        critical: seriesPoints.map((p) => p.findings.critical),
        findings: seriesPoints.map((p) => p.findings.total),
        verificationPassRates: seriesPoints.map((p) => p.gate.verificationPassRate),
    };
    const finished = ascending.filter((p) => p.round > 0 && !p.active);
    const avgRounds = finished.length > 0
        ? Math.round((finished.reduce((sum, p) => sum + p.round, 0) / finished.length) * 10) / 10
        : null;
    let convergenceDirection = null;
    if (latest && previous && latest.round > 0 && previous.round > 0) {
        convergenceDirection =
            latest.round < previous.round ? 'faster' : latest.round > previous.round ? 'slower' : 'flat';
    }
    return {
        schema: TREND_SCHEMA,
        count: ascending.length,
        runs: newestFirst,
        latest,
        previous,
        deltas,
        regressions,
        improvements,
        weakDimensions,
        series,
        avgRounds,
        convergenceDirection,
    };
}
/**
 * Normalize a summary-shaped payload (what the tool returns / the F12 scanner
 * extracts) without trusting any of its derived fields. The run list is the
 * source of truth: every delta, regression, streak and series is recomputed
 * from it, so a hand-edited/stale `summary.regressions` cannot make the panel
 * claim a regression that the archived runs do not support.
 *
 * `count` is preserved (bounded) because the tool caps the returned run list
 * for output; recomputing it from the capped list would understate history.
 */
export function normalizeTrendSummary(raw) {
    const runsRaw = get(raw, 'runs');
    const summary = computeTrendSummary(Array.isArray(runsRaw) ? runsRaw : raw, { limit: 50 });
    const declared = int(get(raw, 'count'), 0, MAX_TREND_RUNS);
    if (declared > summary.count)
        summary.count = declared;
    if (declared > 0 && summary.latest === null) {
        const latest = normalizeTrendRunPoint(get(raw, 'latest'));
        if (latest)
            summary.latest = latest;
    }
    return summary;
}
const LABELS = {
    zh: {
        title: '跨会话质量趋势',
        empty: '尚无归档运行：运行结束后 `iterate_transcript capture` 会自动归档；也可调用 `iterate_trend record`。',
        runs: '已归档会话',
        latest: '最新会话',
        vsPrevious: '对比上次',
        noPrevious: '只有一个归档会话，暂无对比',
        regressions: '回归',
        improvements: '改善',
        sticky: '顽固维度',
        none: '无',
        avgRounds: '平均轮次',
        speed: '收敛速度',
        faster: '更快',
        slower: '更慢',
        flat: '持平',
        time: '时间',
        goal: '目标',
        mode: '模式',
        rounds: '轮次',
        findings: '发现',
        critical: 'critical',
        fixed: '修复',
        gate: '门禁',
        passRate: '验证通过率',
        score: '得分',
        yes: '是',
        no: '否',
        noValue: '—',
    },
    en: {
        title: 'Cross-session quality trend',
        empty: 'No archived sessions yet: `iterate_transcript capture` archives automatically after a run, or call `iterate_trend record`.',
        runs: 'Archived sessions',
        latest: 'Latest session',
        vsPrevious: 'vs previous',
        noPrevious: 'Only one archived session; nothing to compare yet',
        regressions: 'Regressions',
        improvements: 'Improvements',
        sticky: 'Sticky dimensions',
        none: 'none',
        avgRounds: 'Average rounds',
        speed: 'Convergence speed',
        faster: 'faster',
        slower: 'slower',
        flat: 'flat',
        time: 'Time',
        goal: 'Goal',
        mode: 'Mode',
        rounds: 'Rounds',
        findings: 'Findings',
        critical: 'critical',
        fixed: 'Fixes',
        gate: 'Gate',
        passRate: 'Validation pass rate',
        score: 'score',
        yes: 'yes',
        no: 'no',
        noValue: '—',
    },
};
/** Human label for a delta metric, localized. */
export function trendMetricLabel(metric, lang = 'zh') {
    const zh = {
        gateScore: '门禁得分',
        verificationPassRate: '验证通过率',
        critical: 'critical 数',
        findings: '发现数',
        rounds: '轮次',
    };
    const en = {
        gateScore: 'Gate score',
        verificationPassRate: 'Validation pass rate',
        critical: 'critical count',
        findings: 'Findings',
        rounds: 'Rounds',
    };
    return (lang === 'en' ? en : zh)[metric];
}
/** Format a signed delta, e.g. `+3` / `−2` (minus sign, not hyphen). */
function signed(n) {
    if (n === 0)
        return '0';
    return n > 0 ? `+${n}` : `−${Math.abs(n)}`;
}
function shortTime(iso) {
    const ms = trendTimeOf(iso);
    if (!ms)
        return iso.slice(0, 16) || '—';
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
}
/**
 * Render the trend as a PR/issue-pasteable Markdown table with a compact
 * summary. Pure, so both `iterate_trend` (server) and the F12 copy button
 * (browser) produce byte-identical output for the same summary + language.
 */
export function renderTrendMarkdown(summary, lang = 'zh') {
    const L = LABELS[lang];
    const out = [];
    out.push(`## ${L.title}`);
    out.push('');
    if (!summary.latest) {
        out.push(`_${L.empty}_`);
        return out.join('\n');
    }
    const latest = summary.latest;
    const gateText = latest.gate.status
        ? `${latest.gate.status.toUpperCase()}${latest.gate.score !== null ? ` (${latest.gate.score})` : ''}`
        : L.noValue;
    out.push(`- ${L.runs}: ${summary.count}`);
    out.push(`- ${L.latest}: ${shortTime(latest.recordedAt)} · ${latest.mode ?? L.noValue} · ${L.rounds} ${latest.round}/${latest.maxRounds || L.noValue} · ${L.findings} ${latest.findings.total} (critical ${latest.findings.critical}) · ${L.gate} ${gateText}`);
    if (summary.deltas.length > 0) {
        const parts = summary.deltas.map((d) => `${trendMetricLabel(d.metric, lang)} ${signed(d.delta)}`);
        out.push(`- ${L.vsPrevious}: ${parts.join(' · ')}`);
    }
    else {
        out.push(`- ${L.vsPrevious}: ${L.noPrevious}`);
    }
    if (summary.regressions.length > 0) {
        out.push(`- **${L.regressions}**: ${summary.regressions.map((d) => `${trendMetricLabel(d.metric, lang)} ${signed(d.delta)}`).join(' · ')}`);
    }
    if (summary.weakDimensions.length > 0) {
        out.push(`- **${L.sticky}**: ${summary.weakDimensions
            .map((d) => `${d.dimension} (${d.status}, ${d.streak}×)`)
            .join(' · ')}`);
    }
    if (summary.avgRounds !== null)
        out.push(`- ${L.avgRounds}: ${summary.avgRounds}`);
    if (summary.convergenceDirection)
        out.push(`- ${L.speed}: ${L[summary.convergenceDirection]}`);
    out.push('');
    out.push(`| ${L.time} | ${L.mode} | ${L.goal} | ${L.rounds} | ${L.findings} | ${L.critical} | ${L.fixed} | ${L.gate} | ${L.passRate} |`);
    out.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    const rows = summary.runs.length > 0 ? summary.runs : [latest];
    for (const run of rows) {
        const mode = run.mode ?? L.noValue;
        const goal = (run.goal || L.noValue).replace(/\|/g, '\\|').slice(0, 80);
        const gate = run.gate.status
            ? `${run.gate.status.toUpperCase()}${run.gate.score !== null ? ` ${run.gate.score}` : ''}`
            : L.noValue;
        const passRate = run.gate.verificationPassRate !== null ? `${run.gate.verificationPassRate}%` : L.noValue;
        out.push(`| ${shortTime(run.recordedAt)} | ${mode} | ${goal} | ${run.round} | ${run.findings.total} | ${run.findings.critical} | ${run.fixedCount} | ${gate} | ${passRate} |`);
    }
    return out.join('\n');
}
