/**
 * src/tools/transcript.ts — `iterate_transcript` tool.
 *
 * Exposes the runtime-observatory manifest to the model (and, via its persisted
 * on-disk copy, to the client observatory panel). Purely local, deterministic,
 * and safe:
 *
 *   - `read`     — return the persisted transcript manifest (or a structured
 *                  "not found" empty view). Used each round by the workflow to
 *                  pick up steering nudges, and polled by tool-reading agents.
 *   - `capture`  — build a fresh transcript from the review `rounds` + `report`
 *                  (plus the decision-log timeline) and persist it. Called by
 *                  the canonical scripts after the final aggregate so the
 *                  client always sees the latest run. Skipped entirely when
 *                  `observatory.capture: false` is configured.
 *   - `nudge`    — set (`text`) or clear (`text: null` / empty string) steering
 *                  text persisted for the next round's reviewers to read.
 *
 * All writes are persisted to `.iterate/transcript.json` via an atomic
 * tmp+rename so a crashed writer never leaves a corrupt manifest.
 */
import { defineTool } from '@deepseek-ai/dsh-tools';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { writeTextAtomicAsync } from "../atomic-fs.js";
import { withProjectLock } from "../file-lock.js";
import { dirname } from 'node:path';
import { loadEffectiveConfig, resolveProjectRootForExec, } from "../config-loader.js";
import { transcriptPath, fixRegistryPath } from "../paths.js";
import { ReviewTranscriptBuilder, MAX_TIMELINE, MAX_ROUNDS, normalizeManifestBounds, capTranscriptDiff } from "../transcript.js";
import { readDecisionLogDetailed } from "./decision-log.js";
import { readQualityGate } from "./quality-store.js";
import { buildTrendRunPointFromManifest, recordTrendRun, readTrendSummary, sessionIdOfSession, } from "./trend-store.js";
import { legacyRunId } from "../trend-model.js";
import { readLive } from "../live.js";
import { buildRunRecord, appendRunRecord, readRunRecords, sessionOf, } from "../session-record.js";
/** Severity tally over a manifest's (globally deduped) findings. */
function severityCounts(findings) {
    const counts = { total: 0, critical: 0, high: 0, medium: 0, low: 0 };
    if (!Array.isArray(findings))
        return counts;
    for (const f of findings) {
        if (!f || typeof f !== 'object')
            continue;
        const sev = f.severity;
        counts.total++;
        if (sev === 'critical')
            counts.critical++;
        else if (sev === 'high')
            counts.high++;
        else if (sev === 'medium')
            counts.medium++;
        else
            counts.low++;
    }
    return counts;
}
/** Build the compact session-linked record from a finished manifest. */
function runRecordFromManifest(manifest, qualityStatus = null) {
    return buildRunRecord({
        project: manifest.project,
        goal: manifest.goal,
        mode: manifest.mode,
        taskMode: manifest.taskMode,
        round: manifest.round,
        maxRounds: manifest.maxRounds,
        active: manifest.active,
        stoppedReason: manifest.stoppedReason,
        convergence: manifest.convergence,
        counts: severityCounts(manifest.findings),
        fixedCount: Array.isArray(manifest.fixes) ? manifest.fixes.filter((f) => f.success !== false).length : 0,
        qualityStatus,
    });
}
/**
 * Rebuild a (summary-only) transcript manifest from a session-linked record.
 *
 * Degraded by design: the record carries the run SUMMARY (mode / goal / round /
 * max-rounds / end state / convergence series), not the per-finding detail, so
 * the recovered manifest has an empty `findings`/`fixes`/`timeline`. It exists
 * so the observatory shows the real run header + trend after `.iterate/` is
 * lost, instead of a blank panel. Round rows stay empty because the record has
 * no per-thread narration.
 */
