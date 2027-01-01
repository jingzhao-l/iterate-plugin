# iterate-plugin for DeepSeek Harness (dsh)

> dsh 桌面端的 iterate 质量指挥中心 + 经验银行插件（v3.6）。把 iterate 生态的同一套 review/fix loop 直接搬进 dsh 界面，新增质量门禁、经验银行、防御事件流与原生指挥操作。
> The iterate ecosystem's quality command center + experience bank plugin for dsh (v3.6). Natively embedded inside the DeepSeek Harness (dsh) desktop client with quality gates, experience bank, defense events stream, and native command buttons.

<p align="center">
  <a href="README.md"><strong>English</strong></a> ·
  <a href="README.zh-CN.md"><strong>简体中文</strong></a>
</p>

> **Developed and reviewed in the [iterate-skill monorepo](https://github.com/jingzhao-l/iterate-skill)**: the plugin code is maintained in the main repository and synced here via `git subtree`; **releases and npm publishing happen in this (plugin) repository**, which is the canonical publish point for the dsh ecosystem. Please **star / fork the main repository** and file issues at the [main repository Issues](https://github.com/jingzhao-l/iterate-skill/issues).

<p align="center">
  <a href="https://github.com/jingzhao-l/iterate-plugin"><img src="https://img.shields.io/github/stars/jingzhao-l/iterate-plugin?style=social&label=Star" alt="Stars"></a>
  <a href="https://github.com/jingzhao-l/iterate-skill"><img src="https://img.shields.io/github/stars/jingzhao-l/iterate-skill?style=social&label=Main%20Repo%20Star" alt="Main Repo Stars"></a>
  <a href="https://www.npmjs.com/package/iterate-plugin"><img src="https://img.shields.io/npm/dt/iterate-plugin?label=Downloads&logo=npm&logoColor=white" alt="npm downloads"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-yellow" alt="License"></a>
  <a href="https://github.com/jingzhao-l/iterate-plugin/releases"><img src="https://img.shields.io/github/v/release/jingzhao-l/iterate-plugin" alt="GitHub release"></a>
</p>

> ⭐ If this helps your dsh workflow, give the main repo a star — it means a lot to open-source maintenance!

---

## The iterate Ecosystem / iterate 生态一览

**iterate** is not one single binary — it is a **skill ecosystem** that layers a strict multi-round code gate on top of your existing AI assistants, IDEs, and scripts. It never replaces your tools; it adds an audit-and-close-the-loop layer on them. The whole ecosystem ships as **three interchangeable components sharing one `iterate.config.yaml` + one 9-dimension review system**:

- **[Core Skill + CLI](https://github.com/jingzhao-l/iterate-skill)** — a portable AI skill `/iterate` + `iterate` CLI. For conversation-driven multi-round iteration inside Trae / Claude Code / Cursor / Copilot / Codex and 25+ other assistants.
- **[iterate-harness](https://github.com/jingzhao-l/iterate-harness)** — a standalone headless engine, command `ih` (npm: `iterate-harness`). Runs the **exact same loop** in terminal / CI / git hooks, without any conversational assistant required.
- **iterate-plugin (this repo)** — a dsh desktop-client plugin (npm: `iterate-plugin`). Plugs the harness runtime **into the dsh UI**: convergence dashboard, triage panel, round progress — all surfaced as native dsh widgets.

How they fit together: **Core Skill** is the canonical, assistant-agnostic review/fix engine (the "brains"). **iterate-harness** is the same engine wrapped as a headless CLI + WebUI for unattended runs. **iterate-plugin** (this repository) wraps that harness runtime as a dsh plugin, rendering the triage UI and convergence dashboard directly inside the dsh desktop client. Configuration (`iterate.config.yaml`) and the 9-dimension review system are **identical across all three** — learn one, use them all.

Quick install / entry points for the rest of the ecosystem:

```bash
# Core Skill + CLI (install into 25+ AI assistants)
npx iterate-skill-installer

# iterate-harness: headless engine (npm wrapper, simplest)
npm install -g iterate-harness
curl -fsSL https://raw.githubusercontent.com/jingzhao-l/iterate-harness/main/scripts/install.sh | bash
ih iterate init && ih iterate review

# iterate-plugin: dsh desktop plugin (this repo — commands repeated under Installation below)
dsh plugin --profile web add iterate-plugin
```

> This document focuses on **iterate-plugin (this repo)**. For Core Skill docs see the [iterate-skill monorepo](https://github.com/jingzhao-l/iterate-skill); for headless engine docs see [iterate-harness](https://github.com/jingzhao-l/iterate-harness).

---

## About This Plugin

**iterate** is an open-source project that gives AI coding assistants the ability to review and fix code in multi-round autonomous loops. It targets a concrete pain point:

> AI assistants tend to "talk a lot but do little": a single conversation only touches a few lines, stops caring about the rest of the repo after seeing one file, and rarely double-checks what they broke. iterate automates these closing chores — itemized review, per-dimension triage, fix, validate, and iterate again — so AI actually finishes changes and gets them right.

`iterate-plugin` is the [iterate](https://github.com/jingzhao-l/iterate-skill) integration for the [DeepSeek Harness (dsh)](https://github.com/deepseek-ai/deepseek-harness) desktop client. It brings iterate's review loop (review → triage → fix → validate → converge) directly into the dsh UI, offering **autonomous closed-loop code iteration** (normal mode) and **dry-run read-only multi-round review**.

**v3.2 Quality Command Center**: the plugin has grown from a "passive observation panel" into an "active command center + knowledge base". It now ships quality gate view + writable compute, an experience bank with search / adopt / add, a defense events stream (record + bilingual labels), native command buttons, and a `task_mode` indicator.

Besides 20 pure-function tools, it carries a **build-free Web UI layer** (convergence dashboard, triage panel, stats card, 13-tab runtime observatory — live activity stream + F1–F12 —, theme skin, etc.) that plugs straight into dsh's existing UI slots. Configuration (`iterate.config.yaml` and the review dimensions) is identical across the other two components of the iterate ecosystem ([skill](https://github.com/jingzhao-l/iterate-skill) / [headless engine](https://github.com/jingzhao-l/iterate-harness)) — zero migration cost.

---

## 📑 Table of Contents

- [✨ Features](#-features)
- [📦 Installation](#-installation)
- [🧭 Using the UI in dsh](#️-using-the-ui-in-dsh)
- [💬 Usage](#-usage)
- [⚙️ Project configuration](#️-project-configuration)
- [🔧 Registered tools](#-registered-tools)
- [📁 Runtime artifact layout](#-runtime-artifact-layout)
- [🎨 Design](#-design)
- [🧪 Running the tests](#-running-the-tests)
- [⚠️ Disclaimer & License](#️-disclaimer--license)

---

## ✨ Features

### Two modes

The plugin runs the same iterate engine as the rest of the ecosystem, either fully read-only or as an autonomous fix loop:

- **dry-run** — repeats multi-dimension review until convergence; **zero files modified**.
- **normal** — review → atomic fixes → validation every round → rollback on failure → loop until convergence.

Both modes share:

- Repeated review until convergence
- Parallel dimension review
- Deterministic aggregation / dedupe / sort
- meta-review report-consistency audit
- Self-stop when converged
- Breakpoint save / resume (long iterations)

`normal` mode additionally:

- Fixes **atomic findings only** (architectural ones are kept for later approval)
- Validates after each round's fixes
- Rolls back failed fixes, and can save / resume progress

### UI layer (build-free client slots, v3.27: 13 tabs + 10 render entries, bilingual)

- **ConvergenceDashboard** (`conversation.input.dock`) — live round progress bar, severity stats, dimension badges, trend mini-chart above the input; normal mode also shows fix-count badges; plus a live workflow-phase chip (current phase + running/stopped) and a **task_mode indicator (code / iterate)**, now backed by the persisted transcript (`iterate_status` / `iterate_transcript` emit `taskMode`). While a run is active the dashboard switches to a running state (round + phase) instead of the static empty state, and the start buttons are hidden.
- **ObservatoryPanel** (`conversation.input.dock`) — a **thirteen-tab** runtime observatory below the input: **live activity stream** (default tab, type filter) + **F1** review threads (expand / collapse all), **F2** convergence trend (incl. the per-round comparison table: findings raised / fixed / severity mix / validation outcomes, plus **v3.16 a cross-session comparison**: save the current run as a baseline (`存为对比基准`), then compare any later run against it side by side (`与基准对比`) with per-metric deltas tinted by direction, **v3.17 the comparison is copyable as a Markdown table** (`复制对比表`, paste it straight into a PR / issue / CI comment)), **F3** finding locations (severity / dimension / search filter), **F4** fixes + rollback (**v3.20 inline diff**: every fix carries its persisted unified diff — `查看差异` expands the `+`/`−`/`@@` per-line change, `复制 diff` copies it for a PR / issue; a fix recorded before v3.20 offers `拉取差异` (copies an `iterate_diff` instruction) and, when a `iterate_diff` result was already echoed into the session, renders that diff directly), **F5** checkpoint resume, **F6** run console (**v3.20 command output**: each validation row shows `查看输出`, expanding the command's `[stdout]`/`[stderr]` from the session (tail-capped) with `复制输出` — the reason a command failed is now visible in the UI instead of an exit code), **F7** decision timeline (type / round filter + search), **F8** Quality Gate (query / **v3.17 one-click recompute** — the `compute` payload's per-dimension per-round convergence series is derived from the session transcript, so you no longer hand-write the `findingsByRound` JSON), **F9** Experience Bank (**v3.25**: a `匹配当前发现` button copies `iterate_experience` `match` pre-populated with the current transcript findings — disabled with an explanatory title when there are none — and the echoed result renders the ranked matches with score chip, finding index, pattern, hit count, reasons, description and an adopt action, plus an explicit zero-match state), **F10** Defense Events, **F11** Preflight, **F12** session trend (**v3.23**: `iterate_transcript capture` now archives one point per dsh session in `.iterate/runs.json`; F12 compares the latest session with the previous one — gate score / validation pass rate / findings / rounds deltas, explicit regressions, dimensions that keep failing across sessions, a 12-point gate sparkline and a per-session table — and offers refresh / archive-current-run / copy-Markdown / remove-run actions). Number-key shortcuts: `1`–`9` jump to F1–F9, `0` to F10, `-` back to the live stream (F11/F12 are click-only). **F8/F9/F10 are live** — they scan the session stream for the latest `iterate_quality_gate` / `iterate_experience` / `iterate_defense_events` results and render real data (PASS/FAIL chip + per-dimension score bars, experience entries with adopt buttons + client-side search, defense type-count chips + filtered event stream); when the session stream has none they distinguish "no data on disk" from "not pulled yet" and offer a **拉取磁盘快照 (pull disk snapshot)** instruction that has the model call the read-side tools and echo the `.iterate/` artifacts back into the stream. One-click JSON export of all observatory data — manifest + live + `qualityGate` / `experienceBank` / `defenseEvents` / `report` (download, copy fallback). **v3.9: report-export buttons** (导出报告 / 导出 SARIF, **v3.11 + 导出 JSON 报告**, **v3.26 + 导出 HTML 报告**) render the *same shared data model* as the `iterate_report` tool — a PR-pasteable Markdown run report, a SARIF 2.1.0 log for CI / GitHub Code Scanning, (v3.11) the complete normalized run model as machine-readable JSON, and (v3.26) a self-contained single-file HTML report that opens offline in any browser. **v3.5.3: reset actions surfaced** — F5 copies an `iterate_checkpoint clear` instruction, F8 an `iterate_quality_gate clear` instruction, F10 an `iterate_defense_events clear` instruction. **v3.12: pre-run readiness (Preflight)** — F11 renders the latest `iterate_preflight` checklist scanned from the session stream (validation commands configured / git repo / dirty tree / stale FAIL gate / interrupted checkpoint), each warn/fail row offering the exact fix instruction (configure `validation.commands`, clear the stale gate, resume the checkpoint) so the environment is repaired BEFORE a round is spent on it; the empty state offers a **运行预检** instruction that has the model call `iterate_preflight`. **v3.13: the blocking validation row auto-detects commands from the project manifest and offers a one-click 「应用建议」 (copies an `iterate_config write` payload).**
- **TriagePanel** (`conversation.chat.turnTail`) — per-finding triage with `y` (keep → fix), `n` (skip), `a` (known-intentional) keyboard shortcuts and `↑`/`↓` navigation (focus-guarded: only active while the panel has focus), filtering, batch ops (incl. select-all), localStorage persistence. **Write-back closed loop**: the primary button copies an `iterate_triage apply` instruction for the marked entries (the tool validates, dedupes, backs up, rolls back on failure); a secondary button copies the raw `known_intentional` YAML; **回读已写入条目** copies an `iterate_triage list` instruction to confirm what actually landed. **v3.22: the un-triage intervention** — **撤销已标记条目** copies an `iterate_triage remove` instruction (same file|dimension|line match as `apply`, same backup + rollback) to un-mark a mis-triaged or now-resolved entry, and **清空全部条目** copies an `iterate_triage clear` instruction to reset the whole list. Copy payloads are aligned to the target tool schemas. **v3.2: native command buttons** (approve architectural fix, trigger new round, rollback to checkpoint). **v3.3: §8 指派修复 (assign)** — one click copies an `iterate_fix` instruction; **v3.28: only findings marked `y` (keep) are assigned** (skip `n` / known-intentional `a` are excluded, and the button is disabled with an explanation when nothing in scope is fixable). **v3.28: 导出分诊结果 (Export triage)** copies a complete Markdown triage report covering every finding's `keep` / `skip` / `ignore` verdict with counts, `file:line`, dimension, severity and summary — so `skip` decisions are shareable instead of living only in localStorage. **v3.28 accessibility:** rows are a `role="listbox"` with `aria-label`, each verdict button exposes `aria-pressed`, and the batch `y/n/a` buttons carry `aria-label` + `title`.
- **StatsCard** (`conversation.chat.turnTail`) — convergence stats, round history, trend chart and completion summary when no findings remain.
- **iterate theme skin** (`theme.overrideTokens`) — a warm-amber 13-token `--dsw-*` override, light/dark modes, togglable in settings.
- **ProgressCapsule** (`shell.overlay`) — popup notification on each round completion / convergence (incl. convergence confirm).
- **SettingsPanel** (`settings.section`) — theme toggle, triage-persistence notes, config-management guide (covers `validation.commands` / `language` / `personalization.known_intentional` with an explicit "empty validation.commands = unprotected" warning; a field picker generates the matching `iterate_config write` instruction), **v3.7: a 回读当前配置 (read back current config) button that closes the write → read-back loop** — it copies an `iterate_config read` instruction and, once the model echoes the result into the session, shows the current value of the selected field, runtime status overview (artifact layout + view/cleanup tool guide + disk-snapshot pull), one-click triage data reset. **v3.18: settings-page navigation icon** (`settings.section.icon`, a dsh 0.2.2-rc.1 plugin-facing capability) — same `id` as the section, so the shell swaps its default glyph for the iterate loop arrow in the settings nav, restored on unload.
- **Mobile-compliance responsive UI (v3.18, official `dsh-responsive-ui`)** — panels no longer break on touch/narrow screens: hover effects are gated under `@media (hover: hover)` (no residual highlight on tap), coarse pointers get a 16px text-input/textarea floor (no iOS focus zoom), long mono payloads wrap via `overflow-wrap: anywhere`, and below 480px min-widths relax with tightened padding (the 390px minimum viewport stays overflow-free).
- **Bilingual UI (v3.7)** — every piece of UI chrome (panels, empty states, tabs, badges, settings, stop-reason and completion labels) ships in 简体中文 and English. Pick the language under **Settings → 界面语言 / Interface language**; the choice persists in `localStorage` (`iterate-ui-lang`) and otherwise auto-detects from `navigator.language` (a stored choice always wins, and auto-detection never writes a preference). **Model-facing copy deliberately stays Chinese** — the `build*Instruction` payloads and the copy-paste guides are contract text mirroring `SKILL.md`, so the two expanded guides carry a 「中文（粘贴给模型的契约文案）」 chip instead of looking like a missed translation.
- **Right-click menu (v3.14, dsh ≥ 0.2.2-alpha.3)** — the iterate entry points now also hang off the **native unified context menus**: right-click a **Session** in the sidebar to `打开 iterate 质量指挥中心` (expands the docked observatory and jumps to the live stream), copy the preflight / dry-run / checkpoint-resume / disk-snapshot instructions, or right-click a **file** (with line) / **directory** to copy a *scoped* dry-run review instruction. Bilingual labels, copy-failure recovery guidance, and a shared success toast; a host without `contextMenus` degrades to no menu items (the docked panel remains the entry point).
- **Keyboard shortcut (v3.15, dsh ≥ 0.2.2-rc.1)** — the iterate command center is now one keystroke away: **Cmd/Ctrl+Shift+O** opens the docked observatory from anywhere in a session (dsh's new unified keyboard-command capability). The shortcut is registered on dsh's `shortcuts` service with the same command id the right-click "open command center" action carries, so the context menu shows the live keycap and dsh's own shortcut settings page lists it as an editable binding. A host that predates the `shortcuts` service degrades to no keyboard command (the docked panel and the context menu remain the entry points); a conflicting default binding is logged and skipped rather than breaking the plugin.
- **Empty-composer run hint + session run indicator (v3.21, dsh 0.2.3-alpha.1)** — the iterate state follows you to the two places you actually look when you're NOT staring at the dashboard. dsh 0.2.3-alpha.1 added a `conversation.input.placeholder` chain slot for plugin-owned inline guidance in the empty composer and the plugin now claims it **only for sessions that carry iterate context** (a non-iterate session keeps the host's built-in prompt). While a run is live the composer shows `输入消息 · iterate 第 2 轮 · review — F8 质量面板 · F9 经验库`; when it stops/converges the hint flips to the outcome (round, findings, stop reason) and points at F8. A second contribution — the `conversation.session.panel.indicator` list slot — paints a small status glyph (pulsing dot while running, `✓` when converged, dim dot mid-run) on the session panel toggle, so a long-running round stays visible even with the panel and the composer dashboard hidden. Both derive from the same session state the dashboard renders (never fabricated) and degrade to no-op on hosts that predate the slots. `composerHintState` / `sessionRunIndicator` in `lib/parse.js` are the pure, unit-tested state machines behind them.
- **User-message iterate actions (v3.24, dsh 0.2.3-alpha.4 `conversation.chat.user-actions`)** — the icon-action row of the user message that starts a turn (between the host's copy and branch buttons) gains three iterate actions: **预检 / Preflight**, **复算门禁 / Recompute gate**, **拉取快照 / Pull snapshot**. Each button only **copies an instruction** — the model then runs the matching tool through the normal approval gate, so a user action can never bypass `tools/pre-execute` or write to disk on click (the same safety rule as every other iterate button). The recompute-gate payload is derived from the session transcript (`deriveQualityGateComputeInput`, identical to the F8 one-click recompute); with no transcript yet it falls back to the bare `{operation:"compute"}` payload — never fabricated. A synthetic projection (no durable message id) renders nothing, and a host that predates the slot never declares it (the inject is a no-op, the host's built-in action row stays intact). Bilingual tooltips / aria-labels, copy-success `✓` and copy-failure states. `USER_ACTIONS` / `instructionForUserAction` in `src/client/user-actions.ts` are the pure, unit-tested descriptors and instruction resolver.
- **Experience match — current findings vs. the bank (v3.25)** — the experience bank becomes actionable during a review instead of only searchable: `iterate_experience` gains a read-only `match` operation that scores every historical entry against the current findings (`0–100`, with human-readable reasons and matched fields) and ranks the best fixes first. F9 adds a **匹配当前发现 / Match current findings** button that copies the match instruction pre-populated with the session's current transcript findings (disabled with an explanatory tooltip when the session has none), and once the result is echoed it renders the ranked matches inline — score chip, finding index, pattern, hit count, reasons, description and a one-click **采纳** (adopt) instruction. Scoring (`src/experience-match.ts`): dimension 35, path proximity 25/18/14/12/6, shared-text overlap 30, severity 10, tags 9, repeated-hit bonus 5; `limit` (default 50, cap 100), `perFinding` (default 3, cap 10) and `minScore` (default 1) bound the output, with a deterministic finding-index / hit-count / id tie-break and an explicit zero-match state in both the tool renderer and F9. Migrates the plugin's dsh compatibility to `0.3.0-rc.4` — 43 releases; evaluated `0.3.0-alpha.1` and `0.3.0-rc.1`–`rc.4` release notes in full — no plugin-facing API used by this plugin was removed; the only break was the test fixture's session-data constructor, fixed).

- **HTML report export (v3.26)** — the run report gains a fifth format: `iterate_report { format: "html" }` renders a **self-contained single-file HTML document** (inline CSS, **no scripts, no external assets, no network**) that opens offline in any browser — run header, summary metrics, per-round convergence bars, quality gate (status / score / verification rate / per-dimension scores + failed checks), findings, fixes, validations, defense events and experience bank. Bilingual (`lang: "zh" | "en"`, defaulting to the config language), every user / project / model-controlled string HTML-escaped and severity CSS classes chosen from an allowlist (hostile names, paths or findings cannot inject markup), with an explicit empty state when nothing ran yet. `write:true` persists it to `.iterate/report.html`. The observatory export bar adds **导出 HTML 报告 / Export HTML report** right after the JSON report button, downloading `iterate-report-<timestamp>.html` as `text/html;charset=utf-8` (clipboard fallback shows the document verbatim when downloads and clipboard are unavailable); Markdown exports now download with `text/markdown;charset=utf-8`. The tool and the client share the same renderer (`src/report-render.ts`), so the file, the PR report and the browser view can never disagree.
- **Direct-subagent orchestration protocol for dsh 0.4+ (v3.26)** — dsh `0.4.0-alpha.1` removed the `workflow` tool (and the subagent structured-output `schema` / `outputSchema`), which the previous injected prompt told the model to call. The skill prompt now teaches two routes selected from the live tool list: the legacy canonical `workflow` scripts on dsh ≤ 0.3.x, and a complete **Direct Subagent Orchestration Protocol** on dsh 0.4+ where the parent calls deterministic iterate tools itself and delegates only read-only reviewer subagents (one per dimension, launched in a single assistant message, concurrency cap 8) and per-file fixers (which must go through `iterate_fix`, never direct edits). It defines `subagent` / `subagent_fork` + `send_message` / `wait_agent` / `list_agents` / `list_subagent_models` usage (route fields only when the tool schema exposes them and `list_subagent_models` verifies them; never pass `schema` / `label` / `phase`; end the turn while waiting instead of polling), a strict JSON return contract with fence stripping, string-aware balanced-brace extraction, one `send_message` retry per failed reviewer, schema retry ≤ 3 attempts, and the same fail-closed guarantees as the workflow scripts (unusable reviewer output is never reported as converged, rollback on validation failure, config errors abort without rollback, unverified runs bank no experience, checkpoint cleared only on clean finish). Legacy sections are labelled `legacy workflow tool only`; hosts exposing neither orchestration surface are told to stop instead of simulating the loop.
- **dsh compatibility migration to `0.4.0-alpha.2` (v3.26)** — `dshReleases` 43 → 46 (adds `0.3.0-rc.5`, `0.4.0-alpha.1`, `0.4.0-alpha.2`), peer ranges and all `@deepseek-ai/dsh-*` devDeps aligned to `0.4.0-alpha.2` (`@deepseek-ai/cordis` `4.2.2-alpha.4`). Every `0.4.0-alpha.1` breaking change was checked: the two that affect this plugin (`workflow` removal, subagent structured-output removal) are migrated above; `ctx.on` / `ctx.once` callbacks without options, single-segment `ctx.get('slots' | 'theme' | 'workingDirectory' | 'contextMenus' | 'shortcuts')` service keys, `SessionPersistence`, `agents.create`, Forge, `agent/request-finish` and `dsh-agent-tool-presentation` are not used by the plugin; `0.4.0-alpha.2` (`Fiber.signal` / `task()`, Forge six sub-services, PTC `scoped-repl`, TS 7.1, full-text session search) is host-side only. New plugin-surface opportunities (`0.4.0-alpha.1` sidebar workspace action / mark slots, auxiliary model routing) are recorded as backlog in `DESIGN-iterate-plugin.md` §11.
- **Inline tool-call verdicts (v3.27, dsh 0.4.1-alpha.1 `tool.call.annotation`)** — every iterate tool call row in chat now carries a compact verdict badge derived from the **real session result**, not from copied args: review findings count + high/critical severity (or plan-ready / no-findings), quality gate status + score, validation pass/fail/exit or rejected/timeout/cancel, preflight ready/blockers, fix (+lines), rollback and triage results, and tool errors (error message in the tooltip). The host passes only `{callId, toolName}`; `toolCallAnnotationFromSession` / `toolCallAnnotationFromSessions` in `lib/parse.js` locate the recorded result in the same session cache the dashboard renders, so the badge can never disagree with the panels or invent a verdict. Unknown tools, unrecognized payloads and hostile session shapes render nothing; the badge is a single 18px, 260px-max truncated line (160px on narrow screens) with tone colors (`ok` / `warn` / `bad` / `info`), `title` + `aria-label`, and a host that predates the slot never declares it (inject is a no-op, the call row is unchanged).
- **Triage export + verdict-aware assignment (v3.28)** — `skip` verdicts had no downstream effect: they lived only in localStorage and were silently handed to the model by 指派修复. Now **导出分诊结果 / Export triage** copies a Markdown report of every `keep` / `skip` / `ignore` verdict (counts, 1-based rows, `file:line`, dimension, severity, escaped summaries, zh/en), and 指派修复 only assigns `keep` findings (disabled with an explanation when none are fixable). Backend hardening in the same round: `iterate_triage` no-op requests (duplicate `apply`, empty payload, unmatched `remove`, `clear` on an empty/missing list) return without rewriting the config, minting a backup or creating `iterate.config.yaml`; blank/whitespace-only `validation.commands` entries are rejected by both `validateConfig` and `validateConfigUpdates`, `flattenCommands` trims and drops blanks, and `isCommandAllowed` refuses an empty command (a blank shell command would otherwise exit 0 and fake a passing validation).
- **dsh compatibility migration to `0.4.1-alpha.1` (v3.27)** — `dshReleases` 46 → 50 (adds `0.4.0-alpha.3`, `0.4.0-rc.1`, `0.4.0-rc.2`, `0.4.1-alpha.1`), peer ranges extended and all `@deepseek-ai/dsh-*` devDeps aligned to `0.4.1-alpha.1` (`@deepseek-ai/cordis` `4.3.1-alpha.1`). Release notes were read in full for all four releases. Breaking changes were grep-verified unused by the plugin: `workflow` / Ralph removal and subagent structured output (already migrated to the v3.26 direct-subagent protocol, no runtime tool call), `ctx.use()` vs `ctx.plugin()`, lifecycle `id`/`isLive`/`isReady`/`isDisposed`, `FiberError` / `ctx.serial()` / `ctx.bail()` (Cordis runtime, not used), `ctx.on`/`ctx.once` listener-only calls (no options object), single-segment service keys (unaffected by `.` → `:`), `agents.create` / `AgentFactory.start` / `agentCarrier` / `parentAgentOptionsForDelegation` / `agent/request-finish`, `SessionPersistence.capabilities` / `reserveDeletion`, `workspace/session-stop`, `MessageSourceMap`, `dsh-agent-tool-presentation`, `run_code` sandbox inheritance, `deepseekAccount`, `agentPresets.recompose`, `dsh-shell-local`, `writeText` / `writeBytes` `FsWriteOptions`, SSH protocol 4. **C-class verdict:** new `tool.call.annotation` slot → **【可转化】converted to the verdict badges above**; sidebar workspace action/mark slots (`sidebar.workspaces.header.action`, `sidebar.workspaces.session.menu.item`, `sidebar.workspaces.session.row.action`, `sidebar.session.row.leading|trailing`) → **【可转化】not converted this round**, recorded in `DESIGN-iterate-plugin.md` §11 (needs session-by-id data plumbing / a designed workspace surface, not a half-built panel); the rest of `0.4.0-alpha.3` / `rc.1` / `rc.2` / `0.4.1-alpha.1` (long-session responsiveness, compaction reasoning effort, session full-text search, auxiliary model config, multi-folder workspaces, Auto Review, session-mode simplification, Markdown typography, failed-turn diagnostics, subagent model picker, Computer Use, sidebar CodeMirror preview, Cordis/account/shell/fs API migrations, pi-ai/OAR, plugin manager / experimental session search plugin, file permission 0644 fix, fork button fix) → **【不可转化】** host/CLI/editor-side with no plugin-consumable surface.

The UI layer is **defensive by design**: it degrades gracefully if any of `slots` / `theme` / `React` is unavailable — it never crashes the client.

### Behavior beyond the tools

Beyond the 20 registered tools (full reference further down), the plugin closes several loops end to end:

- **Findings triage loop** — review → UI triage (y/n/a) → `iterate_triage` writes back `known_intentional` → auto-filtered next round
- **Structured fix system** — each fix backs up first, writes a registry entry, records the diff; a failed validation can be reverted with `iterate_rollback`
- **Breakpoint resume** — checkpoints saved at the start of each round; interrupted long iterations can resume
- **History audit** — `iterate_history` reads the decision log (filtered by `type` / `since` / `round` / fixed `file` / `limit`, default latest 50, cap 200) plus a fix-registry summary (per-round fixed/failed counts, scoped by the same round/file filters) to audit run process and fix details
- **Runtime cleanup** — `iterate_prune` removes stale decision-log entries, stale checkpoints, orphaned fix backups, empty rounds and stray temp files left by crashed atomic writes; dry-run by default (report-only), real cleanup requires `dryRun:false`, and every cleanup is logged
- **Config read / write** — `iterate_config` supports validated, backed-up, rollback-capable partial writes; since v3.7 the settings page can also **read the effective config back** (instruction + inline current value)
- **Session-aware project root (v3.7)** — on dsh ≥ `0.2.1-alpha.2` the plugin follows the session's *mutable* working directory through the host's `WorkingDirectoryService` instead of the immutable `Session.header.cwd`, so a mid-session directory switch redirects everything under `.iterate/` (config, decision log, checkpoints, fix backups, approval policy) to the workspace actually in use. The service is feature-detected with a `header.cwd` fallback on every failure mode, so older hosts behave exactly as before.
- **v3.2 Experience Bank** — `iterate_experience` queries historical fixes and patterns with search / filter / adopt, and can persist new verified fixes (`add`) — re-adding the same pattern+dimension bumps its hit count instead of duplicating it
- **v3.2 Quality Gate** — `iterate_quality_gate` reads quality gate status with per-dimension convergence rates and PASS/FAIL, and can recompute + persist a fresh certificate (`compute`) from this round's findings / validation results (real convergence from `findingsByRound`)
- **v3.2 Defense Events** — `iterate_defense_events` queries defense events (precondition failures, rollbacks, invariant violations, assumption falsifications) and can `record` new ones; readable labels follow the project language (en / zh)

---

## 📦 Installation

### From npm

```bash
dsh plugin --profile web add iterate-plugin
# or
pnpm add iterate-plugin
```

### From GitHub (dsh ecosystem third-party install)

dsh officially supports installing plugins directly from a GitHub repo: `dsh plugin --profile web add "github:owner/repo#ref"` (repo root is the plugin, auto-enabled once `dsh.bundle` is declared). This plugin's standalone [iterate-plugin repository](https://github.com/jingzhao-l/iterate-plugin) has the repo-root-is-plugin publish point, synced from the main repo via `git subtree`, content identical to the npm package:

```bash
dsh plugin --profile web add "github:jingzhao-l/iterate-plugin#main"
```

After installation, restart the dsh service (recommended `dsh web --patch`) and refresh the page so both the host and the client UI layer load.

### Local development / source mount

```bash
dsh plugin --profile web add /path/to/iterate-skill/harness/iterate-plugin
# or
pnpm add /path/to/iterate-skill/harness/iterate-plugin
```

Then add to your profile `cordis.patch.yml`:

```yaml
- insert:
  - id: iterate-plugin
    name: 'iterate-plugin'
```

> The package carries its own `dsh.bundle.patch` (i.e. `cordis.patch.yml`); the npm package's `files` whitelist is `src` / `lib` / `dist` / `cordis.patch.yml` / `README.md` / `README.zh-CN.md` / `LICENSE`. `dist/` is the compiled output of the TypeScript server-side logic, shipped with the package so it works with dsh's `github:owner/repo#ref` git-clone install (Node does not strip TS types under `node_modules`).

---

## 🧭 Using the UI in dsh

The browser client has **no filesystem access** — every panel renders from the dsh session stream (tool results the model echoes back). That is why the plugin's UI is built around one interaction paradigm: **copy an instruction from a button → paste it back into the chat → the model calls the matching tool → the panel fills**. Client buttons never spawn processes.

### Starting an iteration (empty dashboard)

With no report yet, the convergence dashboard shows two buttons — **「完整迭代」 (full iteration)** and **「仅评审」 (review-only)** — each copying a **natural-language instruction** to the clipboard. These are **not slash commands**: the plugin registers no `/iterate` command; paste the text into the conversation and the model runs the iterate workflow through the orchestration route available in the host (`workflow` on dsh ≤ 0.3.x, the direct-subagent protocol on dsh 0.4+). The full-iteration instruction also asks the model to preflight `validation.commands` first — if none is configured it stops and asks you to write one (the same fail-closed rule the workflow enforces), so an unprotected run never looks green.

While a run is active the dashboard switches to a **running state** (round + workflow-phase chips) instead of the static empty state, and the start buttons are hidden.

### Triage panel shortcuts

Focus must be inside the triage panel (the handler ignores keys typed elsewhere):

- `y` — keep the finding for fixing; `n` — skip it; `a` — mark it known-intentional (write-back candidate)
- `↑` / `↓` — move between findings (auto-advances after a verdict)
- batch buttons `y` / `n` / `a` apply the verdict to all findings at once

To write verdicts back, mark entries with `a` and click **生成应用指令** — it copies an `iterate_triage apply` instruction for exactly those entries (the tool validates, dedupes by file|dimension|line, backs up, and rolls back on failure). Paste it back, then click **回读已写入条目** to copy an `iterate_triage list` instruction and confirm what actually landed — the write-back → readback closed loop. To undo a mis-triage (or one made moot by a fix), click **撤销已标记条目** to copy an `iterate_triage remove` instruction using the same keys, or **清空全部条目** to reset the whole list. **Export triage** copies the full decision set (including every `skip`) as Markdown; **指派修复** honors verdicts and only assigns `y` (keep) findings.

### Observatory tabs & shortcuts

The observatory below the input carries **13 tabs**: the live activity stream (default) plus **F1**–**F12**:

`F1` review threads · `F2` convergence trend (incl. per-round comparison) · `F3` finding locations · `F4` fixes + rollback · `F5` checkpoint resume · `F6` run console · `F7` decision timeline · `F8` quality gate · `F9` experience bank · `F10` defense events · `F11` preflight · `F12` cross-session quality trend

**Cross-session trend (v3.23)** — F12 compares the latest archived session with the previous one: gate score / validation pass rate / findings / critical count / rounds deltas, an explicit **Regressions** list (higher findings or rounds, lower gate score), **Sticky dimensions** (a dimension that has not passed for consecutive sessions), a 12-point gate-score sparkline and a per-session table. The history lives in `.iterate/runs.json`, written automatically by `iterate_transcript capture` (one point per dsh session, upserted by `session:<id>`) and readable/repairable through `iterate_trend`. Buttons copy the `iterate_trend list` / `record` / `remove` instructions and the Markdown table; the list action doubles as refresh because the browser has no filesystem access.

**Cross-session comparison (v3.16)** — the F2 tab also carries a **跨会话对比 (cross-session comparison)** block: **存为对比基准** saves the current run's summary (rounds / findings / critical+high / fixes applied / failed fixes / validation pass rate / quality-gate score, persisted to `localStorage`) and **与基准对比** renders the next run against it side by side with a directional delta (better / worse tinted). This replaces the old "export two JSONs and diff by hand" chore; a corrupt / stale saved baseline reads as "no baseline", never a phantom run.

Press `1`–`9` to jump to F1–F9, `0` for F10, and `-` to return to the live stream.

### Disk snapshot pull & export

- **拉取磁盘快照 (pull disk snapshot)** — a new session (or a refresh) starts with empty panels even when `.iterate/` already holds artifacts on disk. The pull button copies an instruction asking the model to call the read-side tools (`iterate_status`, `iterate_transcript` `read`, `iterate_quality_gate` `read`, `iterate_experience` `list`, `iterate_defense_events` `list`, `iterate_trend` `list`, `iterate_history`) and echo their **full** results into the stream; the session scanners then fill the dashboard, F2, F5, F8, F9, F10 and F12. Empty states distinguish "no data on disk" from "not pulled yet".
- **导出 JSON (export)** — one click serializes the whole observatory to JSON: manifest + live feed + `qualityGate` + `experienceBank` + `defenseEvents` + `report` (download first, copy-to-clipboard fallback).
- **导出 HTML 报告 (v3.26)** — the observatory export bar downloads the current run as a self-contained `.html` document (`text/html;charset=utf-8`, no scripts / external assets) — double-click it offline and it renders the same report the tool returns; when the browser blocks downloads and the clipboard it falls back to showing the exact document for manual copy.

### Chat report card (v3.19)

An assistant reply that ends with a fenced block ```` ```iterate-report ```` (followed by the JSON of an `iterate_report` run) renders as an **interactive run card** instead of a wall of raw JSON:

- verdict + project (converged / running / max rounds / validation-aborted), rounds, findings + severity mix, fixes applied, validations passed;
- the quality gate (status, score, verification rate, per-dimension scores);
- the top three findings (severity badge, `file:line`, summary; `+N more` for longer lists);
- **copy Markdown** (a PR-pasteable report), **copy JSON**, and **open command center** (the live observatory) right in the chat.

This is built on dsh **0.2.2-rc.2's** keyed fence slot (`conversation.chat.markdown.fence`): the plugin registers a layer for the `iterate-report` language. A host that predates the slot keeps the plain code block — nothing is lost, nothing crashes. While a message is still streaming, the layer yields the code block untouched (no half-parsed flash); an unparsable payload falls back to the code block with a short warning; `meta="compact"` (```` ```iterate-report compact ````) hides the findings list for a denser card.

The fence is produced two ways:
- **observatory → 复制聊天卡片 (copy chat card)** — copies the exact fence for the current run;
- **`iterate_report { format: "fence" }`** — renders the same fence as the tool's output (paste the returned content into a reply).

Both use the identical normalized JSON the report export uses, so the card can never disagree with the file/PR report.

### Config management from the settings page

The settings section copies a config-edit guide that lists the supported `iterate.config.yaml` fields — including `validation.commands` (with an explicit warning that an empty list means every round runs unprotected) — and offers a **field picker**: choose a field, and the button generates the matching `iterate_config write` instruction (schema-validated, auto-backup, auto-rollback) for you to paste back.

**Reading back what actually landed** — the matching **回读当前配置 / Read back current config** button copies an `iterate_config` `{ operation: "read" }` instruction; when the model echoes the result into the session, the card shows the current value of the selected field right under the picker (arrays inline, e.g. `["npm test","npm run lint"]`). Three states are told apart honestly: *nothing read back yet*, *the value*, and *read back but this field is absent* (the built-in defaults are in play). If the clipboard refuses, the read instruction is revealed in the panel for manual copy — the button is never a dead end.

---

## 💬 Usage

### dry-run mode (read-only review, no file changes)

When you want "just review repeatedly, modify nothing", an example prompt:

```
dry-run review this project, find all issues across all dimensions
```

The plugin auto-triggers the iterate workflow:

1. `plan` → read config, generate the review plan
2. `loop` → review dimensions in parallel each round, only new findings → deterministic aggregation / dedupe → convergence stats → stop when no new findings
3. `meta-review` → audit report consistency
4. `report` → output final result

### normal mode (autonomous closed-loop iteration)

When you want "iterate this project / fix the issues found", an example prompt:

```
iterate on this project, fix all atomic issues
```

Workflow:

1. `plan` → read config
2. `loop` → parallel review → aggregate / dedupe → parallel atomic fixes → run validation commands → rollback on failure → log → stop when no new findings
3. `report` → output fix statistics

---

## ⚙️ Project configuration

Put `iterate.config.yaml` at the project root:

```yaml
# Review goal (e.g. "Improve code quality of the project")
goal: "Improve code quality of the project"
# Review dimensions (pick from the plugin's predefined set or customize)
dimensions:
  - correctness
  - security
  - performance
  - maintainability
  - code-style
# Max review rounds
max_rounds: 3
# Review scope
review:
  scope: full  # full = whole project, changed-only = only changed files
# Atomic fix threshold (max lines a single fix may change; beyond requires force)
atomic:
  max_lines: 20
# Known intentionally-unfixed issues (filtered out, never re-reported)
personalization:
  known_intentional:
    - file: src/example.ts
      line: 42
      dimension: security
      reason: "Intentional for demonstration"
# Validation commands (run after fixes; results logged)
validation:
  commands:
    - npm test
    - npm run typecheck
```

> The config can be read and **validated-partially-written** via `iterate_config` (auto backup, auto rollback on write failure).

---

## 🔧 Registered tools (20)

- `iterate_config` — read / write `iterate.config.yaml`. `operation=read` returns the full config or a named section; `operation=write` schema-validates, backs up, then merges and writes — auto rollback on failure; **v3.13 `operation=detect` inspects the project manifest (package.json scripts / pytest / Cargo / Go / Make) and proposes a ready-to-apply `validation.commands.default` set** (`apply:true` installs it in one call, refused unless `force:true` when commands already exist)
- `iterate_validate` — run a whitelisted validation command, return the result
- `iterate_decision_log` — append a decision log entry (append-only, never edits old ones), stored in `.iterate/decision-log.jsonl`
- `iterate_context` — read the `SKILL.md` / `ITERATE.md` context
- `iterate_review` — deterministic review engine: `plan` builds the plan, `aggregate` dedupes + converges, `meta-review` audits report consistency. Pure computation, no filesystem access
- `iterate_triage` — manage `personalization.known_intentional`: `apply` validates, dedupes (file|dimension|line), backs up and writes back to config; `remove` un-marks entries by the same match (same backup + rollback); `clear` resets the whole list; `list` reads back the current entries. No-op requests (duplicate `apply`, unmatched `remove`, `clear` on an empty/missing list) leave the config and backup history untouched. The only channel for the browser triage panel to write back to config
- `iterate_fix` — apply **one atomic fix**: validates the relative path, backs up the original file, enforces atomicity via `atomic.max_lines` (skippable with `force`), writes new content, records a FixRecord and an `atomic_fix` log. The only legal file-modifying entry in normal mode
- `iterate_diff` — view accumulated fix changes: with `file`, returns the unified diff against the first backup; without it, a per-fixed-file summary
- `iterate_rollback` — roll back an applied fix: restore the file from backup, remove that FixRecord from the registry, append a `revert` log. Used after a failed round validation
- `iterate_checkpoint` — iteration breakpoint: `save` persists progress to `.iterate/checkpoint.json`, `load` reads it back, `resume` loads + bumps the resume counter (interruption recovery), `clear` removes it (bounded findings payload, `round ≤ maxRounds` enforced). Resumable interrupted long iterations
- `iterate_status` — summarize current iteration state: mode, current/last round, fixes applied, remaining architectural, decision-log entry count, whether a checkpoint exists; **v3.4: also surfaces the persisted quality-gate snapshot, experience-bank summary, and defense-events summary** (`qualityGate` / `experienceBank` / `defenseEvents`)
- `iterate_history` — read iteration history (read-only): decision-log entries (filter by `type` / `since` / `round` / fixed `file` / `limit`, default latest 50, cap 200) + fix-registry summary (per-round fixed/failed counts, scoped by the same round/file filters; a `file`-scoped summary recomputes counts from the kept records). For auditing the run, tracing logs, and inventorying fixes
- `iterate_prune` — clean runtime artifacts: stale decision-log entries (by `retainDays`, default 30), stale checkpoints, orphaned fix backups, empty rounds, stray temp files (crashed atomic writes). Dry-run by default (report-only); real cleanup with `dryRun:false`, each cleanup logged
- `iterate_transcript` — runtime observatory: persist review transcripts, threads, fixes, and nudge directions to `.iterate/transcript.json` for the client observatory. **v3.9: `read` recovers a summary manifest from the session log's run record when the file is lost/corrupt (`recovered:true`); `capture` links the run to the dsh session (`sessionRecord`); `recall` lists this session's run records (newest first)**
- `iterate_experience` — **v3.2** query the experience bank (list / search / get), `add` a new verified fix (re-adding the same pattern+dimension bumps its hit count instead of duplicating it), or **v3.5 remove a stale/incorrect entry by `id`** so bad experiences never resurface. **v3.25 `match`**: pass the current review `findings` and get every historical entry scored `0–100` against each finding (dimension, file/path proximity, shared text, severity, tags, hit count) with reasons + matched fields, ranked and bounded by `limit` (default 50, cap 100), `perFinding` (default 3, cap 10) and `minScore` (default 1); optional `dimension` / `tags` filters narrow the candidate bank before scoring; `match` is read-only and concurrency-safe. Persists to `.iterate/experience.json`
- `iterate_quality_gate` — **v3.2** read the quality certificate (`read`), or recompute + persist a fresh one (`compute`) from findings, validation results, `findingsByRound`, and `fixedByDimension`. Real per-dimension convergence rates. **v3.5: `clear` removes the persisted certificate to reset a stale gate before a fresh iteration**
- `iterate_defense_events` — **v3.2** query defense events (list / counts), `record` a new one, or **v3.5.3 `clear` the persisted stream** so a fresh iteration starts without stale defensive data. Human-readable labels follow the project language (en / zh)
- `iterate_report` — **v3.9** export the run as a portable report. `format:"markdown"` (default) renders a PR-pasteable report (run header, quality gate, findings, fixes, validations, defense events, experience bank); `format:"sarif"` renders a SARIF 2.1.0 log for CI / GitHub Code Scanning (one rule per review dimension, severity → error/warning/note, file+line locations, suggested fix attached). **v3.11: `format:"json"` renders the COMPLETE normalized run model as machine-readable JSON** (findings, fixes, validations, convergence, quality gate, experience bank, defense events — the lossless format for CI dashboards / PR bots). **v3.26: `format:"html"` renders a self-contained single-file HTML report** (inline CSS, no scripts, no external assets; convergence bars, metrics, quality gate, findings, fixes, validations, defense events, experience bank; hostile strings escaped; zh/en) and `format:"fence"` renders the interactive chat report card. `write:true` persists it to `.iterate/report.md` / `.iterate/report.sarif` / `.iterate/report.json` / `.iterate/report.html`; `lang` (zh | en) selects the report language. Read-only apart from the optional report file
- `iterate_preflight` — **v3.12** read-only pre-run readiness check. Returns a structured checklist: `validation.commands` configured (an empty set means the loop cannot prove fixes — **blocking**), whether the project is a git repository, how many files are uncommitted, whether a stale FAIL quality gate is persisted, and whether an interrupted checkpoint is waiting. Each check carries structured facts (`{ id, status: pass|warn|fail, detail }`) the observatory F11 panel localizes into a sentence + offers the exact fix instruction. **v3.13: when nothing is configured, the blocking check auto-detects commands from the manifest and ships them as `suggestedCommands`/`ecosystem`/`detectedFrom`** so F11 offers a one-click 「应用建议」. Never mutates config, files, or artifacts
- `iterate_trend` — **v3.23** cross-session quality trend. `list` (default) normalizes `.iterate/runs.json` and returns `{count, summary, markdown}`: latest-vs-previous gate-score / validation-rate / critical / findings / rounds deltas, explicit regressions, dimensions that keep failing across sessions, a 12-point series, average rounds and convergence speed, plus a PR-pasteable Markdown table (`lang` zh | en, `limit` 1–50). `record` snapshots the current transcript + quality gate (capture does this automatically; use it to import an older run), `remove` drops one archived identity by `runId`, and `clear` resets the archive. Reads tolerate a missing/corrupt archive; writes take the shared `trend` lock and the atomic writer; a corrupt archive is backed up before replacement. Never touches source files

---

## 📁 Runtime artifact layout

All runtime state lives under `.iterate/` at the project root (can be excluded via `.gitignore`):

```
.iterate/
  decision-log.jsonl      # append-only decision log (plan/review/fix/revert…)
  checkpoint.json         # iteration breakpoint (resume)
  transcript.json         # runtime-observatory manifest (per-reviewer threads, trend, fixes, timeline, nudge)
  transcript-live.ndjson  # append-only near-real-time reviewer-activity feed (read/fix/rollback/validate…), byte-capped
  experience.json         # v3.2: experience bank (historical fixes and patterns, accumulated across sessions)
  quality-gate.json       # v3.2: quality gate snapshot (dimension convergence, verification pass rates, PASS/FAIL)
  defense-events.json     # v3.2: defense events stream (precondition failures, rollbacks, invariant violations, assumption falsifications)
  runs.json               # v3.23: cross-session quality archive (one point per dsh session; F12 / iterate_trend)
  fixes/
    registry.json         # fix registry (list of FixRecords, grouped by round)
    <fix-id>_<ts>.bak     # original file backup before each fix
```

---

## 🔐 Permissions, dependencies & compatibility

### Node.js / DSH compatibility

- **Node.js**: `>=20` (`package.json` `engines.node`).
- **DSH**: declares `dsh.compatibility.dshReleases` in `package.json` — **that
  field is the single source of truth** for release compatibility (this README
  mirrors it verbatim; update both together). The following official releases
  are declared `compatible`: `0.1.1-rc.1`, `0.1.2-alpha.4`, `0.1.2-alpha.5`,
  `0.1.2-rc.1`, `0.1.3-alpha.1`, `0.1.5-alpha.1`, `0.1.5-alpha.2`,
  `0.1.5-rc.1`, `0.1.5-rc.2`, `0.1.6-alpha.1`, `0.1.6-alpha.2`,
  `0.1.7-alpha.1`, `0.1.7-alpha.2`, `0.1.7-rc.1`, `0.1.7-rc.2`, `0.2.0-rc.1`,
  `0.2.0-rc.2`, `0.2.1-alpha.1`, `0.2.1-alpha.2`, `0.2.1-alpha.3`,
  `0.2.1-alpha.4`, `0.2.1-alpha.5`, `0.2.1-rc.1`, `0.2.1-rc.2`,
   `0.2.1-rc.3`, `0.2.1-rc.4`, `0.2.1-rc.5`, `0.2.2-alpha.2`,
  `0.2.2-alpha.3`, `0.2.2-rc.1`, `0.2.2-rc.2`, `0.2.2-rc.3`,
  `0.2.2-rc.4`, `0.2.2-rc.5`, `0.2.3-alpha.1`, `0.2.3-alpha.2`,
  `0.2.3-alpha.3`, `0.2.3-alpha.4`, `0.3.0-alpha.1`, `0.3.0-rc.1`,
  `0.3.0-rc.2`, `0.3.0-rc.3`, `0.3.0-rc.4`, `0.3.0-rc.5`,
  `0.4.0-alpha.1`, `0.4.0-alpha.2`, `0.4.0-alpha.3`, `0.4.0-rc.1`,
  `0.4.0-rc.2`, `0.4.1-alpha.1` (50 releases,
  `0.1.1-rc.1` … `0.4.1-alpha.1`).
  The plugin is built against `@deepseek-ai/dsh-tools` /
  `@deepseek-ai/dsh-util-values` `0.4.1-alpha.1` and uses only public contracts
  (tool registration, client slots + theme, bundle patch, and — since v3.9 —
  the session state-record API for session-linked run records).
  It also declares `engines.dsh` (`>=0.1.1-rc.1`) so the dsh ≥ 0.2.2-rc.1
  runtime evaluates compatibility from that single range (earlier runtimes fall
  back to the `@deepseek-ai/dsh-*` peer versions listed in `package.json`).
- **Disposable-Profile evidence (real, `dsh` CLI `0.1.1-rc.1`)**: on a temp
  `$DSH_HOME`, `dsh plugin --profile <p> add <this-repo>` installed the bundle in
  ~449 ms; `dsh --profile <p> --dump-config` composed the `iterate-plugin` bundle
  patch into the profile; `dsh plugin --profile <p> remove iterate-plugin`
  uninstalled in ~602 ms and left zero references in the composed config. A full
  runtime boot was **not** exercised here (no model provider in the disposable
  profile), so `dshOperations` start/rollback stay `unknown`/`partial` — see
  `CHANGELOG.md` for the exact commands and timings.

### Runtime permissions (conservative disclosure)

The plugin runs with the **same process capabilities as the DSH host** and touches the
following capabilities; elevated capability means a DSH Profile install stays
`user-reviewed`/guarded rather than auto-approved:

- **Files** — reads and writes project-local state under `<projectRoot>/.iterate/`
  (decision log, checkpoint, transcript, fix backups/registry, quality gate,
  experience bank, defense events). `iterate_fix` / `iterate_triage` also apply
  in-place edits to the user's source files (path-traversal protected to the
  resolved project root, backups taken before every fix, rollback on failure).
  The client half persists triage verdicts to `localStorage`.
- **Commands** — the plugin's own tools execute a small, strictly bounded command
  surface inside the dsh host process, only when the model calls them: `iterate_validate`
  runs one of the **exact-match whitelisted** commands configured in
  `iterate.config.yaml` `validation.commands` (yes, it shells out via
  `node:child_process`, timeout-capped to ≤600 s); `iterate_review` (changed-only
  scope) runs `git diff --name-only -z <branch>` in the project root. Nothing else
  spawns a process. The client "command buttons" only copy paste-able instruction
  text; they do not spawn processes.
- **Credentials** — this plugin does **not** read or transmit credentials at
  runtime. The sibling **iterate-skill / iterate-harness** components may read git
  credentials / GitHub tokens when the user runs their own Git/API operations; those
  are separate packages and are never loaded by this plugin.
- **Network** — no network access at runtime (everything is local to the project).

### Dependencies

Runtime dependency: `js-yaml` (pinned exact version). The three DSH host
modules the plugin is built against — `@deepseek-ai/cordis`,
`@deepseek-ai/dsh-tools`, `@deepseek-ai/dsh-util-values` — are declared as
**optional `peerDependencies`** so the host's own copies are used instead of a
second one bundled with the plugin (no duplicate module instances; `dsh`
supplies them). They stay pinned in `devDependencies` for local builds and
tests, in lockstep with the newest `dsh.compatibility.dshReleases` entry.

#### Upstream adoption (v3.27.0 → dsh `0.4.1-alpha.1`)

- **Adopted — `tool.call.annotation` inline verdict badges.** dsh
  `0.4.1-alpha.1` added a session-scoped accessory slot rendered beside each
  tool-call row, with owner props `{ callId, toolName }`. The plugin registers
  `iterate-tool-annotation` and derives the badge from the cached session
  result for that call id (review / quality gate / validate / preflight / fix /
  rollback / triage / error), localized in zh + en. Nothing is fabricated:
  calls with no cached result or an unrecognized payload render nothing.
- **Checked and not used:** `ctx.use()` / `ctx.plugin()`, Cordis lifecycle
  `id` / `isLive` / `isReady` / `isDisposed`, `FiberError`, `ctx.serial()` /
  `ctx.bail()`, `ctx.agentPresets.select` / `recompose`, `deepseekAccount`,
  `dsh-shell-local`, `writeText` / `writeBytes` + `FsWriteOptions`, SSH
  protocol 4, `ctx.on` / `ctx.once` with options (listeners only),
  multi-segment service keys (`ctx.get` uses single-segment names),
  `AgentLoop` / `AgentFactory.start` / `agentCarrier` /
  `parentAgentOptionsForDelegation`, `agent/request-finish`, `SessionPersistence`,
  `workspace/session-stop`, `MessageSourceMap`, `dsh-agent-tool-presentation`,
  `run_code`, `workflow` / Ralph (already replaced by the v3.26 direct-subagent
  protocol).
- **Evaluated, backlogged or host-only:** `0.4.0-alpha.3` (long-session
  responsiveness, compaction reasoning effort), `0.4.0-rc.1` (session
  full-text search, auxiliary model config, multi-folder workspaces, Auto
  Review, composer/plugin-manager/sidebar/CUA/IM/desktop/Forge changes,
  context compaction), `0.4.0-rc.2` (0644 new-file permissions, fork button fix)
  and `0.4.1-alpha.1` (Auto Review upgrade, Agent Mode simplification, Markdown
  typography, localized failed-turn messages, subagent model picker, Computer
  Use per preset, sidebar plain-text preview, Cordis/account/shell/fs/channel
  migrations) are host / CLI / editor-side. `0.4.0-rc.1` sidebar workspace
  action/mark slots and session-row action/leading/trailing slots are
  **convertible but not built this round** — recorded in
  `DESIGN-iterate-plugin.md` §11 and `CHANGELOG.md` 3.27.0.
- All `@deepseek-ai/dsh-*` devDependencies are pinned to `0.4.1-alpha.1`;
  `@deepseek-ai/cordis` to `4.3.1-alpha.1`.

#### Upstream adoption (v3.26.0 → dsh `0.4.0-alpha.2`)

- **Adopted — direct-subagent orchestration.** `0.4.0-alpha.1` removed the
  `workflow` tool and the subagent structured-output protocol. The injected
  skill prompt now routes by the live tool list: legacy `workflow` scripts for
  dsh ≤ 0.3.x, the Direct Subagent Orchestration Protocol for dsh 0.4+
  (parent-owned deterministic tools, parallel reviewer subagents reading the
  final reply as strict JSON, per-file fixers through `iterate_fix`, end the
  turn while waiting, fail-closed retry/rollback rules). This is the only
  migration the plugin's runtime path required.
- **Checked and not used:** `ctx.on` / `ctx.once` (called without an options
  argument; the object-only option rule is satisfied), Cordis service keys
  (all single-segment names, unaffected by the `.` → `:` separator change),
  `SessionPersistence` capabilities / `reserveDeletion`, `agents.create`,
  `AgentFactory.start`, `agent/request-finish`, Forge and its six
  sub-services, `dsh-agent-tool-presentation`, `PTC` `scoped-repl`,
  `Fiber.signal` / `task()`.
- **Evaluated, backlogged or host-only:** `0.3.0-rc.5` (pwsh `description`
  optional, background-promotion status) and `0.4.0-alpha.2` (session
  full-text search, long-conversation responsiveness, TS 7.1, workspace
  session deletion, client-input ordering, scroll marks) are host/CLI-side.
  `0.4.0-alpha.1` sidebar workspace action / mark slots and auxiliary model
  routing could become plugin surfaces later; recorded in
  `DESIGN-iterate-plugin.md` §11 and `CHANGELOG.md` 3.26.0 (not implemented
  this round to avoid stacking a half-designed panel on top of the HTML
  report + protocol migration).
- All `@deepseek-ai/dsh-*` devDependencies are pinned to `0.4.0-alpha.2`;
  `@deepseek-ai/cordis` to `4.2.2-alpha.4`.

#### Upstream adoption (v3.8.0 → dsh `0.2.1-alpha.4`)

- **Adopted — the `engines.dsh` compatibility contract.** As of `0.2.1-alpha.4`
  the dsh runtime decides a third-party plugin's compatibility **from
  `engines.dsh` when it is declared** (a semver range, prereleases included),
  ignoring `peerDependencies`; when it is absent the runtime falls back to
  checking the exact `@deepseek-ai/dsh-*` peer versions. The plugin now declares
  `engines.dsh: ">=0.1.1-rc.1"` — the same lower bound as the oldest
  `dshReleases` entry — so a current runtime loads it without flagging the
  exact-pinned peer list, while every host-specific capability stays
  feature-detected (a missing `WorkingDirectoryService`, `ask.displayReason`,
  `ctx.jobs`, etc. still degrade to the safe fallback). Earlier runtimes keep
  using the `@deepseek-ai/dsh-*` peer versions, which are extended through
  `0.2.1-alpha.4`.
- **`0.2.1-alpha.3` / `0.2.1-alpha.4` are otherwise host-level releases** — Web
  sign-in, secret/token masking, minimal-mode image reading, `/compact`, plugin
  hot-reload, custom plugin index sources, and per-model reasoning-level UI. None
  expose a tool/agent/session API this plugin consumes (`defineTool`, `JsonValue`,
  `exec.*`, `tools/pre-execute`, `presentCall`), so no further adoption is
  required this cycle.
- All five `@deepseek-ai/*` packages are pinned to the exact `0.2.1-alpha.4`
  (`@deepseek-ai/cordis` stays `4.0.5-alpha.2`).

#### Upstream adoption (v3.7.0 → dsh `0.2.1-alpha.2`)

- **Adopted — the mutable session working directory.** `src/working-directory.ts`
  resolves the project root through `ctx.get('workingDirectory').get(session)`
  when the host offers it (feature-detected; `header.cwd` fallback on a missing
  service, a throwing service, hostile getters or a non-string result). Needed
  because as of `0.2.1-alpha.2` the immutable header keeps the *original*
  project by design, so reading it after a directory switch would anchor the
  review to the wrong checkout.
- **Evaluated, not adopted:**
  - *Session state-record APIs* (experimental plugins writing/reading their own
    session records) — reaching into shell-owned record internals is fragile
    across alpha releases, and iterate's cross-session state already lives in
    `.iterate/`.
  - *Shared `AGENTS.md` agents directory (`DSH_AGENTS_HOME`)* — a host-level
    instruction concern; the plugin injects its own workflow prompt.
  - *Experimental Git Worktrees plugin* — an upstream agent-workflow feature;
    the plugin's own `git.use_worktree` config predates it and is unrelated
    (per-round git hygiene for the iterate loop).
  - *Removal of the `both` tool-presentation mode* — the plugin never set a
    presentation mode (it renders `presentCall` cards), so nothing to migrate.
  - *Installing the dsh CLI globally from the plugin* — disk cost for a plugin
    that never shells out at runtime.
- All five `@deepseek-ai/*` packages are pinned to the exact `0.2.1-alpha.2`
  (`@deepseek-ai/cordis` stays `4.0.5-alpha.1`). No
install-time lifecycle scripts (`preinstall`/`install`/`postinstall`/`prepare`);
only `prepublishOnly` (build) runs on publish.

### Failure bounds

- All writes are atomic (temp + rename) and confined under `.iterate/`; a crash
  mid-write cannot corrupt the checkpoint/transcript.
- Persistence failures surface as structured `{ ok: false, error }` results instead
  of silent success.
- Fix edits are applied to backups first and rolled back on validation failure.
- The UI degrades gracefully when a slot/service is unavailable.

---

## 🎨 Design

The plugin follows dsh's "everything-is-a-plugin" architecture:

- **Does exactly two things** — injects the system prompt teaching the model the iterate workflow (both orchestration routes) + registers 20 pure-function tools
- **Orchestration follows the host's tool surface** — dsh ≤ 0.3.x runs the canonical `workflow` scripts (`workflow` + `agent` + `parallel`); dsh 0.4+ uses dsh's `subagent` / `subagent_fork` with the parent calling deterministic iterate tools and the runtime delivering completion notices
- **Core logic is entirely pure functions** (dedupe / filter / sort / converge / meta-audit / diff computation / history filtering / cleanup reporting) — unit-testable, no I/O
- **Security model** — file writes confined to the resolved project root (path-traversal protection); always back up before writing, roll back on failure; config writes also back up + roll back; `iterate_prune` is dry-run by default and only clears artifacts under `.iterate/` with every cleanup logged; `iterate_fix` caps content length and `iterate_triage` caps entry count to fend off abnormal oversized payloads
- **Build-free UI** — `lib/client.js` uses a `React.createElement` tree + injected `<style>` tags, all colors via `--dsw-*` tokens, degrading gracefully when a service is missing
- **v3.2 Quality Command Center** — extends the plugin from "passive observation panel" to "active command center + knowledge base" with quality gates (read + compute), experience bank (read + add), defense events (read + record), and native command buttons
- Follows the iterate skill's design principles: deterministic convergence, auditable, least privilege

---

## 🧪 Running the tests

```bash
cd harness/iterate-plugin
npm install
npm run typecheck
npm test
```

All tests pass:

- **Full unit suite + type-check clean** (`npm test`, `npm run typecheck`) — the exact count is intentionally not pinned here to avoid doc drift; see `CHANGELOG.md` for per-release magnitudes
- Coverage: dedupe, filter, sort, multi-round convergence, meta-review audit, path safety, timeout clamping, config read/write + rollback, triage merge, diff computation, checkpoint validation, fix registry, history read + filter, prune cleanup report + dry-run semantics, UI pure functions (select-all key, runtime status guide), **v3.2: experience bank, quality gate, defense events, approval-gate fail-open path**, **v3.9: portable report (markdown + SARIF)**, **v3.11: lossless JSON report (full normalized run model + `.iterate/report.json` persistence)**, **v3.26: self-contained HTML report renderer / escaping / `.iterate/report.html`, observatory HTML + Markdown download MIME, and the direct-subagent orchestration protocol contract**, **v3.27: tool-call annotation derivation (`findToolCallResultById` / `deriveToolCallAnnotation`), session-cache version snapshots, and rendered zh/en badge coverage for all iterate tool families**, **v3.28: triage export builder (verdicts/counts/escaping/zh-en/malformed input), triage no-op write guards (duplicate/empty apply, unmatched remove, empty/missing clear), blank validation-command rejection + flatten trimming, and rendered verdict-aware assign / export / listbox accessibility coverage**.

---

## ⚠️ Disclaimer & License

### Disclaimer

This project is provided "AS IS", without warranty of any kind, express or implied, including but not limited to the warranties of merchantability, fitness for a particular purpose and noninfringement.

**Automated code review and fixing carries inherent risk.** All changes produced in normal mode are generated by AI models and may introduce bugs, regressions, or unintended behavior. Before merging, you should:

- Review every diff before applying it to your main branch or pushing.
- Make sure your project is under git control and can be rolled back (`git restore`, revert, or restore from backup).
- Run your project's own test suite and build checks after each round of fixes.
- Never run this on secrets, credentials, `.env`, or files that must not be modified — configure `protected_paths` accordingly.

Users are solely responsible for the code that is generated, modified, or committed as a result of using this project. By using it, you acknowledge that neither the maintainers nor contributors are liable for any loss, damage, or legal consequences arising from its use.

### License

MIT