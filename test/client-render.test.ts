/**
 * test/client-render.test.ts — mount the browser half under Node.
 *
 * The client (`src/client/index.ts`) is bundled for dsh's GUI loader, where
 * `react` is resolved from the shell's frozen module table through an injected
 * `require`. That indirection is why the client had NO render coverage: it
 * cannot be imported under plain Node. This harness supplies exactly what the
 * shell would (`globalThis.require` → the real react, a `window` with
 * `localStorage`), boots `apply()` with a fake ClientContext, and mounts each
 * registered slot through `react-dom/client` inside jsdom. Panels keep their
 * collapsed-by-default states (the observatory, the guide cards) testable for
 * the first time, because a click is now possible.
 *
 * What this locks down (all previously untestable):
 *   1. every slot component mounts without throwing,
 *   2. the empty / running / report states show the right copy,
 *   3. the bilingual UI dictionary is actually wired (zh and en both render),
 *   4. `apply()` degrades instead of throwing when a service is missing.
 */

import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { describe, it, before, beforeEach, afterEach } from 'node:test'
import { setLang } from '../src/client/i18n.ts'
import { noteSession, resetSessionCache } from '../src/client/session-cache.ts'

// ─── Shell emulation ─────────────────────────────────────────────────────────

const nodeRequire = createRequire(import.meta.url)

interface Registration {
  meta: { name: string; id: string; order?: number; label?: () => string; select?: (owner: unknown) => unknown }
  render: (props: Record<string, unknown>) => unknown
}

const registrations: Registration[] = []

function fakeClientContext(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    slots: {
      inject(_slot: string, getLayer?: () => void) {
        // The real service resolves the layer lazily; the layer body performs
        // the register() call.
        try {
          getLayer?.()
        } catch {
          /* a missing layer must not break apply() */
        }
      },
      register(meta: Registration['meta'], render: Registration['render']) {
        registrations.push({ meta, render })
        return () => {}
      },
    },
    theme: { overrideTokens: () => () => {} },
    on: () => () => {},
    effect: () => () => {},
    get: () => undefined,
    ...overrides,
  }
}

type ReactApi = {
  createElement(type: unknown, props: Record<string, unknown> | null, ...children: unknown[]): unknown
  act(cb: () => void | Promise<void>): void | Promise<void>
}
/**
 * The slice of the DOM API these tests use, declared locally because the root
 * tsconfig (correctly) has no `DOM` lib — the plugin's server half must never
 * reach for `window`. jsdom provides the real implementation at runtime.
 */
interface Rendered {
  textContent: string | null
  querySelector(selector: string): Rendered | null
  querySelectorAll(selector: string): Rendered[]
  getAttribute(name: string): string | null
  click(): void
  remove(): void
}

interface TestDocument {
  createElement(tag: string): Rendered
  body: { appendChild(child: Rendered): void }
  querySelector(selector: string): Rendered | null
}

interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  clear(): void
}

/** The jsdom surface this harness touches — typed locally for the same reason. */
interface JSDOMLike {
  window: {
    document: TestDocument
    navigator: { language?: string }
    localStorage: StorageLike
    HTMLElement: unknown
    Element: unknown
    Node: unknown
    Blob: unknown
    URL: unknown
    getComputedStyle(el: unknown): unknown
  }
}

type Mount = (props: Record<string, unknown>) => Rendered

let client: { name: string; inject: readonly string[]; apply(ctx: unknown): void }
let React: ReactApi
let createRoot: (container: Rendered) => { render(el: unknown): void; unmount(): void }
let document: TestDocument
let localStorage: StorageLike

before(async () => {
  const { JSDOM } = nodeRequire('jsdom') as {
    JSDOM: new (html: string, opts?: { url?: string }) => JSDOMLike
  }
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://dsh.local/' })
  const define = (key: string, value: unknown) =>
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  define('window', dom.window)
  define('document', dom.window.document)
  define('navigator', dom.window.navigator)
  define('localStorage', dom.window.localStorage)
  define('HTMLElement', dom.window.HTMLElement)
  define('Element', dom.window.Element)
  define('Node', dom.window.Node)
  define('Blob', dom.window.Blob)
  define('URL', dom.window.URL)
  define('getComputedStyle', dom.window.getComputedStyle.bind(dom.window))
  // Pin a Chinese locale so the suite's copy assertions are deterministic:
  // `apply()` resolves the startup language from navigator.language, and a
  // zh-CN locale is what a Chinese user's browser reports. The English path is
  // exercised explicitly through the settings switch instead.
  Object.defineProperty(dom.window.navigator, 'language', { value: 'zh-CN', configurable: true })
  // React's act() refuses to run outside a test environment otherwise.
  define('IS_REACT_ACT_ENVIRONMENT', true)
  document = dom.window.document
  localStorage = dom.window.localStorage

  // dsh's loader injects `require`; Node ESM has none, so mirror the shell.
  define('require', (id: string) => nodeRequire(id))
  React = nodeRequire('react') as ReactApi
  createRoot = (nodeRequire('react-dom/client') as { createRoot(c: Rendered): ReturnType<Mount2Root> }).createRoot
  client = (await import('../src/client/index.ts')) as typeof client
})

type Mount2Root = () => { render(el: unknown): void; unmount(): void }

/** Apply the plugin once and return a mount helper per registered slot id. */
function boot(): Map<string, Mount> {
  registrations.length = 0
  client.apply(fakeClientContext())
  const byId = new Map<string, Mount>()
  for (const r of registrations) {
    // A settings.section and its settings.section.icon share the same `id`
    // (the shell matches them by id). The panel registers first, so keep it as
    // the mountable entry; the icon is asserted directly via `registrations`.
    if (!byId.has(r.meta.id)) {
      byId.set(r.meta.id, (props) => {
        const container = document.createElement('div')
        document.body.appendChild(container)
        const root = createRoot(container)
        React.act(() => {
          // dsh mounts the registered `render` as a component (owner props), so
          // a raw layer (the iterate-report fence) can use hooks. A slot render
          // that already returns an element behaves identically under it.
          root.render(React.createElement(r.render as never, props))
        })
        return container
      })
    }
  }
  return byId
}

// ─── Fixtures ────────────────────────────────────────────────────────────────

const FINDING_A = {
  file: 'src/app.ts',
  line: 12,
  dimension: 'correctness',
  severity: 'high',
  summary: 'Off-by-one when the list is empty',
  detail: 'The guard runs after the index is already computed.',
}
const FINDING_B = {
  file: 'src/util.ts',
  line: 4,
  dimension: 'security',
  severity: 'low',
  summary: 'Unbounded log line',
  detail: 'User input is echoed into the log without truncation.',
}

/** A review report that satisfies `isReviewReport` and survives normalization. */
function reportFixture(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 1,
    rounds: [{ round: 1, findings: [FINDING_A, FINDING_B] }],
    findings: [FINDING_A, FINDING_B],
    convergence: { totalRounds: 3, findingsByRound: [2], converged: false },
    ...overrides,
  }
}

/** A running transcript (round 2 of 3, mid-review). */
function transcriptFixture(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 1,
    project: '/srv/proj',
    updatedAt: '2026-10-11T00:00:00.000Z',
    active: true,
    mode: 'normal',
    taskMode: 'iterate',
    goal: 'ship it',
    phases: ['review'],
    round: 2,
    maxRounds: 3,
    rounds: [],
    convergence: [],
    findings: [],
    fixes: [],
    validations: [],
    ...overrides,
  }
}

/** Click helper that keeps React in the loop (state updates flush inside act). */
function click(el: Rendered | null | undefined): void {
  assert.ok(el, 'element to click exists')
  React.act(() => el.click())
}

function buttonByText(root: Rendered, text: string): Rendered | undefined {
  return [...root.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(text))
}

const containers: Rendered[] = []
function mountSlot(slots: Map<string, Mount>, id: string, props: Record<string, unknown> = {}): Rendered {
  const el = slots.get(id)?.(props)
  assert.ok(el, `slot ${id} registered`)
  containers.push(el)
  return el
}

beforeEach(() => {
  localStorage.clear()
  // The session cache is module state shared by every mounted slot — without
  // this the settings panel would keep reading the previous test's config.
  noteSession(null)
})