export function recoverManifestFromRecord(record, fallbackProject, approval) {
    const builder = new ReviewTranscriptBuilder({
        project: record.project || fallbackProject,
        mode: record.mode,
        taskMode: record.taskMode,
        approval,
        goal: record.goal,
        maxRounds: record.maxRounds,
    });
    const series = Array.isArray(record.convergence) ? record.convergence : [];
    for (let i = 0; i < Math.min(series.length, MAX_ROUNDS); i += 1) {
        const n = series[i];
        if (typeof n === 'number' && Number.isFinite(n) && n >= 0)
            builder.snapshotConvergence(i + 1, n);
    }
    if (record.round > 0)
        builder.advanceRound(record.round, record.maxRounds);
    if (!record.active)
        builder.finish(record.stoppedReason ?? undefined);
    return builder.serialize();
}
/** Build per-dimension threads for one round from its (dimension-tagged) findings. */
function captureRound(builder, round) {
    if (!round || typeof round !== 'object')
        return;
    const r = round;
    const roundNo = typeof r.round === 'number' && Number.isFinite(r.round) ? Math.floor(r.round) : 0;
    // NaN round values (`Math.floor(NaN) === NaN`, and `NaN <= 0` is false) would
    // fall through the guard below; a finite check rejects them outright so a
    // malformed round can never collapse into round 1 via the builder's coercion.
    if (roundNo <= 0)
        return;
    builder.roundStart(roundNo);
    const findings = Array.isArray(r.findings) ? r.findings : [];
    const readFiles = Array.isArray(r.readFiles) ? r.readFiles : [];
    // Group the round's findings by dimension → one reviewer thread each.
    const byDim = new Map();
    for (const f of findings) {
        if (!f || typeof f !== 'object')
            continue;
        const rec = f;
        const dim = typeof rec.dimension === 'string' && rec.dimension ? rec.dimension : 'review';
        const list = byDim.get(dim) ?? [];
        list.push(f);
        byDim.set(dim, list);
    }
    if (byDim.size === 0) {
        builder.reviewerSnapshot('review', [], readFiles);
    }
    else {
        for (const [dim, list] of byDim)
            builder.reviewerSnapshot(dim, list, readFiles);
    }
}
/** Normalize the checkpoint shape if present. */
function normalizeCheckpoint(input) {
    if (!input || typeof input !== 'object')
        return null;
    const c = input;
    // Number.isFinite: a NaN round must not pass `round <= 0` (which is false for
    // NaN) and later coerce into a phantom round 1 row.
    const round = typeof c.round === 'number' && Number.isFinite(c.round) ? c.round : 0;
    if (round <= 0)
        return null;
    return {
        mode: c.mode === 'dry-run' || c.mode === 'normal' ? c.mode : null,
        round,
        maxRounds: typeof c.maxRounds === 'number' && Number.isFinite(c.maxRounds) ? c.maxRounds : 0,
        fixedCount: typeof c.fixedCount === 'number' && Number.isFinite(c.fixedCount) ? c.fixedCount : 0,
        resumeCount: typeof c.resumeCount === 'number' && Number.isFinite(c.resumeCount) ? c.resumeCount : 0,
        updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : new Date().toISOString(),
    };
}
/** Normalize a fix record. */
function normalizeFix(input) {
    if (!input || typeof input !== 'object')
        return null;
    const f = input;
    const id = typeof f.id === 'string' ? f.id : '';
    const file = typeof f.file === 'string' ? f.file : '';
    if (!id || !file)
        return null;
    return {
        id,
        timestamp: typeof f.timestamp === 'string' ? f.timestamp : new Date().toISOString(),
        round: typeof f.round === 'number' && Number.isFinite(f.round) ? f.round : 0,
        file,
        summary: typeof f.summary === 'string' ? f.summary : '',
        linesAdded: typeof f.linesAdded === 'number' ? f.linesAdded : 0,
        linesRemoved: typeof f.linesRemoved === 'number' ? f.linesRemoved : 0,
        success: f.success !== false,
        ...(typeof f.diff === 'string' && f.diff.length > 0
            ? { diff: capTranscriptDiff(f.diff) }
            : {}),
    };
}
/**
 * Read `id → bounded unified diff` from `.iterate/fixes/registry.json` (v3.20).
 *
 * Capture accepts a compact `fixes` payload from the model (id / file / round /
 * counts). The unified diff is already on disk in the registry — requiring the
 * model to retype it would be lossy and expensive — so capture enriches each
 * row from this map. Any unreadable/corrupt registry degrades to an empty map:
 * diff evidence is an enhancement, never a precondition for capturing a run.
 *
 * Deliberately parses the file directly instead of importing the fix tool:
 * `fix.ts` imports this module for rollback mirroring, so importing back would
 * create a cycle.
 */
export function readRegistryDiffs(projectRoot) {
    const out = new Map();
    try {
        const file = fixRegistryPath(projectRoot);
        if (!existsSync(file))
            return out;
        const parsed = JSON.parse(readFileSync(file, 'utf-8'));
        const rounds = parsed && typeof parsed === 'object' && Array.isArray(parsed.rounds)
            ? (parsed.rounds)
            : [];
        for (const round of rounds) {
            if (!round || typeof round !== 'object')
                continue;
            const records = round.records;
            if (!Array.isArray(records))
                continue;
            for (const rec of records) {
                if (!rec || typeof rec !== 'object')
                    continue;
                const id = rec.id;
                const diff = rec.diff;
                if (typeof id !== 'string' || !id)
                    continue;
                if (typeof diff !== 'string' || diff.length === 0)
                    continue;
                out.set(id, capTranscriptDiff(diff));
            }
        }
    }
    catch {
        // unreadable / hand-edited registry → no diff enrichment
    }
    return out;
}
/**
 * Preserve the run identity across captures when the host exposes no dsh
 * session (tests, direct tool use, older hosts). A fresh manifest must not
 * silently branch into a second archive point just because the fallback id is
 * derived from the new capture timestamp.
 */
