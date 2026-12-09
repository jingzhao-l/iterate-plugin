/**
 * src/tools/trend.ts — `iterate_trend` tool.
 *
 *   iterate_trend — inspect and maintain the cross-session quality archive.
 *
 * Before v3.23 the plugin could only show the CURRENT run: every capture
 * overwrote `.iterate/transcript.json`. This tool exposes the archive written
 * by capture (`.iterate/runs.json`) so a user can answer the question that was
 * previously unanswerable:
 *
 *   "Is this project actually getting better than it was last session?"
 *
 * Operations:
 *   - `list`   (default) — normalized summary: latest vs previous deltas,
 *               regressions, sticky dimensions, sparkline series, Markdown.
 *   - `record` — archive the current transcript explicitly (capture does this
 *               automatically; useful after importing an older run).
 *   - `remove` — drop one run identity (`runId`).
 *   - `clear`  — reset the archive.
 *
 * Reads are tolerant of a missing/corrupt archive; writes take the shared
 * `trend` lock. `list` is read-only and joins parallel dispatch groups.
 */
import { existsSync, readFileSync } from 'node:fs';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { resolveProjectRootForExec } from "../config-loader.js";
import { transcriptPath } from "../paths.js";
import { readQualityGate } from "./quality-store.js";
import { buildTrendRunPointFromManifest, clearTrendArchive, readTrendArchive, readTrendSummary, recordTrendRun, removeTrendRun, } from "./trend-store.js";
import { computeTrendSummary, renderTrendMarkdown } from "../trend-model.js";
function readManifest(projectRoot) {
    const file = transcriptPath(projectRoot);
    if (!existsSync(file))
        return null;
    try {
        const parsed = JSON.parse(readFileSync(file, 'utf-8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
            return null;
        const row = parsed;
        return typeof row.project === 'string' && Array.isArray(row.findings) ? row : null;
    }
    catch {
        return null;
    }
}
/** Clamp `limit`; the output is a summary, not a full history dump. */
export function clampTrendLimit(limit) {
    if (typeof limit !== 'number' || !Number.isInteger(limit) || limit <= 0)
        return 20;
    return Math.min(50, limit);
}
export function registerTrendTool(ctx) {
    ctx.tools.register(defineTool({
        name: 'iterate_trend',
        isConcurrencySafe: (args) => args.operation === 'list',
        description: 'Cross-session quality trend for the iterate workflow. ' +
            'Every `iterate_transcript capture` archives one point per dsh session in `.iterate/runs.json`; ' +
            'this tool reads it back and compares the latest session with the previous one. ' +
            '`list` (default) returns `{count, summary, markdown}`: gate-score / validation-rate / finding / ' +
            'round deltas, explicit regressions, dimensions that keep failing across sessions ("sticky"), and a ' +
            '12-point series the F12 observatory panel renders. ' +
            '`record` snapshots the CURRENT transcript + quality gate into the archive (capture does this ' +
            'automatically; call it to import a run captured before the archive existed). ' +
            '`remove` deletes one archived identity by `runId`; `clear` resets the whole archive. ' +
            'Purely local — never touches source files.',
        parameters: {
            operation: {
                type: 'string',
                required: true,
                description: '"list" (read summary), "record" (archive the current run), "remove" (drop one runId), or "clear" (reset).',
                enum: ['list', 'record', 'remove', 'clear'],
            },
            runId: {
                type: 'string',
                description: 'For `remove`: the archived run identity (e.g. "session:abc123").',
            },
            limit: {
                type: 'integer',
                description: 'For `list`/`record`: how many newest runs to include (1-50, default 20).',
            },
            lang: {
                type: 'string',
                description: 'Language for the Markdown table: "zh" (default) or "en".',
                enum: ['zh', 'en'],
            },
            path: {
                type: 'string',
                description: 'Project root directory (default: current working directory).',
            },
        },
        output: {
            schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    operation: { type: 'string', required: true },
                    found: { type: 'boolean' },
                    count: { type: 'number' },
                    summary: { type: 'json' },
                    markdown: { type: 'string' },
                    added: { type: 'boolean' },
                    replaced: { type: 'boolean' },
                    removed: { type: 'boolean' },
                    existed: { type: 'boolean' },
                    dropped: { type: 'number' },
                    runId: { type: 'string' },
                    error: { type: 'string' },
                },
            },
            render: (args, value) => {
                const op = String(args.operation ?? 'list');
                const markdown = typeof value.markdown === 'string' ? value.markdown : '';
                const count = typeof value.count === 'number' ? value.count : 0;
                const headline = op === 'record'
                    ? `trend: archived · ${count} session${count === 1 ? '' : 's'}`
                    : op === 'remove'
                        ? `trend: ${value.removed ? 'removed' : 'not found'} · ${count} sessions`
                        : op === 'clear'
                            ? `trend: cleared ${typeof value.dropped === 'number' ? value.dropped : count} sessions`
                            : `trend: ${count} session${count === 1 ? '' : 's'}`;
                return [{ type: 'text', text: `${headline}\n\n${markdown}` }];
            },
        },
        async execute(args, exec) {
            const resolved = resolveProjectRootForExec(exec, args.path);
            if (!resolved.ok)
                return { operation: args.operation, error: resolved.reason };
            const projectRoot = resolved.root;
            const lang = args.lang === 'en' ? 'en' : 'zh';
            const limit = clampTrendLimit(args.limit);
            if (args.operation === 'remove') {
                const runId = typeof args.runId === 'string' ? args.runId.trim() : '';
                if (!runId) {
                    return { operation: 'remove', found: false, count: readTrendArchive(projectRoot).runs.length, removed: false, error: 'runId is required for remove' };
                }
                try {
                    const result = removeTrendRun(projectRoot, runId);
                    const summary = readTrendSummary(projectRoot, limit);
                    return {
                        operation: 'remove',
                        found: result.count > 0,
                        count: result.count,
                        removed: result.removed,
                        runId,
                        summary: summary,
                        markdown: renderTrendMarkdown(summary, lang),
                    };
                }
                catch (err) {
                    return {
                        operation: 'remove',
                        found: false,
                        count: readTrendArchive(projectRoot).runs.length,
                        removed: false,
                        runId,
                        error: err instanceof Error ? err.message : String(err),
                    };
                }
            }
            if (args.operation === 'clear') {
                try {
                    const result = clearTrendArchive(projectRoot);
                    const summary = computeTrendSummary([], { limit });
                    return {
                        operation: 'clear',
                        found: false,
                        count: 0,
                        existed: result.existed,
                        // Keep both numbers meaningful: `dropped` is the count the user
                        // asked to remove; `count` is the archive after clearing.
                        dropped: result.removed,
                        summary: summary,
                        markdown: renderTrendMarkdown(summary, lang),
                    };
                }
                catch (err) {
                    return {
                        operation: 'clear',
                        found: false,
                        count: readTrendArchive(projectRoot).runs.length,
                        error: err instanceof Error ? err.message : String(err),
                    };
                }
            }
            if (args.operation === 'record') {
                const manifest = readManifest(projectRoot);
                if (!manifest) {
                    return {
                        operation: 'record',
                        found: false,
                        count: readTrendArchive(projectRoot).runs.length,
                        error: 'no readable transcript found — run iterate_transcript capture first',
                    };
                }
                let gate = null;
                try {
                    gate = readQualityGate(projectRoot);
                }
                catch {
                    gate = null;
                }
                const point = buildTrendRunPointFromManifest(manifest, gate);
                try {
                    const result = recordTrendRun(projectRoot, point);
                    const summary = readTrendSummary(projectRoot, limit);
                    return {
                        operation: 'record',
                        found: true,
                        count: result.count,
                        added: result.added,
                        replaced: result.replaced,
                        dropped: result.dropped,
                        runId: result.point.runId,
                        summary: summary,
                        markdown: renderTrendMarkdown(summary, lang),
                    };
                }
                catch (err) {
                    return {
                        operation: 'record',
                        found: false,
                        count: readTrendArchive(projectRoot).runs.length,
                        error: err instanceof Error ? err.message : String(err),
                    };
                }
            }
            const summary = readTrendSummary(projectRoot, limit);
            return {
                operation: 'list',
                found: summary.count > 0,
                count: summary.count,
                summary: summary,
                markdown: renderTrendMarkdown(summary, lang),
            };
        },
    }));
}