afterEach(() => {
  for (const c of containers.splice(0)) c.remove()
  localStorage.clear()
})

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('client bootstrap', () => {
  it('declares the module contract the dsh loader reads', () => {
    assert.equal(client.name, 'iterate-plugin')
    assert.deepEqual(client.inject, ['slots', 'theme'])
  })

  it('registers all ten render entries across eight slots', () => {
    const slots = boot()
    assert.deepEqual(
      [...slots.keys()].sort(),
      ['iterate-composer-hint', 'iterate-dashboard', 'iterate-observatory', 'iterate-plugin/fence/iterate-report', 'iterate-progress', 'iterate-run-indicator', 'iterate-settings', 'iterate-tool-annotation', 'iterate-turn-tail', 'iterate-user-actions'],
    )
  })

  it('labels the settings slot and scopes the turn-tail chain with a selector', () => {
    boot()
    const settings = registrations.find((r) => r.meta.id === 'iterate-settings')
    const tail = registrations.find((r) => r.meta.id === 'iterate-turn-tail')
    assert.equal(settings?.meta.label?.(), 'iterate')
    assert.equal(typeof tail?.meta.select, 'function')
    assert.deepEqual(tail?.meta.select?.({ turn: {} }), null, 'no iterate data → chain not selected')
    assert.deepEqual(
      tail?.meta.select?.({ turn: { report: reportFixture() } }),
      { matched: true },
      'a report in the turn selects the chain',
    )
  })

  it('degrades without throwing when a service is missing', () => {
    assert.doesNotThrow(() => client.apply(fakeClientContext({ slots: undefined })))
    assert.doesNotThrow(() => client.apply(fakeClientContext({ slots: { inject: undefined, register: undefined } })))
    assert.doesNotThrow(() => client.apply(fakeClientContext({ theme: undefined })))
  })

  it('renders every registered slot against an empty session without throwing', () => {
    const slots = boot()
    for (const id of slots.keys()) {
      assert.doesNotThrow(() => mountSlot(slots, id, { session: {}, turn: {} }), `${id} renders an empty session`)
    }
  })
})

describe('UserMessageActions (conversation.chat.user-actions)', () => {
  it('renders one action button per iterate action for a durable message', () => {
    const root = mountSlot(boot(), 'iterate-user-actions', { messageId: 'msg_1' })
    assert.notEqual(root.querySelector('[data-iterate="user-actions"]'), null, 'action row rendered')
    const buttons = [...root.querySelectorAll('button')]
    assert.equal(buttons.length, 3)
  })

  it('renders nothing for a synthetic projection without a durable message id', () => {
    const root = mountSlot(boot(), 'iterate-user-actions', {})
    assert.equal([...root.querySelectorAll('button')].length, 0)
  })

  it('copies the matching instruction on click (success path)', async () => {
    const written: string[] = []
    const nav = navigator as unknown as { clipboard?: unknown }
    const prev = nav.clipboard
    nav.clipboard = { writeText: (text: string) => { written.push(text); return Promise.resolve() } }
    try {
      const root = mountSlot(boot(), 'iterate-user-actions', { messageId: 'msg_1' })
      // Wrap the click AND the copy promise's .then (setState) in one act so
      // the state update flushes inside the test environment.
      await React.act(async () => {
        ;[...root.querySelectorAll('button')][0]!.click()
        await new Promise((r) => setTimeout(r, 0))
      })
      assert.equal(written.length, 1)
      assert.match(written[0]!, /iterate_preflight/)
      const btn = [...root.querySelectorAll('button')][0]!
      assert.notEqual(btn.getAttribute('data-copied'), null, 'copied state shown')
    } finally {
      nav.clipboard = prev
    }
  })

  it('reveals the failure when the clipboard refuses (never crashes)', async () => {
    // jsdom has no clipboard → copyText resolves false → the copy-error state.
    const root = mountSlot(boot(), 'iterate-user-actions', { messageId: 'msg_1' })
    await React.act(async () => {
      ;[...root.querySelectorAll('button')][0]!.click()
      await new Promise((r) => setTimeout(r, 0))
    })
    const btn = [...root.querySelectorAll('button')][0]!
    assert.notEqual(btn.getAttribute('data-copy-error'), null, 'failure revealed')
  })

  it('labels the actions with the current locale tooltips', () => {
    const root = mountSlot(boot(), 'iterate-user-actions', { messageId: 'msg_1' })
    const buttons = [...root.querySelectorAll('button')]
    // The harness locale is zh-CN → Chinese tooltips on every action.
    for (const b of buttons) assert.match(b.getAttribute('title') ?? '', /[\u4e00-\u9fff]/)
  })
})

describe('ConvergenceDashboard', () => {
  it('renders the onboarding empty state with both start commands', () => {
    const html = mountSlot(boot(), 'iterate-dashboard', { session: {} }).textContent ?? ''
    assert.match(html, /完整迭代/)
    assert.match(html, /仅评审/)
    assert.match(html, /运行一次评审后/)
  })

  it('hides the start buttons and shows the running state while a run is live', () => {
    const html = mountSlot(boot(), 'iterate-dashboard', { session: { transcript: transcriptFixture() } }).textContent ?? ''
    assert.doesNotMatch(html, /完整迭代/, 'no start button mid-run')
    assert.match(html, /运行中/)
    assert.match(html, /第 2 轮进行中/)
    assert.match(html, /阶段「review」/)
  })

  it('shows the task_mode chip only while a transcript is around', () => {
    const strip = mountSlot(boot(), 'iterate-dashboard', {
      session: { report: reportFixture(), transcript: transcriptFixture({ taskMode: 'code' }) },
    }).textContent ?? ''
    assert.match(strip, /● code/)

    const noTranscript = mountSlot(boot(), 'iterate-dashboard', {
      session: { report: reportFixture() },
    }).textContent ?? ''
    assert.doesNotMatch(noTranscript, /● code/, 'no transcript → the chip stays hidden')
  })

  it('renders the convergence strip for a finished report', () => {
    const html = mountSlot(boot(), 'iterate-dashboard', { session: { report: reportFixture() } }).textContent ?? ''
    assert.match(html, /Round 1 \/ 3/)
    assert.match(html, /HIGH 1/)
    assert.match(html, /correctness/)
    assert.doesNotMatch(html, /完整迭代/, 'start buttons are hidden once a report exists')
  })

  it('marks a converged report', () => {
    const html = mountSlot(boot(), 'iterate-dashboard', {
      session: { report: reportFixture({ convergence: { totalRounds: 2, findingsByRound: [2, 0], converged: true } }) },
    }).textContent ?? ''
    assert.match(html, /已收敛/)
  })

  it('surfaces attached images as a chip', () => {
    const html = mountSlot(boot(), 'iterate-dashboard', {
      session: { report: reportFixture(), messages: [{ role: 'user', content: [{ type: 'image', attachment: {} }] }] },
    }).textContent ?? ''
    assert.match(html, /附件图片/)
  })
})

