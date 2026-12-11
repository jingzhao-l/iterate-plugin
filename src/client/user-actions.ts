/**
 * src/client/user-actions.ts — iterate actions on the user message that starts
 * a turn (dsh 0.2.3-alpha.4 `conversation.chat.user-actions` list slot).
 *
 * dsh 0.2.3-alpha.4 added a user-message extension slot: a plugin may register
 * actions that render in the icon-action row of every durable user message
 * (between the host's copy and branch controls). This module turns that new
 * upstream capability into a *user-perceivable* iterate surface — the "operate
 * on the current run" actions (preflight, recompute the quality gate, pull the
 * disk snapshot) become reachable right from the chat stream, not only from the
 * docked observatory / context menu / empty dashboard.
 *
 * Design (mirrors `context-menu.ts` / the rest of the client half):
 *   - **Pure**: `buildUserActionDescriptors()` returns localized descriptors
 *     (no React, no DOM, no clipboard), and `instructionForUserAction()`
 *     resolves the action id to the exact paste-able instruction. Both are
 *     unit-testable on their own (normal + empty + boundary).
 *   - **Safety boundary**: every action only ever *copies an instruction* —
 *     the model then calls the matching tool through the normal approval gate.
 *     A user action NEVER executes a tool directly, so it cannot bypass the
 *     `tools/pre-execute` approval gate (the same rule every other iterate
 *     button follows). No tool runs on click; nothing is written on click.
 *   - **Bilingual**: labels are Chinese-keyed (the `t()` lookup convention)
 *     with English entries in `i18n.ts`; the caller passes the resolved `Lang`.
 *   - **Defensive**: a host that predates the slot never declares it, so the
 *     inject is a no-op and the message renders the host's built-in actions —
 *     no crash, no lost data.
 */

import { buildPreflightInstruction, buildQualityGateComputeInstruction, buildDiskSnapshotInstruction } from '../../lib/parse.js'

/** The action ids this plugin contributes to a user message. */
export type UserActionId = 'iterate.preflight' | 'iterate.recompute-gate' | 'iterate.pull'

/** One localized action descriptor (presentation only, no side effects). */
export interface UserActionDescriptor {
  id: UserActionId
  /** Chinese label — the `t()` lookup key (the English entry lives in i18n.ts). */
  zh: string
  /** English short label (aria-label / visible fallback). */
  en: string
  /** Tooltip / aria-label template for the given language. */
  tooltip: (lang: 'zh' | 'en') => string
  /** Stroke SVG path data (16×16 viewBox) for the action icon. */
  icon: string
  /** Optional second stroke path (completes the glyph). */
  icon2?: string
}

/**
 * The fixed set of user-message actions, in render order. Every action maps to
 * a copy-paste instruction the model executes through the normal tool +
 * approval path (never on click).
 */
export const USER_ACTIONS: ReadonlyArray<UserActionDescriptor> = [
  {
    id: 'iterate.preflight',
    zh: '预检',
    en: 'Preflight',
    tooltip: (lang) => lang === 'zh'
      ? '复制预检指令：开跑前检查验证命令、Git、工作区、陈旧门禁与断点（粘贴给模型即可）'
      : 'Copy preflight instruction: check validation commands, git, the tree, a stale gate and an interrupted checkpoint before you start (paste to the model)',
    // Shield with a check.
    icon: 'M8 1.5 L14 3.5 V7.5 C14 11 11.3 13.4 8 14.8 C4.7 13.4 2 11 2 7.5 V3.5 Z',
    icon2: 'M5.4 7.9 L7.2 9.7 L10.9 6.1',
  },
  {
    id: 'iterate.recompute-gate',
    zh: '复算门禁',
    en: 'Recompute gate',
    tooltip: (lang) => lang === 'zh'
      ? '复制复算门禁指令：从当前会话重算并持久化质量门禁证书（粘贴给模型即可）'
      : 'Copy recompute-gate instruction: recompute and persist the quality-gate certificate from this session (paste to the model)',
    // Circular refresh arrow.
    icon: 'M13.2 8 A5.2 5.2 0 1 1 8 2.8',
    icon2: 'M8 1.2 L10.6 3.8 L8 6.4',
  },
  {
    id: 'iterate.pull',
    zh: '拉取快照',
    en: 'Pull snapshot',
    tooltip: (lang) => lang === 'zh'
      ? '复制拉取快照指令：从磁盘拉取 .iterate 产物到面板（粘贴给模型即可）'
      : 'Copy pull-snapshot instruction: pull the .iterate artifacts from disk into the panels (paste to the model)',
    // Download into a tray.
    icon: 'M8 2 V10',
    icon2: 'M4.8 6.8 L8 10 L11.2 6.8 M3 13 H13',
  },
]

/**
 * Resolve a user action id to the exact instruction text it copies.
 *
 * `computeInput` is the session-derived `iterate_quality_gate compute` input
 * (see `deriveQualityGateComputeInput`); when absent the builder falls back to
 * a bare `{operation:"compute"}` payload, which is still a valid instruction —
 * the model recomputes from whatever the transcript actually holds (never
 * fabricated). Pure — exported for unit tests.
 */
export function instructionForUserAction(id: UserActionId, computeInput?: unknown): string {
  switch (id) {
    case 'iterate.preflight':
      return buildPreflightInstruction()
    case 'iterate.recompute-gate':
      // The builder normalizes junk input defensively; `unknown` is cast here
      // only to satisfy the builder's inferred parameter type.
      return buildQualityGateComputeInstruction(computeInput as never)
    case 'iterate.pull':
      return buildDiskSnapshotInstruction()
  }
}