function readPersistedRunId(projectRoot) {
    try {
        const file = transcriptPath(projectRoot);
        if (!existsSync(file))
            return null;
        const parsed = JSON.parse(readFileSync(file, 'utf-8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
            return null;
        const runId = parsed.runId;
        return typeof runId === 'string' && runId.trim() ? runId.trim() : null;
    }
    catch {
        return null;
    }
}
/**
 * Structural gate for a parsed `.iterate/transcript.json` payload.
 *
 * `JSON.parse` accepts `null`, `[]`, `{}` … — parseable values that are NOT
 * manifests; the read path used to return them as `found: true`. Only a
 * payload carrying the builder's field layout is accepted here (the ROOT
 * gate); row-level bounds and values are then re-normalized on the way out by
 * {@link normalizeManifestBounds}, so an older but still renderable manifest
 * is shown instead of blanked — and a hostile one is bounded instead of
 * passed through.
 *
 * Deliberately does NOT rehydrate through the builder for normalization:
 * `rehydrateBuilder(...).serialize()` drops fields the builder cannot rebuild
 * (notably `phases`), so a plain read would silently rewrite history.
 */
function isManifestShaped(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return false;
    const m = value;
    if (typeof m.version !== 'number' || typeof m.project !== 'string' || typeof m.active !== 'boolean') {
        return false;
    }
    if (!Array.isArray(m.rounds) ||
        !Array.isArray(m.convergence) ||
        !Array.isArray(m.findings) ||
        !Array.isArray(m.fixes) ||
        !Array.isArray(m.timeline)) {
        return false;
    }
    // Rows must be objects (round rows with a numeric index): a manifest whose
    // rows are `null`/`"x"` is structurally broken, not merely old.
    return (m.rounds.every((r) => !!r && typeof r === 'object' && typeof r.round === 'number') &&
        m.convergence.every((n) => typeof n === 'number') &&
        m.findings.every((f) => !!f && typeof f === 'object') &&
        m.fixes.every((f) => !!f && typeof f === 'object') &&
        m.timeline.every((e) => !!e && typeof e === 'object'));
}
/** Register the `iterate_transcript` tool. */
export function registerTranscriptTool(ctx) {
    ctx.tools.register(defineTool({
        name: 'iterate_transcript',
        // `read`/`recall` never write; `capture`/`nudge` persist transcript state
        // → only the read shapes join a parallel dispatch group.
        isConcurrencySafe: (args) => {
            const op = args.operation;
            return op === 'read' || op === 'recall';
        },
        description: 'Runtime-observatory transcript for the iterate workflow. ' +
            '`read` returns the current persisted transcript manifest (per-reviewer threads, ' +
            'convergence series, findings, fixes, checkpoint, timeline, and any steering nudge ' +
            'written for the next round) — or, when the file is missing/malformed, a structured ' +
            'empty view (`found:false` plus a blank manifest). When the on-disk file is gone but the ' +
            'session carries a linked run record (dsh ≥ 0.2.1-rc.1), `read` RECOVERS a summary manifest ' +
            'from that record and sets `recovered:true`. ' +
            '`capture` builds a fresh transcript from the review `rounds` + `report`, folds in the ' +
            'decision-log timeline, and persists it (call once after the final aggregate so the UI ' +
            'reflects the run; skipped when `observatory.capture` is disabled). Round validation outcomes ' +
            'can be carried on capture via `validations` ({round, command, exitCode, allowed, rejectReason?}). ' +
            'On a successful capture the tool ALSO appends a compact run record onto the dsh session log ' +
            '(best-effort; reported as `sessionRecord`) so the run survives `.iterate/` loss and travels with ' +
            'the session. ' +
            '`recall` lists the session-linked run records (newest first) — useful to audit a run after ' +
            'restart or to confirm the write took. ' +
            '`nudge` sets (text) or clears (text:null or an empty string) steering text the next round\'s reviewers read. ' +
            'Purely local and deterministic — never touches source files.',
        parameters: {
            operation: {
                type: 'string',
                required: true,
                description: '"read" to fetch the manifest, "capture" to persist one, "recall" to list session-linked run records, "nudge" to set steering text.',
                enum: ['read', 'capture', 'recall', 'nudge'],
            },
            rounds: {
                type: 'json',
                description: 'For `capture`: per-round findings, each [{round, findings:[{dimension,file,line?,severity,summary,…}], readFiles:[…]}].',
            },
            report: {
                type: 'json',
                description: 'For `capture`: the ReviewReport (convergence.findingsByRound used for the trend).',
            },
            mode: {
                type: 'string',
                description: 'For `capture`: run mode ("dry-run" | "normal"). Default dry-run.',
                enum: ['dry-run', 'normal'],
            },
            taskMode: {
                type: 'string',
                description: 'For `capture`: harness execution mode ("code" | "iterate"). Default derives from the review loop (iterate).',
                enum: ['code', 'iterate'],
            },
            goal: { type: 'string', description: 'For `capture`: run goal.' },
            maxRounds: { type: 'integer', description: 'For `capture`: round cap.' },
            roundsExecuted: { type: 'integer', description: 'For `capture`: number of rounds actually executed.' },
            findingsByRound: { type: 'json', description: 'For `capture`: the per-round new-findings count series (report.convergence.findingsByRound). Preferred over passing the whole report.' },
            checkpoint: { type: 'json', description: 'For `capture`: checkpoint summary (optional).' },
            fixes: {
                type: 'json',
                description: 'For `capture`: array of applied fixes [{id, file, round, summary, linesAdded, linesRemoved, success}]. ' +
                    'The unified diff is read automatically from `.iterate/fixes/registry.json` by fix id (an explicit `diff` string wins), ' +
                    'so the observatory F4 panel can show what changed.',
            },
            validations: {
                type: 'json',
                description: 'For `capture`: per-round validation outcomes [{round, command, exitCode:number|null, allowed:boolean, rejectReason?}] — ' +
                    'the exact commands run by iterate_validate with their exit codes. Malformed rows are dropped, ' +
                    'out-of-range rounds clamped, and the list capped (newest kept). Pass every round\'s validate results so ' +
                    'the run console can show which commands ran and whether they passed.',
            },
            refReadFiles: { type: 'json', description: 'For `capture`: flat array of all read files across rounds (optional).' },
            stoppedReason: {
                type: 'string',
                // Enum guard: the label renderer keys off this value, so a stray or
                // prototype-chain string (e.g. "__proto__") must not enter the tool.
                // The render path additionally uses Object.hasOwn (defense for
                // hand-edited manifests that bypass this schema).
                enum: [
                    'converged',
                    'max_rounds_reached',
                    'aborted_by_validation',
                    'aborted_by_config',
                    'schema_invalid',
                    'no_usable_reviewer_output',
                    'inconclusive',
                ],
                description: 'For `capture`: why the run ended — "converged" | "max_rounds_reached" | "aborted_by_validation" | "aborted_by_config" | "schema_invalid" | "no_usable_reviewer_output" | "inconclusive". When omitted, derived from the convergence trend (trailing 0 = converged, otherwise = max_rounds_reached once a round ran).'
            },
            // `string | null` (NOT plain `type: 'string'`): dsh validates arguments
            // against the compiled schema BEFORE execute, and the docs — plus the
            // client's clear button — advertise `{"operation":"nudge","text":null}`.
            // Under `type: 'string'` that call always failed validation, so the
            // advertised clear flow could never run. Probed against the installed
            // dsh-tools validator: `oneOf[string,null]` accepts null + string and
            // still rejects numbers (`type:'json'` would have accepted those too).
            text: {
                oneOf: [{ type: 'string' }, { type: 'null' }],
                description: 'For `nudge`: steering text to set. `null` (or an empty/whitespace-only string) clears the stored nudge.',
            },
            runId: {
                type: 'string',
                description: 'For `capture`: optional run identity override. Normally derived as `session:<dsh-session-id>` so ' +
                    'repeat captures update ONE cross-session trend point; without a session the previous manifest runId ' +
                    'is preserved, then a stable legacy hash is used.',
            },
            path: { type: 'string', description: 'Project root directory (default: current working directory).' },
        },
        output: {
            schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    operation: { type: 'string', required: true },
                    found: { type: 'boolean' },
                    transcript: { type: 'json' },
                    live: { type: 'json', description: 'Recent live reviewer-activity entries (newest first).' },
                    updated: { type: 'boolean' },
                    skipped: {
                        type: 'boolean',
                        description: 'For `capture`: true when nothing was persisted because `observatory.capture` is disabled.',
                    },
                    reason: { type: 'string', description: 'For a skipped `capture`: why persistence was skipped.' },
                    recovered: {
                        type: 'boolean',
                        description: 'For `read`: true when the manifest was rebuilt from a session-linked run record because the on-disk file was missing or unreadable.',
                    },
                    supported: {
                        type: 'boolean',
                        description: 'For `recall`: whether the host exposes the dsh session state-record API (dsh ≥ 0.2.1-rc.1).',
                    },
                    records: { type: 'json', description: 'For `recall`: session-linked run records, newest first.' },
                    sessionRecord: {
                        type: 'json',
                        description: 'For `capture`/`read`: the session-link outcome/position (`{linked, seq}` on capture, `{seq, updatedAt}` on a recovery).',
                    },
                    trend: {
                        type: 'json',
                        description: 'For `capture`: the cross-session trend summary after this run was archived (also what the F12 panel renders).',
                    },
                    trendError: {
                        type: 'string',
                        description: 'For `capture`: the archive write failed; the transcript itself was still persisted.',
                    },
                    error: { type: 'string' },
                },
            },
            render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
        },
        async execute(args, exec) {
            const resolved = resolveProjectRootForExec(exec, args.path);
            if (!resolved.ok)
                return { operation: args.operation, error: resolved.reason };
            const projectRoot = resolved.root;
            const file = transcriptPath(projectRoot);
            const { config } = loadEffectiveConfig(projectRoot);
            const approval = config.observatory?.approval ?? 'ask';
            if (args.operation === 'read') {
                const live = await readLive(projectRoot);
                // Every "no usable manifest" outcome (missing file, unparseable JSON,
                // parseable-but-wrong-shape JSON) returns the SAME structured
                // not-found view: `found:false` plus an empty manifest. The client's
                // F1–F7 tabs read `transcript.<field>` unconditionally, so the old
                // bare `{found:false, error}` parse-error branch blanked the panel.
                const emptyView = () => ({
                    operation: 'read',
                    found: false,
                    live: live,
                    transcript: new ReviewTranscriptBuilder({
                        project: projectRoot,
                        approval,
                    }).serialize(),
                });
                // Recovery (dsh ≥ 0.2.1-rc.1): when the on-disk manifest is gone
                // but the SESSION that produced the run carries a linked run record,
                // rebuild a summary manifest so the observatory shows the real run
                // header + trend instead of a blank panel. Best-effort: no session,
                // no API, or no record all fall back to `emptyView()`.
                const recover = async () => {
                    const session = sessionOf(exec);
                    if (!session)
                        return null;
                    const { supported, records } = await readRunRecords(session);
                    if (!supported || records.length === 0)
                        return null;
                    const latest = records[records.length - 1];
                    return {
                        transcript: normalizeManifestBounds(recoverManifestFromRecord(latest, projectRoot, approval)),
                        sessionRecord: {
                            seq: latest.seq,
                            time: latest.time,
                            updatedAt: latest.updatedAt,
                        },
                    };
                };
                if (!existsSync(file)) {
                    const recovered = await recover();
                    if (recovered) {
                        return {
                            operation: 'read',
                            found: true,
                            recovered: true,
                            live: live,
                            transcript: recovered.transcript,
                            sessionRecord: recovered.sessionRecord,
                        };
                    }
                    return emptyView();
                }
                let parsed;
                try {
                    parsed = JSON.parse(await readFile(file, 'utf-8'));
                }
                catch (err) {
                    const recovered = await recover();
                    if (recovered) {
                        return {
                            operation: 'read',
                            found: true,
                            recovered: true,
                            live: live,
                            transcript: recovered.transcript,
                            sessionRecord: recovered.sessionRecord,
                            error: `Recovered a summary from the session log; on-disk transcript was unreadable (${err instanceof Error ? err.message : String(err)}).`,
                        };
                    }
                    return {
                        ...emptyView(),
                        error: `Failed to read transcript: ${err instanceof Error ? err.message : String(err)}`,
                    };
                }
                if (!isManifestShaped(parsed)) {
                    // `JSON.parse` happily accepts `null`, `[]` and `{}` — values that
                    // are parseable but carry no manifest. Surfacing them as
                    // `found:true` made the observatory render junk panels.
                    const recovered = await recover();
                    if (recovered) {
                        return {
                            operation: 'read',
                            found: true,
                            recovered: true,
                            live: live,
                            transcript: recovered.transcript,
                            sessionRecord: recovered.sessionRecord,
                            error: 'Recovered a summary from the session log; on-disk file is not a valid manifest.',
                        };
                    }
                    return {
                        ...emptyView(),
                        error: 'Transcript file is not a valid manifest; returning an empty view.',
                    };
                }
                return {
                    operation: 'read',
                    found: true,
                    live: live,
                    // Defensive normalization (bounded rows + sanitized field values)
                    // so a hand-edited/hostile manifest is never handed to the client
                    // raw — same normalizers/caps the builder applies at capture time.
                    transcript: normalizeManifestBounds(parsed),
                };
            }
            if (args.operation === 'recall') {
                // New capability: list the run records this plugin appended onto the
                // dsh session log (dsh ≥ 0.2.1-rc.1). Read-only; degrades to
                // `supported:false` on a host without the API.
                const session = sessionOf(exec);
                const { supported, records, error } = await readRunRecords(session);
                const newestFirst = [...records].reverse();
                return {
                    operation: 'recall',
                    found: newestFirst.length > 0,
                    supported,
                    records: newestFirst,
                    ...(error ? { error } : {}),
                };
            }
            if (args.operation === 'nudge') {
                // Read-modify-write across processes: a concurrent nudge in a sibling
                // process would otherwise read the same manifest and write back over
                // each other's steering text. Serialize on the shared transcript lock
                // (same pattern as the config/triage writers). The body still awaits,
                // so the lock is held across the read and write; a same-process
                // re-entry degrades to unlocked (the advisory lock is per-pid), which
                // is the documented best-effort fallback for a low-value projection.
                return withProjectLock(projectRoot, 'transcript', async () => {
                    let manifest = null;
                    if (existsSync(file)) {
                        try {
                            const parsed = JSON.parse(await readFile(file, 'utf-8'));
                            manifest = parsed;
                        }
                        catch {
                            manifest = null;
                        }
                    }
                    // Rehydrating a parsed-but-malformed manifest (e.g. `rounds: [null]`
                    // or a non-object) must never crash the nudge — degrade to a fresh
                    // builder so the steering text still lands. The fallback must keep
                    // the ORIGINAL run identity (mode/taskMode/goal/maxRounds) so a
                    // stray malformed field can never silently rewrite a dry-run run
                    // into a `normal` one.
                    const fallbackOpts = {
                        project: projectRoot,
                        runId: typeof manifest?.runId === 'string' ? manifest.runId : null,
                        mode: (manifest?.mode === 'dry-run' || manifest?.mode === 'normal' ? manifest.mode : null),
                        taskMode: (manifest?.taskMode === 'code' || manifest?.taskMode === 'iterate' ? manifest.taskMode : null),
                        approval,
                        goal: typeof manifest?.goal === 'string' ? manifest.goal : '',
                        maxRounds: typeof manifest?.maxRounds === 'number' ? manifest.maxRounds : 0,
                    };
                    let builder;
                    if (manifest) {
                        try {
                            builder = rehydrateBuilder(manifest, approval);
                        }
                        catch {
                            builder = new ReviewTranscriptBuilder(fallbackOpts);
                        }
                    }
                    else {
                        // No manifest yet: the run's mode is genuinely unknown at nudge
                        // time (capture sets it). Recording `mode: 'normal'` here would
                        // rewrite a dry-run run into a `normal` one in the status/badge
                        // until capture lands — `null` honestly says "not captured yet".
                        builder = new ReviewTranscriptBuilder({ project: projectRoot, mode: null, approval });
                    }
                    builder.setNudge(typeof args.text === 'string' && args.text.trim() ? args.text : null);
                    const persisted = await persistChecked(file, builder.serialize());
                    if (!persisted.ok) {
                        return { operation: 'nudge', updated: false, error: persisted.error };
                    }
                    return {
                        operation: 'nudge',
                        updated: true,
                        transcript: builder.serialize(),
                    };
                });
            }
            // capture
            // `observatory.capture: false` opts the project out of transcript
            // persistence entirely. Only an EXPLICIT false skips: an unreadable or
            // missing config falls back to the defaults (capture on), so a broken
            // config can never silently blind the observatory.
            if (config.observatory?.capture === false) {
                return {
                    operation: 'capture',
                    updated: false,
                    skipped: true,
                    reason: 'observatory.capture is disabled',
                };
            }
            const mode = args.mode === 'normal' ? 'normal' : 'dry-run';
            const taskMode = args.taskMode === 'code' || args.taskMode === 'iterate' ? args.taskMode : undefined;
            const goal = typeof args.goal === 'string' ? args.goal : '';
            const maxRounds = typeof args.maxRounds === 'number' ? Math.floor(args.maxRounds) : 0;
            const captureSession = sessionOf(exec);
            const captureSessionId = sessionIdOfSession(captureSession);
            // One dsh session = one archive point. `session:<id>` makes repeat
            // captures upsert the same trend row instead of creating a new session
            // each time; explicit override > session > preserved prior id > legacy
            // hash (assigned after serialize so it can use the real updatedAt).
            const runId = (typeof args.runId === 'string' && args.runId.trim() ? args.runId.trim() : '') ||
                (captureSessionId ? `session:${captureSessionId}` : '') ||
                readPersistedRunId(projectRoot) ||
                undefined;
            const builder = new ReviewTranscriptBuilder({
                project: projectRoot,
                runId,
                mode,
                taskMode,
                approval,
                goal,
                maxRounds,
            });
            const report = args.report;
            const reportFindings = report && typeof report === 'object' && Array.isArray(report.findings)
                ? report.findings
                : [];
            const convergence = Array.isArray(args.findingsByRound) ? args.findingsByRound
                : report && typeof report === 'object' && report.convergence
                    ? report.convergence.findingsByRound ?? []
                    : [];
            const rounds = Array.isArray(args.rounds) ? args.rounds : [];
            for (const r of rounds)
                captureRound(builder, r);
            if (rounds.length === 0) {
                // No pre-grouped rounds: fall back to the report's flattened findings.
                const readFiles = Array.isArray(args.refReadFiles) ? args.refReadFiles : [];
                const byDim = new Map();
                for (const f of reportFindings) {
                    if (!f || typeof f !== 'object')
                        continue;
                    const rec = f;
                    const dim = typeof rec.dimension === 'string' && rec.dimension ? rec.dimension : 'review';
                    const list = byDim.get(dim) ?? [];
                    list.push(f);
                    byDim.set(dim, list);
                }
                for (const [dim, list] of byDim)
                    builder.reviewerSnapshot(dim, list, readFiles);
            }
            // Convergence series from the report (position per round). The rehydrate
            // path already refuses negative/non-finite counts; capture must not be
            // the asymmetric back door that persists a hostile `-3` into the F2
            // trend (a non-number entry was already skipped; `Number.isFinite`
            // additionally rejects NaN, which `typeof NaN === 'number'` admits).
            // Truncate at MAX_ROUNDS on the FEED side: `snapshotConvergence` clamps
            // an over-cap round to the last slot, so feeding 1000+ entries would
            // silently FOLD every extra round into slot 1000 (one value winning).
            for (let i = 0; i < Math.min(convergence.length, MAX_ROUNDS); i += 1) {
                const n = convergence[i];
                if (typeof n === 'number' && Number.isFinite(n) && n >= 0)
                    builder.snapshotConvergence(i + 1, n);
            }
            const roundsExecuted = typeof args.roundsExecuted === 'number' ? Math.floor(args.roundsExecuted) : rounds.length;
            // Advance the round MARKER only — never `roundStart`, which would
            // pre-create phantom EMPTY round rows for rounds we captured no data
            // for (a resumed run reports `roundsExecuted` above the rounds with
            // captured findings). advanceRound also refuses to rewind below the
            // last captured round.
            if (roundsExecuted > 0)
                builder.advanceRound(roundsExecuted, maxRounds);
            // F7 timeline: the decision log is the source of truth for what the run
            // decided, and the tool docs promise a captured `timeline`. Without
            // folding it in, `manifest.timeline` was ALWAYS empty on capture (the
            // builder's decision() ran only during nudge rehydration), so the
            // client's F7 tab rendered nothing even for a run with a full audit
            // trail. Feed only the builder's cap worth — the builder evicts oldest
            // first anyway, and slicing first saves a clone per dropped entry.
            // Fail-safe: an unreadable/corrupt log must never break the capture —
            // the transcript is a UI projection, the log stays the primary record.
            try {
                const { entries } = readDecisionLogDetailed(projectRoot);
                for (const e of entries.slice(-MAX_TIMELINE))
                    builder.decision(e);
            }
            catch {
                // readDecisionLogDetailed already skips corrupt lines; this catch
                // covers an unexpected reader failure (unreadable dir, EACCES …).
            }
            builder.recordCheckpoint(normalizeCheckpoint(args.checkpoint));
            if (Array.isArray(args.fixes)) {
                // v3.20: enrich each captured fix with the unified diff already on
                // disk, so F4 can show the actual change instead of only +N/−N.
                const registryDiffs = readRegistryDiffs(projectRoot);
                for (const fx of args.fixes) {
                    const record = normalizeFix(fx);
                    if (!record)
                        continue;
                    if (!record.diff) {
                        const known = registryDiffs.get(record.id);
                        if (known)
                            record.diff = known;
                    }
                    builder.fix(record);
                }
            }
            // Validation outcomes (contract with the client run console):
            // [{round, command, exitCode, allowed, rejectReason?}]. The builder
            // normalizes every row defensively (bad rows dropped, rounds clamped,
            // capped newest-wins), so a hostile/malformed payload can neither
            // crash the capture nor persist junk.
            if (Array.isArray(args.validations)) {
                for (const v of args.validations)
                    builder.validation(v);
            }
            // End state: an explicit stoppedReason wins; otherwise derive it from
            // the trend. A run that settled closes as "converged"; a run that did
            // real work but never trended to 0 closes as "max_rounds_reached";
            // a capture with no rounds stays "active" (nothing recorded yet).
            const explicitReason = typeof args.stoppedReason === 'string' && args.stoppedReason.trim()
                ? args.stoppedReason.trim()
                : '';
            const last = convergence[convergence.length - 1];
            if (explicitReason)
                builder.finish(explicitReason);
            else if (convergence.length > 0 && last === 0)
                builder.finish('converged');
            else if (roundsExecuted > 0)
                builder.finish('max_rounds_reached');
            const manifest = builder.serialize();
            if (!manifest.runId) {
                manifest.runId = legacyRunId(manifest.project, manifest.goal, manifest.updatedAt);
            }
            const persisted = await persistChecked(file, manifest);
            if (!persisted.ok) {
                return { operation: 'capture', found: true, updated: false, error: persisted.error };
            }
            // Session link (dsh ≥ 0.2.1-rc.1): append a compact run record onto the
            // session log so the run survives `.iterate/` loss and travels with the
            // session. Best-effort — a link failure is reported, never fatal (the
            // on-disk capture above already succeeded).
            let sessionRecord;
            // Snapshot the CURRENT quality-gate verdict into the record so a
            // recovered run keeps its PASS/FAIL badge. An absent gate reads as the
            // store's default (`pending`); a corrupt/throwing read degrades to
            // `null` and never fails the capture.
            let qualityGate = null;
            try {
                qualityGate = readQualityGate(projectRoot);
            }
            catch {
                qualityGate = null;
            }
            const qualityStatus = qualityGate?.overallStatus ?? null;
            const linkSession = await appendRunRecord(captureSession, runRecordFromManifest(manifest, qualityStatus));
            sessionRecord = (linkSession.ok
                ? { linked: true, seq: linkSession.seq }
                : { linked: false, supported: linkSession.supported, reason: linkSession.error });
            // Cross-session archive: this is what makes F12 (and `iterate_trend`)
            // able to compare today's run with the previous session. Best-effort:
            // the transcript write above already succeeded, so an archive failure
            // is reported as `trendError` instead of failing the capture.
            let trend;
            let trendError;
            try {
                const point = buildTrendRunPointFromManifest(manifest, qualityGate, {
                    sessionId: captureSessionId,
                });
                recordTrendRun(projectRoot, point);
                trend = readTrendSummary(projectRoot, 20);
            }
            catch (err) {
                trendError = `failed to archive cross-session trend: ${err instanceof Error ? err.message : String(err)}`;
            }
            const live = await readLive(projectRoot);
            return {
                operation: 'capture',
                found: true,
                updated: true,
                live: live,
                transcript: manifest,
                sessionRecord,
                ...(trend !== undefined ? { trend } : {}),
                ...(trendError ? { trendError } : {}),
            };
        },
    }));
}
/** Rebuild a builder from a persisted manifest so nudge edits preserve history. */
function rehydrateBuilder(manifest, approval) {
    const builder = new ReviewTranscriptBuilder({
        project: manifest.project,
        runId: manifest.runId ?? null,
        mode: manifest.mode ?? null,
        taskMode: manifest.taskMode ?? null,
        approval,
        goal: manifest.goal,
        maxRounds: manifest.maxRounds,
    });
    // Phase breadcrumbs are part of the run narrative the F1 stage tracker shows;
    // replay them before the rounds so an edit round-trip keeps the stage order.
    for (const p of Array.isArray(manifest.phases) ? manifest.phases : []) {
        if (typeof p === 'string')
            builder.phase(p);
    }
    for (const r of Array.isArray(manifest.rounds) ? manifest.rounds : []) {
        // A malformed/null round row must be skipped, never a throw (the caller
        // wraps rehydrate in a fallback, but preserving sibling rows is better).
        if (!r || typeof r !== 'object')
            continue;
        builder.roundStart(r.round, manifest.maxRounds);
        for (const t of Array.isArray(r.threads) ? r.threads : []) {
            // A null/garbled thread row must be skipped too: reading `t.dimension`
            // off it would throw and cost the WHOLE manifest its history.
            if (!t || typeof t !== 'object')
                continue;
            // restoreThread (not reviewerStart + reviewerMessage(join)) preserves the
            // message ARRAY boundaries and the thread's own dimension: rehydration
            // previously collapsed each thread's messages into one string and, once a
            // round hit the per-round thread cap, silently DROPPED the extra threads
            // / mis-merged their findings into the previous dimension's thread.
            builder.restoreThread(r.round, {
                dimension: t.dimension,
                attempt: t.attempt,
                messages: t.messages,
                readFiles: t.readFiles,
                findings: t.findings,
            });
        }
    }
    for (let idx = 0; idx < Math.min((manifest.convergence ?? []).length, MAX_ROUNDS); idx += 1) {
        const n = manifest.convergence[idx];
        if (typeof n === 'number' && n >= 0)
            builder.snapshotConvergence(idx + 1, n);
    }
    // Top-level findings live in the global newest-wins list (the F3 panel reads
    // `manifest.findings`); restoreThread only rebuilds the per-round threads, so
    // without this a nudge/rollback re-persist blanked the findings panel.
    if (Array.isArray(manifest.findings))
        builder.restoreFindings(manifest.findings);
    // Move the round marker forward past the captured rows: `roundStart` reopens
    // rows, but a manifest whose `round` outruns its rows (advanceRound semantics)
    // would otherwise rewind the reported round.
    builder.advanceRound(manifest.round, manifest.maxRounds);
    if (manifest.checkpoint)
        builder.recordCheckpoint(manifest.checkpoint);
    if (Array.isArray(manifest.fixes))
        for (const fx of manifest.fixes)
            builder.fix(fx);
    // Validation rows survive a nudge-edit re-persist (same defensive
    // normalization as capture — a hand-edited manifest is re-clamped here).
    if (Array.isArray(manifest.validations))
        for (const v of manifest.validations)
            builder.validation(v);
    if (Array.isArray(manifest.timeline))
        for (const e of manifest.timeline)
            builder.decision(e);
    builder.setNudge(manifest.nudge?.text ?? null);
    if (!manifest.active)
        builder.finish(manifest.stoppedReason ?? undefined);
    return builder;
}
/** Atomically persist a manifest (unique temp + rename) under `.iterate/`. */
async function persist(file, manifest) {
    await mkdir(dirname(file), { recursive: true });
    await writeTextAtomicAsync(file, JSON.stringify(manifest, null, 2));
}
/** persist wrapped with a structured error channel so disk failures surface
 *  as a structured tool result instead of rejecting the whole execute (matches
 *  every other write path in this codebase). */