describe('TurnTailEntry', () => {
  it('renders nothing for a turn that carries no iterate data', () => {
    assert.equal(mountSlot(boot(), 'iterate-turn-tail', { turn: {}, session: {} }).textContent, '')
  })

  it('renders the triage panel with per-finding verdict actions', () => {
    const html = mountSlot(boot(), 'iterate-turn-tail', { turn: { report: reportFixture() } }).textContent ?? ''
    assert.match(html, /Off-by-one when the list is empty/)
    assert.match(html, /src\/app\.ts/)
    assert.match(html, /HIGH/, 'severity is rendered in its display form')
  })

  it('wraps triage rows in an accessible listbox and labels batch verdict buttons', () => {
    const panel = mountSlot(boot(), 'iterate-turn-tail', { turn: { report: reportFixture() } })
    const listbox = panel.querySelector('[role="listbox"]')
    assert.ok(listbox, 'finding rows live inside role=listbox')
    assert.equal(listbox!.getAttribute('aria-label'), '分诊 findings 列表')
    assert.equal(listbox!.querySelectorAll('[role="option"]').length, 2)
    const labels = [...panel.querySelectorAll('button')]
      .map((b) => b.getAttribute('aria-label'))
      .filter((v): v is string => !!v)
    assert.ok(labels.includes('批量设为 y：修复'))
    assert.ok(labels.includes('批量设为 n：跳过'))
    assert.ok(labels.includes('批量设为 a：已知有意'))
  })

  it('assigns only keep verdicts and exposes the fixable count (v3.28)', async () => {
    const written: string[] = []
    const nav = navigator as unknown as { clipboard?: unknown }
    const prev = nav.clipboard
    nav.clipboard = { writeText: (text: string) => { written.push(text); return Promise.resolve() } }
    try {
      const panel = mountSlot(boot(), 'iterate-turn-tail', { turn: { report: reportFixture() } })
      const rows = [...panel.querySelectorAll('.iterate-finding')]
      assert.equal(rows.length, 2)
      const skipBtn = [...rows[0]!.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('n 跳过'))
      assert.ok(skipBtn, 'skip button exists on the first finding')
      click(skipBtn)
      assert.equal(skipBtn!.getAttribute('aria-pressed'), 'true')

      const assign = buttonByText(panel, '指派修复')
      assert.ok(assign, 'assign button exists')
      assert.equal(assign!.getAttribute('disabled'), null)
      assert.match(assign!.getAttribute('title') ?? '', /指派当前可见 1 个判定为 y（修复）的 findings/)
      await React.act(async () => {
        assign!.click()
        await new Promise((r) => setTimeout(r, 0))
      })
      assert.equal(written.length, 1)
      assert.match(written[0]!, /src\/util\.ts/, 'the keep finding is assigned')
      assert.doesNotMatch(written[0]!, /src\/app\.ts/, 'the skipped finding is NOT assigned')
    } finally {
      nav.clipboard = prev
    }
  })

  it('disables assign when every scoped finding is skipped or known-intentional', () => {
    const panel = mountSlot(boot(), 'iterate-turn-tail', { turn: { report: reportFixture() } })
    for (const row of [...panel.querySelectorAll('.iterate-finding')]) {
      const skipBtn = [...row.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('n 跳过'))
      click(skipBtn)
    }
    const assign = buttonByText(panel, '指派修复')
    assert.ok(assign)
    assert.notEqual(assign!.getAttribute('disabled'), null, 'assign is disabled without keep verdicts')
    assert.match(assign!.getAttribute('title') ?? '', /没有判定为 y（修复）的 finding/)
  })

  it('exports the full triage report including skip verdicts (v3.28)', async () => {
    const written: string[] = []
    const nav = navigator as unknown as { clipboard?: unknown }
    const prev = nav.clipboard
    nav.clipboard = { writeText: (text: string) => { written.push(text); return Promise.resolve() } }
    try {
      const panel = mountSlot(boot(), 'iterate-turn-tail', { turn: { report: reportFixture() } })
      const firstRow = panel.querySelectorAll('.iterate-finding')[0]!
      const skipBtn = [...firstRow.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('n 跳过'))
      click(skipBtn)
      const exportBtn = buttonByText(panel, '导出分诊结果')
      assert.ok(exportBtn, 'export button exists')
      assert.equal(exportBtn!.getAttribute('disabled'), null)
      await React.act(async () => {
        exportBtn!.click()
        await new Promise((r) => setTimeout(r, 0))
      })
      assert.equal(written.length, 1)
      assert.match(written[0]!, /^# 分诊报告/)
      assert.match(written[0]!, /共 2 项：修复 \(keep\) 1 · 跳过 \(skip\) 1 · 已知有意 \(ignore\) 0/)
      assert.match(written[0]!, /跳过 \(skip\) \| src\/app\.ts:12/)
      assert.match(written[0]!, /修复 \(keep\) \| src\/util\.ts:4/)
      assert.match(panel.textContent ?? '', /已复制分诊报告/)
    } finally {
      nav.clipboard = prev
    }
  })
})

describe('ObservatoryPanel', () => {
  it('offers the disk-snapshot pull when nothing has been observed yet', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', { session: {} })
    assert.match(panel.textContent ?? '', /观测台/)
    assert.match(panel.textContent ?? '', /暂无运行时观测数据/)
    assert.ok(buttonByText(panel, '拉取磁盘快照'), 'the pull instruction button is offered')
  })

  it('expands from its collapsed header into the full tab strip', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { transcript: transcriptFixture() } })
    const head = panel.querySelector('.iterate-obs-head')
    assert.ok(head, 'a live manifest renders the expandable header')
    assert.doesNotMatch(panel.textContent ?? '', /F10/, 'tabs are hidden while collapsed')

    click(head)
    const open = panel.textContent ?? ''
    for (const tab of ['实时活动流', '审查线程', '收敛趋势', '发现定位', '修复与回滚', '断点恢复', '运行控制台', '决策时间线', '质量门禁', '经验银行', '防御事件', '开跑预检']) {
      assert.ok(open.includes(tab), `tab "${tab}" is rendered`)
    }
  })

  it('renders the preflight checklist pulled from the session stream', () => {
    const session = {
      toolCalls: [
        {
          tool: 'iterate_preflight',
          result: {
            ok: true,
            ready: false,
            blocking: 1,
            warnings: 2,
            checks: [
              { id: 'validation', status: 'fail', detail: { commandCount: 0 } },
              { id: 'git', status: 'warn', detail: { isRepo: false } },
              { id: 'dirty-tree', status: 'warn', detail: { changedFiles: 3 } },
            ],
          },
        },
      ],
      transcript: transcriptFixture(),
    }
    const panel = mountSlot(boot(), 'iterate-observatory', { session })
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '开跑预检'))
    const html = panel.textContent ?? ''
    assert.match(html, /未就绪/) // blocking summary badge
    assert.match(html, /未配置 validation\.commands/) // blocking detail
    assert.match(html, /不是 Git 仓库/) // warn detail
    assert.match(html, /3 个未提交/)
    assert.ok(buttonByText(panel, '配置验证命令'), 'the blocking fix action is offered')
  })

  it('offers the preflight run instruction when no report is pulled yet', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { transcript: transcriptFixture() } })
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '开跑预检'))
    const html = panel.textContent ?? ''
    assert.match(html, /待预检/)
    assert.ok(buttonByText(panel, '运行预检'), 'the run-preflight instruction is offered')
  })

  it('renders a preflight failure instead of a misleading ready summary', () => {
    const session = {
      toolCalls: [
        {
          tool: 'iterate_preflight',
          result: { ok: false, ready: false, blocking: 0, warnings: 0, checks: [], error: 'Refusing filesystem root as project root.' },
        },
      ],
      transcript: transcriptFixture(),
    }
    const panel = mountSlot(boot(), 'iterate-observatory', { session })
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '开跑预检'))
    const html = panel.textContent ?? ''
    assert.match(html, /预检失败：/)
    assert.match(html, /Refusing filesystem root/)
    // The failure branch must not render the summary/blocking rows of a real report.
    assert.doesNotMatch(html, /阻断 0/)
  })

  it('renders a quality-gate snapshot pulled from the session stream', () => {
    const session = {
      toolCalls: [
        {
          tool: 'iterate_quality_gate',
          result: {
            operation: 'compute',
            overallStatus: 'pass',
            overallScore: 92,
            dimensions: [{ dimension: 'correctness', convergenceRate: 1, totalFindings: 3, fixedFindings: 3 }],
          },
        },
      ],
      transcript: transcriptFixture(),
    }
    const panel = mountSlot(boot(), 'iterate-observatory', { session })
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '质量门禁'))
    assert.match(panel.textContent ?? '', /correctness/)
  })

  it('renders the F4 inline diff for a fix that carries one (v3.20)', () => {
    const session = {
      transcript: transcriptFixture({
        fixes: [{ id: 'f1', file: 'src/a.ts', round: 1, summary: 'add guard', linesAdded: 1, linesRemoved: 0, success: true, diff: '@@ -1,2 +1,3 @@\n-old\n+new\n context\n' }],
      }),
    }
    const panel = mountSlot(boot(), 'iterate-observatory', { session })
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '修复与回滚'))
    const show = buttonByText(panel, '查看差异')
    assert.ok(show, 'the show-diff toggle is offered for a fix with a persisted diff')
    assert.ok(buttonByText(panel, '复制 diff'), 'copy-diff is offered')
    click(show)
    const html = panel.textContent ?? ''
    assert.match(html, /-old/)
    assert.match(html, /\+new/)
    assert.ok(panel.querySelector('.iterate-diff-line[data-kind="add"]'), 'added line is classified add')
    assert.ok(panel.querySelector('.iterate-diff-line[data-kind="del"]'), 'removed line is classified del')
    assert.ok(buttonByText(panel, '收起差异'), 'toggle flips to collapse after expanding')
  })

  it('offers the pull-diff action for a legacy fix with no persisted diff (v3.20)', () => {
    const session = {
      transcript: transcriptFixture({
        fixes: [{ id: 'f1', file: 'src/a.ts', round: 1, summary: 'add guard', linesAdded: 1, linesRemoved: 0, success: true }],
      }),
    }
    const panel = mountSlot(boot(), 'iterate-observatory', { session })
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '修复与回滚'))
    assert.ok(buttonByText(panel, '拉取差异'), 'a legacy fix offers the iterate_diff instruction instead of a toggle')
    assert.equal(buttonByText(panel, '查看差异'), undefined)
  })

  it('renders the F6 validation output for a command echoed in the session (v3.20)', () => {
    const session = {
      toolCalls: [
        { tool: 'iterate_validate', result: { allowed: true, command: 'npm test', exitCode: 1, stdout: 'FAIL src/a.test.ts', stderr: 'AssertionError: expected 1', timedOut: false, canceled: false, durationMs: 42 } },
      ],
      transcript: transcriptFixture({
        validations: [{ round: 1, command: 'npm test', exitCode: 1, allowed: false, rejectReason: 'not configured' }],
      }),
    }
    const panel = mountSlot(boot(), 'iterate-observatory', { session })
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '运行控制台'))
    assert.match(panel.textContent ?? '', /1 条可查看输出/, 'the output-available chip counts the row')
    const show = buttonByText(panel, '查看输出')
    assert.ok(show, 'the output toggle is offered for a command with output')
    click(show)
    const html = panel.textContent ?? ''
    assert.match(html, /FAIL src\/a\.test\.ts/)
    assert.match(html, /AssertionError: expected 1/)
    assert.ok(buttonByText(panel, '收起输出'), 'toggle flips to collapse after expanding')
    assert.ok(buttonByText(panel, '复制输出'), 'copy-output is offered')
  })
})

