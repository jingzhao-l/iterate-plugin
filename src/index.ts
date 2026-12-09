/**
 * iterate-plugin — dsh plugin for the iterate autonomous closed-loop workflow
 *
 * Architecture:
 * - The plugin registers 20 tools (14 original + 3 v3.0 quality command center
 *   tools + 1 v3.9 report export + 1 v3.12 pre-run preflight + 1 v3.23 trend)
 *   Original: config, validate, decision-log, context, review, triage, fix, diff,
 *   rollback, checkpoint, status, history, prune, transcript
 *   v3.0: experience, quality_gate, defense_events
 *   v3.9: report
 *   v3.12: preflight
 *   v3.23: trend
 * - The plugin injects a system prompt section teaching the iterate workflow pattern
 * - The model (prompted by the skill) writes a workflow script using dsh's `workflow` tool
 * - The workflow script uses `agent()` / `parallel()` / `phase()` / `log()` to orchestrate
 * - Subagents use the 20 tools to do real work (read config, run validation, log decisions,
 *   review, triage, apply/rollback/fixing, checkpoint, status, history, prune, transcript,
 *   query experience bank, check quality gates, query defense events, export a report,
 *   compare cross-session quality trends)
 * - A `tools/pre-execute` hook gates destructive iterate calls behind human approval
 *   (F8 observatory approval policy: ask / deny / allow).
 *
 * Tool invocation model:
 * - Workflow script CANNOT call tools directly (sandboxed vm, no Node API)
 * - Workflow script spawns subagents via `agent(prompt, opts)`
 * - Subagents are full agent sessions with access to all registered tools
 * - The script is pure orchestration: fan-out, aggregate, loop, stop
 *
 * Key files:
 * - src/index.ts      — Plugin entry: register tools + inject skill prompt
 * - src/tools/        — 20 tool implementations (14 original + 3 v3.0 + 1 v3.9 + 1 v3.12 + 1 v3.23)
 * - src/config-loader.ts — YAML config loading
 * - src/types.ts     — Shared types
 */

import type { Context } from '@deepseek-ai/cordis'
import { registerConfigTool } from './tools/config.ts'
import { registerValidateTool } from './tools/validate.ts'
import { registerDecisionLogTool } from './tools/decision-log.ts'
import { registerContextTool } from './tools/context.ts'
import { registerReviewTool } from './tools/review.ts'
import { registerTriageTool } from './tools/triage.ts'
import { registerFixTool, registerDiffTool, registerRollbackTool } from './tools/fix.ts'
import { registerCheckpointTool, registerStatusTool } from './tools/checkpoint.ts'
import { registerHistoryTool } from './tools/history.ts'
import { registerPruneTool } from './tools/prune.ts'
import { registerTranscriptTool } from './tools/transcript.ts'
import { registerExperienceBankTool } from './tools/experience-bank.ts'
import { registerQualityGateTool } from './tools/quality-gate.ts'
import { registerDefenseEventsTool } from './tools/defense-events.ts'
import { registerReportTool } from './tools/report.ts'
import { registerPreflightTool } from './tools/preflight.ts'
import { registerTrendTool } from './tools/trend.ts'
import { registerSessionHooks } from './session-hooks.ts'
import { registerLiveCapture } from './live.ts'
import { installWorkingDirectoryContext } from './working-directory.ts'
import { ITERATE_SKILL_PROMPT } from './skill-prompt.ts'

export const name = 'iterate-plugin'
export const inject = ['tools', 'systemPrompt'] as const

export function apply(ctx: Context): void {
  // 0. Wire the SAFETY hooks BEFORE any tool is registered.
  //    Registration is a list of 17 independent calls; if one of them threw
  //    (duplicate name, malformed definition, hostile ctx) while the gate was
  //    registered last, the tools registered up to that point would keep
  //    running with NO `tools/pre-execute` approval gate — a fail-open hole
  //    created by load order. Registering the gate first means a partial load
  //    can only ever err on the side of MORE gating, never less.
  //
  //    The working-directory context is installed first for the same reason:
  //    every cwd read below (gate policy, live capture, tool project roots)
  //    must see dsh 0.2.1-alpha.2+ directory switches, and installing it last
  //    would leave a partially-loaded plugin resolving the wrong workspace.
  installWorkingDirectoryContext(ctx)
  registerSessionHooks(ctx)
  registerLiveCapture(ctx)

  // 1. Register the 20 tools (14 original + 3 v3.0 + report + preflight + trend).
  //    Each registration is isolated: one failing tool must not take down the
  //    other 19, the gate above, or the prompt below (a partial plugin that still
  //    gates and teaches the workflow beats an aborted `apply`). Failures are
  //    logged, never swallowed silently.
  const toolRegistrations: Array<[string, () => void]> = [
    ['iterate_config', () => registerConfigTool(ctx)],
    ['iterate_validate', () => registerValidateTool(ctx)],
    ['iterate_decision_log', () => registerDecisionLogTool(ctx)],
    ['iterate_context', () => registerContextTool(ctx)],
    ['iterate_review', () => registerReviewTool(ctx)],
    ['iterate_triage', () => registerTriageTool(ctx)],
    ['iterate_fix', () => registerFixTool(ctx)],
    ['iterate_diff', () => registerDiffTool(ctx)],
    ['iterate_rollback', () => registerRollbackTool(ctx)],
    ['iterate_checkpoint', () => registerCheckpointTool(ctx)],
    ['iterate_status', () => registerStatusTool(ctx)],
    ['iterate_history', () => registerHistoryTool(ctx)],
    ['iterate_prune', () => registerPruneTool(ctx)],
    ['iterate_transcript', () => registerTranscriptTool(ctx)],
    // v3.0: Quality Command Center tools
    ['iterate_experience', () => registerExperienceBankTool(ctx)],
    ['iterate_quality_gate', () => registerQualityGateTool(ctx)],
    ['iterate_defense_events', () => registerDefenseEventsTool(ctx)],
    // v3.9: PR-ready / CI-ready report export
    ['iterate_report', () => registerReportTool(ctx)],
    // v3.12: pre-run readiness check (validation/git/stale-gate/interrupted)
    ['iterate_preflight', () => registerPreflightTool(ctx)],
    // v3.23: cross-session quality trend archive + F12 observatory panel
    ['iterate_trend', () => registerTrendTool(ctx)],
  ]
  for (const [toolName, register] of toolRegistrations) {
    try {
      register()
    } catch (err) {
      console.warn(`[iterate] failed to register ${toolName}; continuing.`, err)
    }
  }

  // 2. Inject the iterate skill prompt as a system prompt section.
  //    This teaches the model how to write iterate workflow scripts using the
  //    tools. Guarded for the same reason as above: a prompt-injection failure
  //    must not undo a load that already wired the gate and the tools.
  try {
    ctx.systemPrompt.section({
      name: 'iterate-skill',
      order: 100,
      text: ITERATE_SKILL_PROMPT,
    })
  } catch (err) {
    console.warn('[iterate] failed to inject the skill prompt section; continuing.', err)
  }
}