async function persistChecked(file, manifest) {
    try {
        await persist(file, manifest);
        return { ok: true };
    }
    catch (err) {
        return { ok: false, error: `failed to persist transcript: ${err instanceof Error ? err.message : String(err)}` };
    }
}
/**
 * Mark one applied fix as rolled back in the PERSISTED transcript, so the
 * client observatory (F4 fix/rollback tab) reflects the reversal instead of
 * showing the fix as still "成功" after a rollback.
 *
 * Best-effort and fail-safe: a missing/corrupt transcript is ignored, and a
 * persistence failure never throws into the caller (rollback itself is the
 * primary operation; the transcript is a secondary UI projection).
 *
 * @returns true when a transcript existed and was updated.
 */
export async function markFixRolledBackInTranscript(projectRoot, id) {
    const file = transcriptPath(projectRoot);
    if (!existsSync(file))
        return false;
    // Cross-process read-modify-write: serialize on the shared transcript lock
    // (the same lock `nudge` takes), otherwise two concurrent rollbacks each read
    // the same base and the second write silently discards the first's flag. The
    // lock is held across the awaits because `withProjectLock` awaits a
    // promise-returning callback. Kept fail-safe: any error still returns false.
    return withProjectLock(projectRoot, 'transcript', async () => {
        if (!existsSync(file))
            return false;
        try {
            const parsed = JSON.parse(await readFile(file, 'utf-8'));
            if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.fixes))
                return false;
            const { config } = loadEffectiveConfig(projectRoot);
            const approval = config.observatory?.approval ?? 'ask';
            const builder = rehydrateBuilder(parsed, approval);
            builder.markFixRolledBack(id);
            await persist(file, builder.serialize());
            return true;
        }
        catch {
            // Never let the secondary transcript write break the rollback flow.
            return false;
        }
    });
}