describe('ObservatoryPanel open-event bridge (v3.14)', () => {
  const dispatchOpen = (detail: Record<string, unknown>) => {
    const win = (globalThis as Record<string, unknown>).window as unknown as {
      CustomEvent: new (type: string, init: { detail: unknown }) => unknown
      dispatchEvent(ev: unknown): boolean
    }
    React.act(() => {
      win.dispatchEvent(new win.CustomEvent('iterate-plugin:open-observatory', { detail }))
    })
  }

  it('expands and switches tab when the event targets this session', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { sessionId: 's1', transcript: transcriptFixture() } })
    assert.doesNotMatch(panel.textContent ?? '', /F10/, 'collapsed before the event')
    dispatchOpen({ sessionId: 's1', tab: 'f8' })
    assert.ok(panel.querySelector('[role="tablist"]'), 'tab strip appears after the open event')
    assert.match(panel.textContent ?? '', /质量门禁/, 'requested tab is active')
  })

  it('ignores the event when it targets a different session', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { sessionId: 's1', transcript: transcriptFixture() } })
    dispatchOpen({ sessionId: 's2', tab: 'f8' })
    assert.doesNotMatch(panel.textContent ?? '', /F10/, 'a different session id does not open this panel')
  })

  it('opens the panel for an event with no session id (single-panel fallback)', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { transcript: transcriptFixture() } })
    dispatchOpen({ tab: 'f9' })
    assert.ok(panel.querySelector('[role="tablist"]'), 'no session id opens the mounted panel')
    assert.match(panel.textContent ?? '', /经验银行/)
  })
})

