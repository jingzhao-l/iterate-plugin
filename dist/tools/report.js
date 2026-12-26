/**
 * src/tools/report.ts — `iterate_report` tool.
 *
 *   iterate_report — render the current iterate run into a portable report.
 *
 * Five formats, one normalized data model (shared with the client export
 * buttons via `src/report-render.ts`, so the on-screen export and this tool
 * can never drift):
 *
 *   - `markdown` — a PR-pasteable run report: header (mode/round/status), the
 *                  quality-gate table, the findings table, the fixes table,
 *                  validations, defense events, and the experience bank.
 *   - `sarif`    — a SARIF 2.1.0 log so CI / GitHub Code Scanning can consume
 *                  iterate findings as code-scanning results (ruleId =
 *                  dimension, severity → error/warning/note, file+line
 *                  locations, suggested fix attached).
 *   - `json`     — the complete normalized run model (lossless) for CI
 *                  dashboards and PR bots.
 *   - `html`     — a self-contained single-file HTML report (inline CSS, no
 *                  scripts, no external assets) for release notes, PRs and
 *                  browser handoff.
 *   - `fence`    — the normalized JSON wrapped in the ```iterate-report fence
 *                  Chat renders as an interactive run card.
 *
 * Reads only local state (`.iterate/transcript.json` + the quality / experience
 * / defense stores) and writes only `.iterate/report.<ext>` when `write:true`.
 * Malformed or missing state is rendered as-is (empty tables) — an export must
 * never fail because a run was partial.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdirSync } from 'node:fs';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { writeTextAtomic } from "../atomic-fs.js";
import { resolveProjectRootForExec } from "../config-loader.js";
import { iterateDir, transcriptPath } from "../paths.js";
import { readQualityGate } from "./quality-store.js";
import { readExperienceBank } from "./experience-store.js";
import { readDefenseEvents } from "./defense-store.js";
import { readTrendSummary } from "./trend-store.js";
import { resultHeadline } from "./present.js";
import { renderRunReportMarkdown, renderRunReportSarif, renderRunReportJson, renderRunReportHtml, renderRunReportFence, REPORT_FORMATS } from "../report-render.js";
/** Formats accepted by the tool (kept in sync with the shared renderer). */
const FORMATS = new Set(REPORT_FORMATS);
/** Read the persisted transcript manifest, tolerating a missing/garbled file. */
function readManifest(projectRoot) {
    const file = transcriptPath(projectRoot);
    if (!existsSync(file))
        return { manifest: {}, source: 'empty' };
    try {
        const parsed = JSON.parse(readFileSync(file, 'utf-8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return { manifest: parsed, source: 'disk' };
        }
        return { manifest: {}, source: 'empty' };
    }
    catch {
        return { manifest: {}, source: 'empty' };
    }
}
/**
 * Register the `iterate_report` tool.
 * Renders the current run into a Markdown, SARIF, JSON, HTML or fence report.
 */
export function registerReportTool(ctx) {
    ctx.tools.register(defineTool({
        name: 'iterate_report',
        // Result card: surface the report headline ("report: markdown · N findings")
        // as the card title. Pure: reads only the rendered result (replay-safe).
        presentResult: (_args, result) => {
            const title = resultHeadline(result);
            return title ? { card: 'generic', title } : undefined;
        },
        // `write:true` persists a file; a pure render joins a parallel group.
        isConcurrencySafe: (args) => args.write !== true,
        description: 'Export the current iterate run as a portable report. ' +
            '`format:"markdown"` (default) renders a PR-pasteable report: run header (mode / round / status), ' +
            'quality-gate table, findings table, fixes table, per-round validations, defense events, and the ' +
            'experience bank. `format:"sarif"` renders a SARIF 2.1.0 log for CI / GitHub Code Scanning ' +
            '(one rule per review dimension; finding severity maps to error/warning/note; findings carry ' +
            'file + line locations and the suggested fix). `format:"json"` renders the COMPLETE normalized run ' +
            'model as machine-readable JSON (findings, fixes, validations, convergence, quality gate, ' +
            'experience bank, defense events) — the lossless format for CI dashboards and PR bots. ' +
            '`format:"fence"` renders the same JSON wrapped in the ```iterate-report fence Chat shows as an ' +
            'interactive run card — paste it into a reply and the reader gets metrics, the quality gate, the ' +
            'top findings and copy actions instead of raw JSON. `format:"html"` renders a self-contained ' +
            'single-file HTML report (inline CSS, no scripts, no external assets) with the summary metrics, ' +
            'convergence bars, quality gate, findings, fixes, validations, defense events and experience bank — ' +
            'opens offline in any browser for release notes / PRs / handoff. ' +
            'Set `write:true` to also persist the report under `.iterate/report.md` / `.iterate/report.sarif` ' +
            '/ `.iterate/report.json` / `.iterate/report.html` (or `.iterate/report.md` for the fence) and get the path back. ' +
            '`lang` selects the report language (zh | en). ' +
            'Read-only apart from the optional report file; never touches source files.',
        parameters: {
            format: {
                type: 'string',
                description: 'Report format: "markdown" (default), "sarif", "json", "html", or "fence".',
                enum: ['markdown', 'sarif', 'json', 'html', 'fence'],
            },
            write: {
                type: 'boolean',
                description: 'When true, persist the report to `.iterate/report.md` / `.iterate/report.sarif` / `.iterate/report.json` / `.iterate/report.html` and return its path. Default: false.',
            },
            lang: {
                type: 'string',
                description: 'Report language: "zh" (default) or "en". Affects labels/headings only.',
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
                    ok: { type: 'boolean', required: true },
                    kind: { type: 'string' },
                    format: { type: 'string' },
                    /** The rendered report text (Markdown, or pretty-printed SARIF/JSON). */
                    content: { type: 'string' },
                    /** The SARIF log object, when format is "sarif". */
                    sarif: { type: 'json' },
                    /** The full normalized run model, when format is "json". */
                    json: { type: 'json' },
                    /** Whether a source transcript manifest was found on disk. */
                    source: { type: 'string' },
                    written: { type: 'boolean' },
                    reportPath: { type: 'string' },
                    findings: { type: 'number' },
                    /** Cross-session quality trend snapshot (v3.23). Read-only. */
                    trend: { type: 'json' },
                    error: { type: 'string' },
                },
            },
            render: (_args, value) => {
                if (!value.ok)
                    return [{ type: 'text', text: `report export failed: ${value.error}` }];
                const content = typeof value.content === 'string' ? value.content : '';
                const header = [
                    `report: ${String(value.format ?? 'markdown')} · ${String(value.findings ?? 0)} findings · source=${String(value.source ?? 'empty')}`,
                    value.written ? `written to ${String(value.reportPath ?? '')}` : '',
                ].filter(Boolean).join(' · ');
                return [{ type: 'text', text: `${header}\n\n${content}` }];
            },
        },
        async execute(args, exec) {
            const resolved = resolveProjectRootForExec(exec, args.path);
            if (!resolved.ok)
                return { ok: false, kind: 'report', error: resolved.reason };
            const projectRoot = resolved.root;
            const rawFormat = typeof args.format === 'string' ? args.format : 'markdown';
            const format = FORMATS.has(rawFormat) ? rawFormat : 'markdown';
            const lang = args.lang === 'en' ? 'en' : 'zh';
            const { manifest, source } = readManifest(projectRoot);
            let qualityGate = null;
            let experienceBank = null;
            let defenseEvents = null;
            try {
                qualityGate = readQualityGate(projectRoot);
            }
            catch {
                qualityGate = null;
            }
            try {
                experienceBank = readExperienceBank(projectRoot);
            }
            catch {
                experienceBank = null;
            }
            try {
                defenseEvents = readDefenseEvents(projectRoot);
            }
            catch {
                defenseEvents = null;
            }
            let trend = null;
            try {
                trend = readTrendSummary(projectRoot, 20);
            }
            catch {
                trend = null;
            }
            const extra = { qualityGate, experienceBank, defenseEvents };
            let content;
            let sarif;
            let json;
            let findings = 0;
            try {
                if (format === 'sarif') {
                    const doc = renderRunReportSarif(manifest, extra, {
                        toolVersion: pluginVersion(),
                    });
                    sarif = doc;
                    content = JSON.stringify(doc, null, 2);
                    findings = Array.isArray(doc?.runs?.[0]?.results) ? doc.runs[0].results.length : 0;
                }
                else if (format === 'json') {
                    const doc = renderRunReportJson(manifest, extra);
                    json = doc;
                    content = JSON.stringify(doc, null, 2);
                    findings = doc.findings.length;
                }
                else if (format === 'html') {
                    content = renderRunReportHtml(manifest, extra, { lang });
                    findings = renderRunReportJson(manifest, extra).findings.length;
                }
                else if (format === 'fence') {
                    // The ```iterate-report fence Chat renders as an interactive card.
                    content = renderRunReportFence(manifest, extra);
                    findings = renderRunReportJson(manifest, extra).findings.length;
                }
                else {
                    content = renderRunReportMarkdown(manifest, extra, { lang });
                    findings = countMarkdownFindings(content);
                }
            }
            catch (err) {
                return {
                    ok: false,
                    kind: 'report',
                    format,
                    error: `failed to render report: ${err instanceof Error ? err.message : String(err)}`,
                };
            }
            let written = false;
            let reportPath;
            if (args.write === true) {
                try {
                    const dir = iterateDir(projectRoot);
                    mkdirSync(dir, { recursive: true });
                    reportPath = `${dir}/report.${format === 'sarif' ? 'sarif' : format === 'json' ? 'json' : format === 'html' ? 'html' : 'md'}`;
                    // Atomic write (tmp + rename + fsync) so a crash mid-write never
                    // leaves a truncated report for the observatory / CI consumer.
                    writeTextAtomic(reportPath, content);
                    written = true;
                }
                catch (err) {
                    return {
                        ok: false,
                        kind: 'report',
                        format,
                        error: `failed to write report: ${err instanceof Error ? err.message : String(err)}`,
                    };
                }
            }
            return {
                ok: true,
                kind: 'report',
                format,
                content,
                ...(sarif !== undefined ? { sarif } : {}),
                ...(json !== undefined ? { json } : {}),
                source,
                written,
                ...(reportPath ? { reportPath } : {}),
                findings,
                trend,
            };
        },
    }));
}
/**
 * Best-effort plugin version for the SARIF driver. Resolved from the package
 * manifest next to this module (`src/tools` and `dist/tools` are both two
 * levels below the root); an unreadable/unparsable manifest yields ''.
 */
function pluginVersion() {
    try {
        const raw = readFileSync(new URL('../../package.json', import.meta.url), 'utf-8');
        const pkg = JSON.parse(raw);
        return typeof pkg.version === 'string' ? pkg.version : '';
    }
    catch {
        return '';
    }
}
/** Count the findings table rows in a rendered Markdown report (for the card). */
function countMarkdownFindings(markdown) {
    const m = /##\s+.*?\((\d+)\)/.exec(markdown);
    if (m && m[1]) {
        const n = Number(m[1]);
        if (Number.isFinite(n))
            return n;
    }
    return 0;
}