describe('F9 experience match (v3.25)', () => {
  const finding = { dimension: 'correctness', severity: 'high', file: 'src/a.ts', line: 12, summary: 'alpha null guard deref' }

  const openF9 = (session: Record<string, unknown>, tabLabel = '经验银行'): Rendered => {
    const panel = mountSlot(boot(), 'iterate-observatory', { session })
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, tabLabel))
    return panel
  }

  const matchResult = {
    ok: true,
    kind: 'experience',
    operation: 'match',
    count: 1,
    considered: 4,
    findings: 1,
    totalHits: 4,
    matches: [{
      findingIndex: 0,
      score: 84,
      reasons: ['dimension: correctness', 'file: src/a.ts'],
      matchedFields: ['dimension', 'file'],
      entry: {
        id: 'exp-1',
        dimension: 'correctness',
        pattern: 'missing null guard',
        description: 'guard values before dereferencing',
        verifiedFix: 'add an early null guard',
        hitCount: 3,
        files: ['src/a.ts'],
        tags: ['null-safety'],
      },
    }],
  }

  it('disables the match button with an explanatory title when the transcript has no findings', () => {
    const panel = openF9({ sessionId: 's1', transcript: transcriptFixture() })
    const matchBtn = buttonByText(panel, '匹配当前发现')
    assert.ok(matchBtn, 'the match button is offered')
    assert.notEqual(matchBtn!.getAttribute('disabled'), null, 'disabled without findings')
    assert.equal(matchBtn!.getAttribute('title'), '当前 transcript 没有可匹配的发现')
  })

  it('copies a match instruction carrying the transcript findings when enabled', async () => {
    const written: string[] = []
    const nav = navigator as unknown as { clipboard?: unknown }
    const prev = nav.clipboard
    nav.clipboard = { writeText: (text: string) => { written.push(text); return Promise.resolve() } }
    try {
      const panel = openF9({
        sessionId: 's1',
        transcript: transcriptFixture({ findings: [finding] }),
      })
      const matchBtn = buttonByText(panel, '匹配当前发现')
      assert.ok(matchBtn)
      assert.equal(matchBtn!.getAttribute('disabled'), null, 'enabled with findings')
      assert.match(matchBtn!.getAttribute('title') ?? '', /复制匹配指令/)
      await React.act(async () => {
        matchBtn!.click()
        await new Promise((r) => setTimeout(r, 0))
      })
      assert.equal(written.length, 1)
      assert.match(written[0]!, /iterate_experience/)
      assert.match(written[0]!, /"operation": "match"/)
      assert.match(written[0]!, /"findings": \[/)
      assert.match(written[0]!, /alpha null guard deref/)
      assert.notEqual(buttonByText(panel, '已复制')?.getAttribute('data-copied'), null, 'copied flash shown')
    } finally {
      nav.clipboard = prev
    }
  })

  it('renders scored matches with finding index, reasons, entry and adopt action', () => {
    const panel = openF9({
      sessionId: 's1',
      transcript: transcriptFixture({ findings: [finding] }),
      toolCalls: [{ tool: 'iterate_experience', result: matchResult }],
    })
    const html = panel.textContent ?? ''
    assert.match(html, /匹配结果/)
    assert.match(html, /1 条（比较 4 条经验、1 个发现）/)
    assert.match(html, /评分 84/)
    assert.match(html, /发现 #0/)
    assert.match(html, /missing null guard/)
    assert.match(html, /理由：dimension: correctness · file: src\/a\.ts/)
    assert.match(html, /命中 3 次/)
    assert.ok(buttonByText(panel, '采纳'), 'adopt action is offered for a match with a verified fix')
  })

  it('renders an explicit empty state when the match returns zero results', () => {
    const panel = openF9({
      sessionId: 's1',
      transcript: transcriptFixture({ findings: [finding] }),
      toolCalls: [{
        tool: 'iterate_experience',
        result: { ok: true, operation: 'match', count: 0, considered: 4, findings: 1, totalHits: 4, matches: [] },
      }],
    })
    const html = panel.textContent ?? ''
    assert.match(html, /匹配结果/)
    assert.match(html, /0 条（比较 4 条经验、1 个发现）/)
    assert.match(html, /未匹配到相似的历史经验（已比较 4 条经验、1 个发现）。/)
  })

  it('localizes the match button and result rendering in English', () => {
    localStorage.setItem('iterate-ui-lang', 'en')
    const panel = openF9({
      sessionId: 's1',
      transcript: transcriptFixture({ findings: [finding] }),
      toolCalls: [{ tool: 'iterate_experience', result: matchResult }],
    }, 'Experience bank')
    const html = panel.textContent ?? ''
    assert.match(html, /Match current findings/)
    assert.match(html, /Match results/)
    assert.match(html, /1 matches \(compared 4 entries against 1 findings\)/)
    assert.match(html, /Score 84/)
    assert.match(html, /Finding #0/)
    assert.match(html, /Reasons: dimension: correctness · file: src\/a\.ts/)
  })
})

describe('SettingsPanel', () => {
  it('renders every settings card', () => {
    const html = mountSlot(boot(), 'iterate-settings', {}).textContent ?? ''
    assert.match(html, /配置管理/)
    assert.match(html, /状态概览/)
    assert.match(html, /分诊持久化/)
    assert.match(html, /迭代主题/)
  })

  it('arms the destructive clear button before it clears anything', () => {
    const panel = mountSlot(boot(), 'iterate-settings', {})
    const clear = buttonByText(panel, '清除分诊')
    assert.ok(clear, 'clear button is rendered')
    click(clear)
    assert.match(panel.textContent ?? '', /确认清除？/)
  })
})

describe('config read-back (settings)', () => {
  const configSession = (config: Record<string, unknown>): Record<string, unknown> => ({
    toolCalls: [{ tool: 'iterate_config', result: { found: true, config } }],
  })

  it('starts un-read and still hands over the instruction when the clipboard refuses', async () => {
    const slots = boot()
    const settings = mountSlot(slots, 'iterate-settings', {})
    assert.match(settings.textContent ?? '', /尚未回读当前配置/)
    // No VALUE line yet — only the "you will see it here" promise (which
    // literally mentions 当前值, hence matching the value-shaped prefix).
    assert.doesNotMatch(settings.textContent ?? '', /当前值 验证命令：/)

    // jsdom has no clipboard, so this exercises the FAILURE path: the button
    // must not be a dead end — the instruction is revealed for manual copy.
    const btn = buttonByText(settings, '回读当前配置')
    assert.ok(btn, 'read-back button is rendered')
    await React.act(async () => btn!.click())

    const body = settings.textContent ?? ''
    assert.match(body, /回读指令（粘贴给模型）/)
    assert.match(body, /iterate_config/)
    assert.match(body, /"operation": "read"/)
    assert.match(body, /剪贴板写入被拒绝/, 'the refused clipboard is reported, not swallowed')
  })

  it('shows the current value once a session-scoped slot published a read-back', () => {
    const slots = boot()
    // The real wiring: the DASHBOARD (session scope) publishes what the host
    // handed it; the ROOT-scoped settings panel only ever reads the cache.
    mountSlot(slots, 'iterate-dashboard', {
      session: configSession({
        goal: 'ship it',
        dimensions: ['correctness'],
        max_rounds: 3,
        validation: { commands: ['npm test', 'npm run lint'] },
      }),
    })
    const settings = mountSlot(slots, 'iterate-settings', {})
    const text = settings.textContent ?? ''
    assert.match(text, /当前值 验证命令：\["npm test","npm run lint"\]/)
    assert.doesNotMatch(text, /尚未回读当前配置/)
  })

  it('distinguishes "never read" from "read, but this field is absent"', () => {
    const slots = boot()
    mountSlot(slots, 'iterate-dashboard', {
      session: configSession({ goal: 'ship it', dimensions: ['correctness'], max_rounds: 3, language: 'zh' }),
    })
    const settings = mountSlot(slots, 'iterate-settings', {})
    // validation.commands is the default selection and the read-back has no
    // `validation` section — say so instead of showing a fabricated value.
    assert.match(settings.textContent ?? '', /回读结果中没有 验证命令/)
    assert.doesNotMatch(settings.textContent ?? '', /尚未回读当前配置/)
  })

  it('translates the read-back block to English', () => {
    localStorage.setItem('iterate-ui-lang', 'en')
    const slots = boot()
    const empty = mountSlot(slots, 'iterate-settings', {})
    assert.match(empty.textContent ?? '', /No config read back yet/)
    assert.ok(buttonByText(empty, 'Read back current config'), 'the button is localized')

    mountSlot(slots, 'iterate-dashboard', {
      session: configSession({ goal: 'ship it', dimensions: [], max_rounds: 5, validation: { commands: ['npm test'] } }),
    })
    const settings = mountSlot(slots, 'iterate-settings', {})
    assert.match(settings.textContent ?? '', /Current value for Validation commands: \["npm test"\]/)
    assert.doesNotMatch(settings.textContent ?? '', /回读/)
  })
})

describe('language switch', () => {
  it('flips every panel to English and persists the choice', () => {
    const slots = boot()
    const settings = mountSlot(slots, 'iterate-settings', {})

    assert.match(settings.textContent ?? '', /配置管理/, 'the zh-CN locale starts in Chinese')

    const toggle = [...settings.querySelectorAll('button[role="switch"]')].find(
      (b) => b.getAttribute('aria-label') === '切换界面语言',
    )
    assert.ok(toggle, 'the language switch is rendered')
    click(toggle)

    assert.match(settings.textContent ?? '', /Configuration/)
    assert.doesNotMatch(settings.textContent ?? '', /配置管理/)
    assert.equal(localStorage.getItem('iterate-ui-lang'), 'en', 'the choice is persisted')

    // A fresh boot (as after a reload) picks the persisted language back up
    // even though the browser locale still says zh-CN.
    const dashboard = mountSlot(boot(), 'iterate-dashboard', { session: {} })
    assert.match(dashboard.textContent ?? '', /Full iteration/)
    assert.doesNotMatch(dashboard.textContent ?? '', /完整迭代/)
  })

  it('translates the dashboard, triage panel and observatory tabs', () => {
    // The persisted preference beats the locale — the English-README reader on
    // a zh machine, or the reverse, gets the language they chose.
    localStorage.setItem('iterate-ui-lang', 'en')
    const slots = boot()

    const running = mountSlot(slots, 'iterate-dashboard', { session: { transcript: transcriptFixture() } })
      .textContent ?? ''
    assert.match(running, /Running/)
    assert.match(running, /Round 2 in progress/)

    const triagePanel = mountSlot(slots, 'iterate-turn-tail', { turn: { report: reportFixture() } })
    const triage = triagePanel.textContent ?? ''
    assert.match(triage, /Findings triage \(2\/2\)/)
    assert.match(triage, /Export triage/)
    assert.match(triage, /Assign fixes/)
    assert.equal(triagePanel.querySelector('[role="listbox"]')?.getAttribute('aria-label'), 'Findings triage list')
    assert.doesNotMatch(triage, /分诊/)

    // A live manifest renders the collapsed header (running badge + hotkey hint).
    const obs = mountSlot(slots, 'iterate-observatory', { session: { transcript: transcriptFixture() } })
    assert.match(obs.textContent ?? '', /Running/)
    assert.match(obs.textContent ?? '', /keys 1-9\/0 switch Fn/)
    click(obs.querySelector('.iterate-obs-head'))
    for (const tab of ['Review threads', 'Convergence trend', 'Quality gate', 'Defense events', 'Session trend']) {
      assert.ok((obs.textContent ?? '').includes(tab), `tab "${tab}" is rendered in English`)
    }
    assert.doesNotMatch(obs.textContent ?? '', /审查线程/)

    // Settings: CONFIG_EDIT_FIELDS labels/hints reach the UI through the config
    // picker, so they must follow the language too (parse.js ships both halves).
    const settings = mountSlot(slots, 'iterate-settings', {})
    const settingsText = settings.textContent ?? ''
    assert.match(settingsText, /Validation commands \(validation\.commands\)/)
    assert.match(settingsText, /An empty array = no verification/)
    assert.doesNotMatch(settingsText, /验证命令/)

    // The expanded guides stay Chinese on purpose — they are the contract text
    // pasted back to the model — so the panel says so rather than looking like
    // a missed translation.
    click(buttonByText(settings, 'Expand'))
    assert.match(settings.textContent ?? '', /Chinese \(contract text to paste to the model\)/)
  })
})

// ─── F11 preflight suggestion rendering + one-click apply ───────────────────

describe('preflight validation suggestions (F11)', () => {
  it('renders the detected-command suggestion detail and an "apply suggestion" button', () => {
    const session = {
      toolCalls: [
        {
          tool: 'iterate_preflight',
          result: {
            ok: true,
            ready: false,
            blocking: 1,
            warnings: 0,
            checks: [
              {
                id: 'validation',
                status: 'fail',
                detail: {
                  commandCount: 0,
                  suggestedCommands: ['npm test', 'npm run lint'],
                  ecosystem: 'node',
                  detectedFrom: ['package.json', 'package.json'],
                },
              },
            ],
          },
        },
      ],
      transcript: transcriptFixture(),
    }
    const panel = mountSlot(boot(), 'iterate-observatory', { session })
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '开跑预检'))
    const html = panel.textContent ?? ''
    // The blocking detail names the detected ecosystem + commands.
    assert.match(html, /检测到 node 项目，建议：npm test · npm run lint/)
    // The one-click action is the new "apply suggestion", not the generic configure.
    assert.ok(buttonByText(panel, '应用建议'), 'the apply-suggestion button is offered')
    assert.ok(!buttonByText(panel, '配置验证命令'), 'the generic configure is not shown when a suggestion exists')

    // The button carries the ready-to-run iterate_config write instruction in
    // its title, so a single click can paste a validated payload.
    const title = buttonByText(panel, '应用建议')?.getAttribute('title') ?? ''
    assert.match(title, /iterate_config/)
    assert.match(title, /"operation": "write"/)
    assert.match(title, /"npm test"/)
    assert.match(title, /"npm run lint"/)
  })

  it('still offers the generic configure action when no suggestion was detected', () => {
    const session = {
      toolCalls: [
        {
          tool: 'iterate_preflight',
          result: {
            ok: true,
            ready: false,
            blocking: 1,
            warnings: 0,
            checks: [{ id: 'validation', status: 'fail', detail: { commandCount: 0 } }],
          },
        },
      ],
      transcript: transcriptFixture(),
    }
    const panel = mountSlot(boot(), 'iterate-observatory', { session })
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '开跑预检'))
    assert.ok(buttonByText(panel, '配置验证命令'), 'generic configure is offered when nothing was detected')
    assert.ok(!buttonByText(panel, '应用建议'), 'no apply-suggestion when the manifest has nothing to detect')
  })
})

describe('ObservatoryPanel cross-session comparison (v3.16)', () => {
  // A completed run with real aggregates — the same shape the F2 tab renders.
  const runFixture = () =>
    transcriptFixture({
      mode: 'normal',
      round: 3,
      convergence: [3, 1, 0],
      findings: [
        { file: 'a.ts', line: 1, dimension: 'correctness', severity: 'critical', summary: 'x' },
        { file: 'b.ts', line: 2, dimension: 'security', severity: 'high', summary: 'y' },
        { file: 'c.ts', line: 3, dimension: 'style', severity: 'low', summary: 'z' },
      ],
      fixes: [{ id: 'f1', file: 'a.ts', success: true }, { id: 'f2', file: 'b.ts', success: false }],
      validations: [{ round: 1, command: 'npm test', allowed: true }, { round: 2, command: 'npm test', allowed: false }],
      stoppedReason: 'converged',
    })

  const openTrendTab = (panel: Rendered): void => {
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '收敛趋势'))
  }

  it('offers the cross-session comparison block and saves a baseline', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { transcript: runFixture() } })
    openTrendTab(panel)
    assert.match(panel.textContent ?? '', /跨会话对比/)
    assert.match(panel.textContent ?? '', /先保存当前运行为基准/)
    const save = buttonByText(panel, '存为对比基准')
    assert.ok(save, 'the save-as-baseline action is offered when a run is present')
    click(save)
    assert.match(panel.textContent ?? '', /已存为基准/, 'save flashes confirmation')
    const stored = localStorage.getItem('iterate.run-baseline')
    assert.ok(stored, 'the baseline is persisted to localStorage')
    const parsed = JSON.parse(stored as string) as { findings: number; rounds: number }
    assert.equal(parsed.findings, 3, 'persisted findings count matches the manifest')
    assert.equal(parsed.rounds, 3, 'persisted rounds count matches the convergence series')
  })

  it('compares a later run against the saved baseline side by side', () => {
    // Seed a baseline: 5 findings, 2 fixes, 1 failed fix.
    localStorage.setItem('iterate.run-baseline', JSON.stringify({
      version: 1,
      savedAt: '2026-11-01T00:00:00.000Z',
      project: '/srv/proj',
      mode: 'normal',
      rounds: 4,
      findings: 5,
      criticalHigh: 3,
      fixed: 1,
      failedFixes: 1,
      validationPassRate: 50,
      validationTotal: 2,
      qualityGateStatus: 'fail',
      qualityGateScore: 61,
      stoppedReason: 'max_rounds_reached',
      convergence: [3, 2, 1, 1],
    }))
    // Current run: 3 findings, 2 fixes (1 failed), 50% validation.
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { transcript: runFixture() } })
    openTrendTab(panel)
    assert.match(panel.textContent ?? '', /基准已保存：2026-11-01/)
    click(buttonByText(panel, '与基准对比'))
    const html = panel.textContent ?? ''
    assert.match(html, /跨会话对比/)
    assert.match(html, /轮次/)
    assert.match(html, /修复成功/)
    assert.match(html, /门禁得分/)
    assert.match(html, /基准/) // the "Baseline" column header
    assert.match(html, /当前/) // the "Current" column header
    assert.match(html, /变化/) // the "Delta" column header
  })

  it('clears a saved baseline and drops the compare affordance', () => {
    localStorage.setItem('iterate.run-baseline', JSON.stringify({
      version: 1,
      savedAt: '2026-11-01T00:00:00.000Z',
      rounds: 4, findings: 5, criticalHigh: 3, fixed: 1, failedFixes: 1,
      validationPassRate: 50, validationTotal: 2, qualityGateStatus: 'fail',
      qualityGateScore: 61, stoppedReason: null, convergence: [3, 2, 1, 1],
    }))
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { transcript: runFixture() } })
    openTrendTab(panel)
    click(buttonByText(panel, '清除基准'))
    assert.equal(localStorage.getItem('iterate.run-baseline'), null, 'the baseline is removed from storage')
    const html = panel.textContent ?? ''
    assert.match(html, /先保存当前运行为基准/, 'the empty-state hint returns')
    assert.ok(!buttonByText(panel, '与基准对比'), 'the compare action disappears with the baseline')
  })

  it('never reads a corrupt baseline as a phantom run', () => {
    localStorage.setItem('iterate.run-baseline', 'not valid json {')
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { transcript: runFixture() } })
    openTrendTab(panel)
    const html = panel.textContent ?? ''
    assert.match(html, /先保存当前运行为基准/, 'corrupt storage reads as "no baseline"')
    assert.ok(!buttonByText(panel, '与基准对比'), 'no compare action for a corrupt baseline')
  })

  it('toggles the comparison table off with the collapse action', () => {
    localStorage.setItem('iterate.run-baseline', JSON.stringify({
      version: 1,
      savedAt: '2026-11-01T00:00:00.000Z',
      rounds: 4, findings: 5, criticalHigh: 3, fixed: 1, failedFixes: 1,
      validationPassRate: 50, validationTotal: 2, qualityGateStatus: 'fail',
      qualityGateScore: 61, stoppedReason: null, convergence: [3, 2, 1, 1],
    }))
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { transcript: runFixture() } })
    openTrendTab(panel)
    click(buttonByText(panel, '与基准对比'))
    assert.ok(buttonByText(panel, '收起对比'), 'the collapse action appears once compared')
    click(buttonByText(panel, '收起对比'))
    assert.ok(buttonByText(panel, '与基准对比'), 'the table collapses back to the compare action')
  })
})

describe('ObservatoryPanel one-click gate recompute (v3.17)', () => {
  const gateFixture = () =>
    transcriptFixture({
      mode: 'normal',
      round: 2,
      maxRounds: 2,
      rounds: [
        {
          round: 1,
          threads: [
            { dimension: 'correctness', findings: [{ dimension: 'correctness', severity: 'high', file: 'a.ts', line: 1 }] },
            { dimension: 'security', findings: [{ dimension: 'security', severity: 'critical', file: 'b.ts', line: 2 }] },
          ],
        },
        {
          round: 2,
          threads: [
            { dimension: 'correctness', findings: [] },
            { dimension: 'security', findings: [] },
          ],
        },
      ],
      findings: [
        { dimension: 'correctness', severity: 'high', file: 'a.ts', line: 1 },
        { dimension: 'security', severity: 'critical', file: 'b.ts', line: 2 },
      ],
      fixes: [{ id: 'f1', file: 'a.ts', line: 1, success: true }],
      validations: [{ round: 1, command: 'npm test', exitCode: 0, allowed: true }],
    })

  const openGateTab = (panel: Rendered): void => {
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '质量门禁'))
  }

  it('offers the recompute action and derives a compute payload from the session', async () => {
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { transcript: gateFixture() } })
    openGateTab(panel)
    const recompute = buttonByText(panel, '重算门禁')
    assert.ok(recompute, 'the recompute action is offered when the session has review data')
    const recomputeEl = recompute as unknown as HTMLButtonElement
    assert.equal(recomputeEl.disabled, false, 'enabled when data exists')
    // jsdom has no clipboard → the copy FAILURE path reveals the raw instruction
    // (await act so the copy promise's state update lands inside the act scope).
    await React.act(async () => recomputeEl.click())
    const html = panel.textContent ?? ''
    assert.match(html, /iterate_quality_gate/)
    assert.match(html, /"operation": "compute"/)
    assert.match(html, /"findingsByRound"/)
    assert.match(html, /"security": \[\s*1,\s*0\s*\]/)
  })

  it('disables recompute when the session carries no gate data', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', {
      session: { transcript: transcriptFixture({ rounds: [], findings: [], validations: [], fixes: [] }) },
    })
    openGateTab(panel)
    const recompute = buttonByText(panel, '重算门禁')
    assert.ok(recompute)
    assert.equal((recompute as unknown as HTMLButtonElement).disabled, true, 'disabled with no review / validation data')
  })
})

describe('ObservatoryPanel copy-comparison-table (v3.17)', () => {
  const runFixture = () =>
    transcriptFixture({
      mode: 'normal',
      round: 3,
      convergence: [3, 1, 0],
      findings: [
        { file: 'a.ts', line: 1, dimension: 'correctness', severity: 'critical', summary: 'x' },
        { file: 'b.ts', line: 2, dimension: 'security', severity: 'high', summary: 'y' },
      ],
      fixes: [{ id: 'f1', file: 'a.ts', success: true }],
      validations: [{ round: 1, command: 'npm test', allowed: true }],
      stoppedReason: 'converged',
    })

  const openTrendTab = (panel: Rendered): void => {
    click(panel.querySelector('.iterate-obs-head'))
    click(buttonByText(panel, '收敛趋势'))
  }

  it('copies the comparison as a Markdown table once compared', async () => {
    localStorage.setItem('iterate.run-baseline', JSON.stringify({
      version: 1,
      savedAt: '2026-11-01T00:00:00.000Z',
      rounds: 4, findings: 5, criticalHigh: 3, fixed: 1, failedFixes: 1,
      validationPassRate: 50, validationTotal: 2, qualityGateStatus: 'fail',
      qualityGateScore: 61, stoppedReason: null, convergence: [3, 2, 1, 1],
    }))
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { transcript: runFixture() } })
    openTrendTab(panel)
    click(buttonByText(panel, '与基准对比'))
    const copy = buttonByText(panel, '复制对比表')
    assert.ok(copy, 'the copy-comparison action appears once compared')
    // Clipboard write fails in jsdom → the raw Markdown table is revealed
    // (await act so the copy promise's state update lands inside the act scope).
    await React.act(async () => (copy as unknown as HTMLElement).click())
    const html = panel.textContent ?? ''
    assert.match(html, /\| 指标 \| 基准 \| 当前 \| 变化 \|/)
    assert.match(html, /\| 轮次 \| 4 \| 3 \| -1 \|/)
  })
})

describe('settings navigation icon (v3.18, dsh 0.2.2-rc.1)', () => {
  it('registers a settings.section.icon contribution matching the settings section id', () => {
    boot()
    const icon = registrations.find((r) => r.meta.name === 'settings.section.icon')
    assert.ok(icon, 'settings.section.icon is registered')
    assert.equal(icon.meta.id, 'iterate-settings', 'matches the settings.section id')
  })

  it('renders an svg glyph with the requested size', () => {
    boot()
    const icon = registrations.find((r) => r.meta.name === 'settings.section.icon')
    assert.ok(icon)
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    React.act(() => {
      root.render(icon!.render({ size: 20, active: true }))
    })
    const svg = container.querySelector('svg')
    assert.ok(svg, 'the icon renders an svg element')
    assert.equal(svg!.getAttribute('width'), '20')
    assert.equal(svg!.getAttribute('aria-hidden'), 'true')
    root.unmount()
  })
})

describe('dsh-responsive-ui compliance CSS (v3.18)', () => {
  it('gates hover effects under @media (hover: hover)', () => {
    boot()
    const css = document.querySelector('style[data-iterate-lock="1"]')?.textContent ?? ''
    assert.match(css, /@media \(hover: hover\)/, 'hover effects are hover-capable gated')
    assert.match(css, /\.iterate-filter-chip:hover/, 'the chip hover rule is preserved')
    assert.match(css, /\.iterate-cmd:hover/, 'the command hover rule is preserved')
  })

  it('sets a 16px coarse-pointer input floor and wraps long payloads', () => {
    boot()
    const css = document.querySelector('style[data-iterate-lock="1"]')?.textContent ?? ''
    assert.match(css, /@media \(pointer: coarse\)/, 'coarse-pointer block present')
    assert.match(css, /\.iterate-filter-search[^}]*font-size: 16px/, 'search input gets the 16px floor')
    assert.match(css, /\.iterate-obs-input[^}]*font-size: 16px/, 'observatory textarea gets the 16px floor')
    assert.match(css, /overflow-wrap: anywhere/, 'mono payload wraps instead of overflowing')
    assert.match(css, /@media \(max-width: 480px\)/, 'narrow-viewport block present')
  })
})

// ─── F12 cross-session trend panel (v3.23) ──────────────────────────────────

describe('session trend panel (F12)', () => {
  function trendRun(
    id: string,
    recordedAt: string,
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> {
    return {
      runId: `session:${id}`,
      sessionId: id,
      recordedAt,
      project: '/srv/proj',
      goal: `goal ${id}`,
      mode: 'normal',
      taskMode: 'iterate',
      round: 4,
      maxRounds: 5,
      active: false,
      stoppedReason: 'converged',
      findings: { total: 4, critical: 0, high: 1, medium: 2, low: 1 },
      fixedCount: 3,
      gate: {
        status: 'pass',
        score: 92,
        verificationPassRate: 100,
        dimensions: [{ dimension: 'security', score: 70, status: 'warn', convergenceRate: 50 }],
      },
      convergence: [4, 2, 0],
      ...overrides,
    }
  }

  function trendFixture(): Record<string, unknown> {
    return {
      schema: 'iterate-trend/1',
      count: 2,
      runs: [
        trendRun('a', '2026-01-01T00:00:00.000Z'),
        trendRun('b', '2026-01-02T00:00:00.000Z', {
          goal: 'newer goal',
          round: 6,
          findings: { total: 8, critical: 2, high: 2, medium: 2, low: 2 },
          fixedCount: 5,
          gate: {
            status: 'fail',
            score: 61,
            verificationPassRate: 50,
            dimensions: [{ dimension: 'security', score: 40, status: 'fail', convergenceRate: 0 }],
          },
        }),
      ],
    }
  }

  function openTab(panel: Rendered, label: string): void {
    click(panel.querySelector('.iterate-obs-head'))
    const tab = buttonByText(panel, label)
    assert.ok(tab, `tab "${label}" exists`)
    click(tab)
  }

  it('renders the empty archive state with a pull instruction', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', { session: { transcript: transcriptFixture() } })
    openTab(panel, '跨会话趋势')
    const html = panel.textContent ?? ''
    assert.match(html, /跨会话趋势归档/)
    assert.match(html, /v3\.23/)
    assert.match(html, /每个 dsh 会话在 iterate_transcript capture 后会自动归档一个点/)
    assert.ok(buttonByText(panel, '复制趋势指令'), 'the list instruction is offered')
  })

  it('compares the latest session with the previous one and flags regressions', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', {
      session: { transcript: transcriptFixture(), trend: trendFixture() },
    })
    openTab(panel, '跨会话趋势')
    const html = panel.textContent ?? ''

    assert.match(html, /2 个会话/)
    assert.match(html, /FAIL 61/, 'the latest gate badge')
    assert.match(html, /对比上次/)
    assert.match(html, /门禁得分 −31/, 'signed delta chip')
    assert.match(html, /验证通过率 −50/)
    assert.match(html, /回归/)
    assert.match(html, /顽固维度/)
    assert.match(html, /security/)
    assert.match(html, /连续 2 次未通过/)
    assert.match(html, /门禁得分趋势/)
    assert.equal(panel.querySelectorAll('.iterate-trend-bar').length, 2, 'one spark bar per archived run')
    assert.match(html, /会话趋势表/)
    assert.match(html, /显示最近 2 \/ 2/)
    assert.match(html, /newer goal/)
    assert.ok(buttonByText(panel, '复制 Markdown'), 'the Markdown export is offered')
    assert.equal([...panel.querySelectorAll('button')].filter((b) => (b.textContent ?? '') === '移除').length, 2)
  })

  it('renders a single archived run without inventing a comparison', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', {
      session: {
        transcript: transcriptFixture(),
        trend: { schema: 'iterate-trend/1', count: 1, runs: [trendRun('a', '2026-01-01T00:00:00.000Z')] },
      },
    })
    openTab(panel, '跨会话趋势')
    const html = panel.textContent ?? ''
    assert.match(html, /只有一个归档会话，暂无对比/)
    assert.doesNotMatch(html, /回归/)
  })

  it('normalizes hostile archived rows instead of rendering garbage', () => {
    const panel = mountSlot(boot(), 'iterate-observatory', {
      session: {
        transcript: transcriptFixture(),
        trend: {
          schema: 'iterate-trend/1',
          count: 99,
          runs: [
            { runId: 'session:x', recordedAt: '2026-01-01T00:00:00.000Z', gate: { score: 500, status: 'weird' } },
            { runId: '   ', recordedAt: '2026-01-02T00:00:00.000Z' },
            null,
          ],
        },
      },
    })
    openTab(panel, '跨会话趋势')
    const html = panel.textContent ?? ''
    assert.match(html, /99 个会话/, 'the declared count is kept')
  })
})

describe('ObservatoryPanel report exports (v3.26)', () => {
  const openObs = (session: Record<string, unknown>): Rendered => {
    const panel = mountSlot(boot(), 'iterate-observatory', { session })
    click(panel.querySelector('.iterate-obs-head'))
    return panel
  }

  it('offers the HTML report export and falls back to copying the document when downloads are unavailable', async () => {
    const panel = openObs({ transcript: transcriptFixture() })
    const btn = buttonByText(panel, '导出 HTML 报告')
    assert.ok(btn, 'the F8 panel offers the HTML report export button')
    assert.match(btn.getAttribute('title') ?? '', /自包含的单文件 HTML/)
    // jsdom has no URL.createObjectURL → download fails → clipboard copy fails
    // → the copy-failure panel reveals the exact exported document.
    await React.act(async () => btn.click())
    const body = panel.textContent ?? ''
    assert.match(body, /复制未成功/)
    assert.match(body, /<!DOCTYPE html>/)
    assert.match(body, /iterate 运行报告/)
    assert.doesNotMatch(body, /<script\b/i, 'the exported HTML carries no scripts')
  })

  it('downloads HTML with text/html MIME + .html filename and Markdown with text/markdown', async () => {
    const g = globalThis as unknown as Record<string, unknown>
    const RealBlob = g.Blob
    const RealURL = g.URL as unknown as { createObjectURL?: (b: unknown) => string; revokeObjectURL?: (u: string) => void }
    const origCreate = RealURL.createObjectURL
    const origRevoke = RealURL.revokeObjectURL
    class CapturingBlob {
      parts: string[]
      type: string
      constructor(parts: string[], opts?: { type?: string }) {
        this.parts = parts
        this.type = opts?.type ?? ''
      }
    }
    const blobs: CapturingBlob[] = []
    const anchorBox: { anchor: { download?: string; href?: string } | null } = { anchor: null }
    g.Blob = CapturingBlob
    RealURL.createObjectURL = (b: unknown) => {
      blobs.push(b as CapturingBlob)
      return 'blob:stub'
    }
    RealURL.revokeObjectURL = () => {}
    const win = g.window as { HTMLAnchorElement?: { prototype: { click?: () => void } } } | undefined
    const proto = win?.HTMLAnchorElement?.prototype
    const origAnchorClick = proto?.click
    if (proto) {
      proto.click = function (this: { download?: string; href?: string }) {
        anchorBox.anchor = { download: this.download, href: this.href }
      }
    }
    try {
      const panel = openObs({ transcript: transcriptFixture() })
      const htmlBtn = buttonByText(panel, '导出 HTML 报告')
      assert.ok(htmlBtn)
      React.act(() => htmlBtn.click())
      assert.equal(blobs.length, 1)
      assert.equal(blobs[0]!.type, 'text/html;charset=utf-8')
      assert.match(blobs[0]!.parts[0]!, /^<!DOCTYPE html>/)
      assert.doesNotMatch(blobs[0]!.parts[0]!, /<script\b/i)
      assert.match(anchorBox.anchor?.download ?? '', /\.html$/)
      assert.equal(anchorBox.anchor?.href, 'blob:stub')
      assert.match(htmlBtn.textContent ?? '', /已导出/)

      const mdBtn = buttonByText(panel, '导出报告')
      assert.ok(mdBtn)
      React.act(() => mdBtn.click())
      assert.equal(blobs.length, 2)
      assert.equal(blobs[1]!.type, 'text/markdown;charset=utf-8')
      assert.match(anchorBox.anchor?.download ?? '', /\.md$/)
      assert.match(blobs[1]!.parts[0]!, /iterate 运行报告/)
      // Let the deferred revokeObjectURL(blob) timers run before restoring URL.
      await new Promise((r) => setTimeout(r, 10))
    } finally {
      g.Blob = RealBlob
      if (origCreate === undefined) delete RealURL.createObjectURL
      else RealURL.createObjectURL = origCreate
      if (origRevoke === undefined) delete RealURL.revokeObjectURL
      else RealURL.revokeObjectURL = origRevoke
      if (proto) {
        if (origAnchorClick) proto.click = origAnchorClick
        else delete proto.click
      }
    }
  })
})

// ─── Tool-call annotations (v3.27, dsh 0.4.1-alpha.1) ───────────────────────

describe('ToolCallAnnotation slot (v3.27)', () => {
  beforeEach(() => {
    resetSessionCache()
  })
  afterEach(() => {
    resetSessionCache()
    setLang('zh', false)
  })

  const gateSnapshot = (status: string) => ({
    overallStatus: status,
    overallScore: 72,
    verificationPassRate: 80,
    totalChecks: 10,
    passedChecks: 8,
    failedChecks: 2,
    failReason: 'correctness 收敛度不足',
    dimensions: [],
  })

  it('derives a localized review badge from the real cached session and updates when the session publishes', () => {
    const slots = boot()
    const box = mountSlot(slots, 'iterate-tool-annotation', { callId: 'call-1', toolName: 'iterate_review' })
    assert.equal(box.textContent ?? '', '', 'no cached session yet → renders nothing')

    React.act(() => {
      noteSession({ toolCalls: [{ callId: 'call-1', tool: 'iterate_review', result: { report: reportFixture() } }] })
    })
    const badge = box.querySelector('[data-iterate="tool-annotation"]') as Rendered | null
    assert.ok(badge, 'badge rendered after the session was published')
    assert.equal(badge.textContent, '审查 · 2 发现 · 高危 1')
    assert.equal(badge.getAttribute('data-annotation-kind'), 'review')
    assert.equal(badge.getAttribute('data-tone'), 'bad')
    assert.equal(badge.getAttribute('title'), '审查报告：2 项发现（严重 0 · 高 1 · 中 0 · 低 1）')
    assert.equal(badge.getAttribute('aria-label'), '审查报告：2 项发现（严重 0 · 高 1 · 中 0 · 低 1）')
  })

  it('renders verdict copy for each iterate tool family with the right tone', () => {
    const slots = boot()
    const session = {
      toolCalls: [
        { callId: 'v-ok', tool: 'iterate_validate', result: { allowed: true, command: 'npm test', exitCode: 0, durationMs: 1230, timedOut: false, canceled: false, truncated: false } },
        { callId: 'v-reject', tool: 'iterate_validate', result: { allowed: false, rejectReason: 'not configured' } },
        { callId: 'g-fail', tool: 'iterate_quality_gate', result: { snapshot: gateSnapshot('fail') } },
        { callId: 'g-clear', tool: 'iterate_quality_gate', result: { operation: 'clear' } },
        { callId: 'p-ready', tool: 'iterate_preflight', result: { ok: true, ready: true, blocking: 0, warnings: 1, checks: [{ id: 'config', status: 'pass', detail: {} }] } },
        { callId: 'p-block', tool: 'iterate_preflight', result: { ok: true, ready: false, blocking: 2, warnings: 3, checks: [] } },
        { callId: 'f-fix', tool: 'iterate_fix', result: { ok: true, file: 'src/a.ts', linesAdded: 4, linesRemoved: 2, diffSummary: 'guard added', warning: 'log not written' } },
        { callId: 'f-roll', tool: 'iterate_rollback', result: { ok: true, record: { finding: { file: 'src/a.ts' } } } },
        { callId: 't-apply', tool: 'iterate_triage', result: { operation: 'apply', added: 3 } },
        { callId: 't-list', tool: 'iterate_triage', result: { operation: 'list', entries: [{}, {}] } },
        { callId: 'e-fix', tool: 'iterate_fix', result: { ok: false, error: 'stale context' } },
      ],
    }
    React.act(() => {
      noteSession(session)
    })

    const expectBadge = (callId: string, toolName: string, text: string, tone: string, title?: string) => {
      const box = mountSlot(slots, 'iterate-tool-annotation', { callId, toolName })
      const badge = box.querySelector('[data-iterate="tool-annotation"]') as Rendered | null
      assert.ok(badge, `${callId} renders a badge`)
      assert.equal(badge.textContent, text)
      assert.equal(badge.getAttribute('data-tone'), tone)
      if (title !== undefined) assert.equal(badge.getAttribute('title'), title)
    }

    expectBadge('v-ok', 'iterate_validate', '验证通过 · exit 0', 'ok', '验证 npm test：exit 0，耗时 1230 ms')
    expectBadge('v-reject', 'iterate_validate', '验证命令被拒', 'bad', '验证命令被拒：not configured')
    expectBadge('g-fail', 'iterate_quality_gate', '门禁 FAIL · 72', 'bad', '质量门禁 FAIL · 得分 72 · 失败检查 2 项')
    expectBadge('g-clear', 'iterate_quality_gate', '门禁已清除', 'info')
    expectBadge('p-ready', 'iterate_preflight', '预检就绪 · 警告 1', 'ok', '开跑预检：阻断 0 项，警告 1 项')
    expectBadge('p-block', 'iterate_preflight', '预检 · 2 项阻断', 'bad', '开跑预检：阻断 2 项，警告 3 项')
    expectBadge('f-fix', 'iterate_fix', '已修复 src/a.ts（+4/-2）', 'ok', '已修复 src/a.ts（+4/-2） · guard added · log not written')
    expectBadge('f-roll', 'iterate_rollback', '已回滚 src/a.ts', 'warn')
    expectBadge('t-apply', 'iterate_triage', '分诊已写入 · +3', 'ok')
    expectBadge('t-list', 'iterate_triage', '分诊清单 · 2 条', 'info')
    expectBadge('e-fix', 'iterate_fix', '修复失败', 'bad', '修复失败: stale context')
  })

  it('switches language through the bilingual dictionary', () => {
    const slots = boot()
    setLang('en', false)
    React.act(() => {
      noteSession({
        toolCalls: [{ callId: 'g-en', tool: 'iterate_quality_gate', result: { snapshot: gateSnapshot('fail') } }],
      })
    })
    const box = mountSlot(slots, 'iterate-tool-annotation', { callId: 'g-en', toolName: 'iterate_quality_gate' })
    const badge = box.querySelector('[data-iterate="tool-annotation"]') as Rendered | null
    assert.ok(badge)
    assert.equal(badge.textContent, 'Gate FAIL · 72')
    assert.equal(badge.getAttribute('title'), 'Quality gate FAIL · score 72 · 2 failed checks')
  })

  it('renders nothing (never crashes) for missing ids, unknown tools, prose or hostile props', () => {
    const slots = boot()
    React.act(() => {
      noteSession({
        toolCalls: [
          { callId: 'plain', tool: 'iterate_review', result: 'just prose' },
          { callId: 'unknown', tool: 'iterate_review', result: { ok: true } },
          { callId: 'other', tool: 'read_file', result: { content: 'x' } },
        ],
      })
    })
    for (const props of [
      {},
      { callId: 'nope', toolName: 'iterate_review' },
      { callId: 42, toolName: 'iterate_review' },
      { callId: 'plain', toolName: 'iterate_review' },
      { callId: 'unknown', toolName: 'iterate_review' },
      { callId: 'other', toolName: 'read_file' },
      { callId: 'other', toolName: '' },
      null,
    ]) {
      const box = mountSlot(slots, 'iterate-tool-annotation', props as Record<string, unknown>)
      assert.equal(box.textContent ?? '', '', `no badge for ${JSON.stringify(props)}`)
    }
  })
})
