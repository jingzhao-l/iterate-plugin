/**
 * lib/parse.js — Pure logic for iterate client UI.
 *
 * Framework-agnostic, DOM-free, single-file, testable with Node.js assert.
 * Every scan / normalize / compute helper is exported for unit test coverage;
 * only micro plumbing stays module-private (the safeGet/safeKeys proxy-safe
 * readers, the guarded JSON string coercion, and the three one-line predicate
 * wrappers over findFirstInObject), each exercised through its caller.
 *
 * @module iterate-ui/parse
 */

// ─── Constants ───────────────────────────────────────────────────────────────

/** Severity ordering (lowest index = most severe). */
export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low']

/** Severity labels (short form for badges). */
export const SEVERITY_LABEL = {
  critical: 'CRIT',
  high: 'HIGH',
  medium: 'MED',
  low: 'LOW',
}

/** Severity colors (CSS-compatible). */
export const SEVERITY_COLOR = {
  critical: '#ef4444',
  high: '#f97316',
  // medium is used both for dots/fills and as TEXT (stat numbers, table
  // headers); #eab308 is illegible as text on light backgrounds (~1.6:1).
  // amber-600 (#d97706) ~3.2:1 — still short of AA; go darker for legibility.
  medium: '#b45309',
  low: '#6b7280',
}

// ─── Safe property access ────────────────────────────────────────────────────
// Session snapshots handed to the client UI can be cordis service proxies or
// contain proxy references (owner share objects). Reading an un-injected
// service name off such a proxy throws `cannot get property "x" without
// inject`. All deep scans below therefore read through these helpers so a
// hostile/proxied object degrades to "no match" instead of crashing the slot.

/** Read one property that may sit on a cordis service proxy; never throws. */
function safeGet(o, key) {
  try {
    return o[key]
  } catch {
    return undefined
  }
}

/** Keys of an object that may be a cordis service proxy; never throws. */
function safeKeys(o) {
  try {
    return Object.keys(o)
  } catch {
    return []
  }
}

/**
 * Coerce a possibly STRING-encoded node (tool results and message contents
 * arrive as raw JSON text) into its parsed object/array form. Only strings
 * whose trimmed body starts with `{` or `[` are parsed, so plain
 * conversational text is never fed to JSON.parse; unparseable text passes
 * through untouched and the caller decides what a still-raw string means.
 *
 * @param {unknown} v
 * @returns {unknown}
 */
function coerceJsonNode(v) {
  if (typeof v !== 'string') return v
  const t = v.trim()
  if (!t.startsWith('{') && !t.startsWith('[')) return v
  try {
    return JSON.parse(t)
  } catch {
    return v
  }
}

// ─── Interruption / resume + image attachment detection ──────────────────────

/**
 * Deep-scan an object tree for a decision-log `resume` marker.
 * The normal-mode workflow appends a `resume` decision-log entry when it
 * continues a previous interrupted run:
 *   { type: "resume", data: { resumedFromRound, resumeCount } }
 * This is the durable client-side signal that a run was interrupted and
 * recovered. Returns the highest `resumeCount` observed, or 0 when none.
 *
 * @param {unknown} obj
 * @param {Set<unknown>} [seen]
 * @param {number} [maxDepth=20]
 * @returns {number}
 */
export function scanSessionForResume(obj, seen, maxDepth = 20) {
  if (maxDepth <= 0) return 0
  if (!obj || typeof obj !== 'object') return 0

  const s = seen || new Set()
  if (s.has(obj)) return 0
  s.add(obj)

  let best = 0

  // Direct marker: { type: "resume", data: { resumeCount } }.
  const direct = /** @type {Record<string, unknown>} */ (obj)
  if (safeGet(direct, 'type') === 'resume') {
    const data = /** @type {Record<string, unknown>} */ (safeGet(direct, 'data') || {})
    if (typeof safeGet(data, 'resumeCount') === 'number' && safeGet(data, 'resumeCount') > best) {
      best = safeGet(data, 'resumeCount')
    }
  }
  // Nested entry: { entry: { type: "resume", data: { resumeCount } } }.
  const directEntry = safeGet(direct, 'entry')
  if (directEntry && typeof directEntry === 'object') {
    const entry = /** @type {Record<string, unknown>} */ (directEntry)
    if (safeGet(entry, 'type') === 'resume') {
      const data = /** @type {Record<string, unknown>} */ (safeGet(entry, 'data') || {})
      if (typeof safeGet(data, 'resumeCount') === 'number' && safeGet(data, 'resumeCount') > best) {
        best = safeGet(data, 'resumeCount')
      }
    }
  }

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = scanSessionForResume(item, s, maxDepth - 1)
      if (found > best) best = found
    }
    return best
  }

  for (const key of safeKeys(direct)) {
    const val = safeGet(direct, key)
    if (val && typeof val === 'object') {
      const found = scanSessionForResume(val, s, maxDepth - 1)
      if (found > best) best = found
    }
  }

  return best
}

/**
 * Count distinct user-attached images inside a session snapshot.
 * Matches dsh image blocks ({ type: "image", attachment: {...} }) and
 * raw attachment references ({ mediaType, width, height, bytes }). Dedupes by
 * `attachmentId` when present so the same image never counts twice.
 *
 * @param {unknown} session
 * @returns {number}
 */
export function countSessionImages(session) {
  if (!session || typeof session !== 'object') return 0

  const ids = new Set()
  const consumed = new Set()
  let count = 0

  /** @param {unknown} obj */
  const walk = (obj, depth) => {
    if (depth <= 0 || !obj || typeof obj !== 'object') return
    if (seen.has(obj) || consumed.has(obj)) return
    seen.add(obj)
    const o = /** @type {Record<string, unknown>} */ (obj)

    // Image block: { type: "image", attachment: { ...ref } }.
    let ref = null
    if (safeGet(o, 'type') === 'image' && safeGet(o, 'attachment') && typeof safeGet(o, 'attachment') === 'object') {
      ref = /** @type {Record<string, unknown>} */ (safeGet(o, 'attachment'))
    }
    // Raw attachment reference shape.
    if (!ref && typeof safeGet(o, 'mediaType') === 'string' && String(safeGet(o, 'mediaType')).startsWith('image/')) {
      ref = o
    }
    if (ref) {
      const id = typeof safeGet(ref, 'attachmentId') === 'string' ? safeGet(ref, 'attachmentId') : null
      if (id) {
        if (!ids.has(id)) { ids.add(id); count += 1 }
      } else {
        count += 1
      }
      // The ref node is already counted; mark it consumed so descending into it
      // (its own mediaType/attachmentId keys) does not double-count the image.
      consumed.add(ref)
    }

    if (Array.isArray(obj)) {
      for (const item of obj) walk(item, depth - 1)
      return
    }
    for (const key of safeKeys(o)) {
      const val = safeGet(o, key)
      if (val && typeof val === 'object') walk(val, depth - 1)
    }
  }

  const seen = new Set()
  walk(session, 12)
  return count
}

// ─── ReviewReport detection ──────────────────────────────────────────────────

/**
 * Check whether `obj` is a valid ReviewReport-like object.
 * The minimum requirement: an object with `convergence` (a RECORD),
 * `findings` (array), and `rounds` (array).
 *
 * The convergence guard is also the TranscriptManifest discriminator: a
 * manifest carries `convergence` / `rounds` / `findings` too, but its
 * convergence is the per-round count SERIES (an array). Since
 * `typeof [] === 'object'` in JS, only an explicit array rejection keeps the
 * two shapes apart — see `isTranscriptManifest`.
 *
 * @param {unknown} obj
 * @returns {obj is Record<string, unknown>}
 */
export function isReviewReport(obj) {
  if (!obj || typeof obj !== 'object') return false
  const o = /** @type {Record<string, unknown>} */ (obj)
  const convergence = safeGet(o, 'convergence')
  if (!convergence || typeof convergence !== 'object' || Array.isArray(convergence)) return false
  return Array.isArray(safeGet(o, 'findings')) && Array.isArray(safeGet(o, 'rounds'))
}

/**
 * Deep-scan an object tree for the first ReviewReport.
 *
 * - Uses a `seen` Set to avoid circular references.
 * - Respects `maxDepth` (default 20) to cap stack depth.
 * - Returns the first Report found (breadth-first precedence), or null.
 *
 * @param {unknown} obj
 * @param {Set<unknown>} [seen]
 * @param {number} [maxDepth=20]
 * @returns {Record<string, unknown> | null}
 */
export function findReportInObject(obj, seen, maxDepth = 20) {
  if (maxDepth <= 0) return null
  if (!obj || typeof obj !== 'object') return null

  const s = seen || new Set()
  if (s.has(obj)) return null
  s.add(obj)

  // Check self
  if (isReviewReport(obj)) return /** @type {Record<string, unknown>} */ (obj)

  // Check arrays first (breadth-first within a node)
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findReportInObject(item, s, maxDepth - 1)
      if (found) return found
    }
    return null
  }

  // Check object values
  const o = /** @type {Record<string, unknown>} */ (obj)
  for (const key of safeKeys(o)) {
    const val = safeGet(o, key)
    if (val && typeof val === 'object') {
      // Check leaf values that are arrays or objects
      const found = findReportInObject(val, s, maxDepth - 1)
      if (found) return found
    }
  }

  return null
}

/**
 * Scan a session snapshot (or any object) for the latest iterate_review tool
 * call result that contains a ReviewReport. Prefers the most recent one.
 *
 * @param {unknown} session
 * @returns {Record<string, unknown> | null}
 */
export function scanSessionForReport(session) {
  if (!session || typeof session !== 'object') return null

  const s = /** @type {Record<string, unknown>} */ (session)

  // LATEST-first scan: walk the chronological structures in reverse before the
  // generic deep find, so a conversation with several reviews surfaces the
  // most recent report — the generic find would return the FIRST match.
  // Common pattern: session.toolCalls[].result.report
  const toolCalls = safeGet(s, 'toolCalls')
  if (Array.isArray(toolCalls)) {
    const calls = /** @type {Array<Record<string, unknown>>} */ (toolCalls)
    for (let i = calls.length - 1; i >= 0; i--) {
      const call = calls[i]
      if (!call) continue
      if (safeGet(call, 'tool') === 'iterate_review' || String(safeGet(call, 'tool') ?? '').endsWith('iterate_review')) {
        // Results may arrive as STRING-encoded JSON (arbitrary session text).
        const result = coerceJsonNode(safeGet(call, 'result'))
        if (result && typeof result === 'object') {
          const r = /** @type {Record<string, unknown>} */ (result)
          const report = safeGet(r, 'report')
          // Only a VALIDATED report wins here: a junk `result.report` must
          // neither reach normalizeReport nor shadow a real report nested
          // deeper in the same result (or an older, valid call).
          if (isReviewReport(report)) return report
          const found = findReportInObject(result)
          if (found) return found
        }
      }
    }
  }

  // Common pattern: session.messages[].tool_calls[].function.arguments
  const messages = safeGet(s, 'messages')
  if (Array.isArray(messages)) {
    const msgs = /** @type {Array<Record<string, unknown>>} */ (messages)
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i]
      const msgCalls = msg && Array.isArray(safeGet(msg, 'tool_calls')) ? safeGet(msg, 'tool_calls') : null
      if (!msg || !msgCalls) continue
      const calls = /** @type {Array<Record<string, unknown>>} */ (msgCalls)
      // Reverse: within a single assistant message the LAST tool call is the
      // most recent one — two parallel iterate_review results must resolve to
      // the newer report, not the older ("Prefers the most recent one").
      for (let j = calls.length - 1; j >= 0; j--) {
        const call = calls[j]
        if (!call) continue
        // Result surface (same shape the quality-gate / defense scanners read):
        // `{ name|tool, result }` message tool calls. Without this branch a
        // report carried on `tool_calls[].result` was only reachable through
        // the generic content fallback, so the dashboard could stay empty
        // while F8–F10 filled from the very same message.
        const callName = String(safeGet(call, 'name') ?? safeGet(call, 'tool') ?? '')
        if (callName === 'iterate_review' || callName.endsWith('iterate_review')) {
          for (const key of ['result', 'response', 'message']) {
            const node = coerceJsonNode(safeGet(call, key))
            if (!node || typeof node !== 'object') continue
            const r = /** @type {Record<string, unknown>} */ (node)
            const report = safeGet(r, 'report')
            if (isReviewReport(report)) return report
            const found = findReportInObject(node)
            if (found) return found
          }
        }
        const fn = safeGet(call, 'function')
        if (fn && typeof fn === 'object') {
          const f = /** @type {Record<string, unknown>} */ (fn)
          if (String(safeGet(f, 'name') ?? '').endsWith('iterate_review')) {
            // Try to parse arguments
            try {
              const args = JSON.parse(String(safeGet(f, 'arguments') ?? '{}'))
              const found = findReportInObject(args)
              if (found) return found
            } catch {
              // Not JSON, skip
            }
          }
        }
      }
    }
  }

  return null
}

// ─── Runtime-observatory transcript detection ────────────────────────────────

/**
 * Check whether `obj` is a valid runtime-observatory TranscriptManifest.
 * Discriminators vs a ReviewReport: `convergence` is a NUMBER ARRAY (the
 * findings-per-round trend), not an object like ReviewReport.convergence, and
 * `version` is a number. Requires `version` + `rounds` (array) + `convergence`
 * (array) so a ReviewReport never collides with a manifest.
 *
 * @param {unknown} obj
 * @returns {obj is Record<string, unknown>}
 */
export function isTranscriptManifest(obj) {
  if (!obj || typeof obj !== 'object') return false
  const o = /** @type {Record<string, unknown>} */ (obj)
  return (
    typeof safeGet(o, 'version') === 'number' &&
    Array.isArray(safeGet(o, 'rounds')) &&
    Array.isArray(safeGet(o, 'convergence'))
  )
}

/**
 * Attach the outer `live` array (sibling of `transcript` in an
 * iterate_transcript result: `{ operation, found, live:[...], transcript }`) to
 * a found manifest, so the secondary-subagent activity stream rides along with
 * the manifest. Builds a defensive shallow copy (never mutates a possibly
 * shared/proxied manifest). Returns the manifest unchanged when the source has
 * no `live` array or the manifest already carries one.
 *
 * @param {Record<string, unknown> | null} manifest
 * @param {unknown} source
 * @returns {Record<string, unknown> | null}
 */
export function attachLive(manifest, source) {
  if (!manifest || typeof manifest !== 'object') return manifest
  const live = source && typeof source === 'object' ? safeGet(source, 'live') : undefined
  if (!Array.isArray(live)) return manifest
  const m = /** @type {Record<string, unknown>} */ (manifest)
  if (safeGet(m, 'live') !== undefined) return manifest
  const copy = /** @type {Record<string, unknown>} */ ({})
  for (const k of safeKeys(m)) copy[k] = safeGet(m, k)
  copy.live = live
  return copy
}

/**
 * Pull a manifest out of a single tool-result node. Accepts either the raw
 * manifest object, `{ operation: 'capture', transcript: manifest }`, a
 * string-wrapped JSON payload, or a plain wrapper (e.g. `{ message: ... }`).
 * Falls back to a shallow deep-find (findTranscriptInObject) so a nested
 * manifest buried inside an arbitrary result still surfaces. Never throws.
 *
 * @param {unknown} obj
 * @param {Set<unknown>} [seen]
 * @param {number} [depth]
 * @returns {Record<string, unknown> | null}
 */
export function extractTranscript(obj, seen, depth) {
  if (depth === undefined) depth = 0
  if (depth > 20) return null
  if (typeof obj === 'string') {
    try {
      const parsed = JSON.parse(obj)
      return extractTranscript(parsed, seen, depth + 1)
    } catch {
      return null
    }
  }
  if (!obj || typeof obj !== 'object') return null
  if (!seen) seen = new Set()
  if (seen.has(obj)) return null
  seen.add(obj)

  // Direct manifest.
  if (isTranscriptManifest(obj)) return /** @type {Record<string, unknown>} */ (obj)

  const o = /** @type {Record<string, unknown>} */ (obj)

  // { operation: 'capture', transcript: manifest, live: [...] }.
  if (safeGet(o, 'operation') === 'capture') {
    const t = safeGet(o, 'transcript')
    if (t && typeof t === 'object' && isTranscriptManifest(t)) {
      return attachLive(/** @type {Record<string, unknown>} */ (t), o)
    }
  }

  // Wrapper shapes the harness may emit: { message: ... }, { result: ... },
  // { content: [...] } (an assistant tool-call block).
  for (const key of ['message', 'result', 'content']) {
    const val = safeGet(o, key)
    if (val !== undefined) {
      if (Array.isArray(val)) {
        for (const item of val) {
          const found = extractTranscript(item, seen, depth + 1)
          if (found) return attachLive(found, o)
        }
      } else {
        const found = extractTranscript(val, seen, depth + 1)
        if (found) return attachLive(found, o)
      }
    }
  }

  // Generic deep find for resilience.
  return attachLive(findTranscriptInObject(o), o)
}

/**
 * Deep-scan an object tree for the first TranscriptManifest (same traversal
 * semantics as `findReportInObject`: circular-reference + depth guards).
 *
 * @param {unknown} obj
 * @param {Set<unknown>} [seen]
 * @param {number} [maxDepth=20]
 * @returns {Record<string, unknown> | null}
 */
export function findTranscriptInObject(obj, seen, maxDepth = 20) {
  if (maxDepth <= 0) return null
  if (!obj || typeof obj !== 'object') return null

  const s = seen || new Set()
  if (s.has(obj)) return null
  s.add(obj)

  if (isTranscriptManifest(obj)) return /** @type {Record<string, unknown>} */ (obj)

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findTranscriptInObject(item, s, maxDepth - 1)
      if (found) return found
    }
    return null
  }

  const o = /** @type {Record<string, unknown>} */ (obj)
  for (const key of safeKeys(o)) {
    const val = safeGet(o, key)
    if (val && typeof val === 'object') {
      const found = findTranscriptInObject(val, s, maxDepth - 1)
      if (found) return found
    }
  }

  return null
}

/**
 * Scan a session snapshot (or any object) for the latest iterate_transcript
 * tool result that carries a runtime-observatory TranscriptManifest. Prefers
 * the most recent one (reverse chronological). Order of preference:
 *   1. session.toolCalls[].result/.message wrapping the manifest;
 *   2. session.messages[].content (assistant tool-call blocks / strings).
 * Must work from the in-memory session stream because the client cannot read
 * `.iterate/transcript.json` off disk.
 *
 * @param {unknown} session
 * @returns {Record<string, unknown> | null}
 */
export function scanSessionForTranscript(session) {
  if (!session || typeof session !== 'object') return null

  const s = /** @type {Record<string, unknown>} */ (session)

  // Common pattern: session.toolCalls[].result / .message.
  const toolCalls = safeGet(s, 'toolCalls')
  if (Array.isArray(toolCalls)) {
    const calls = /** @type {Array<Record<string, unknown>>} */ (toolCalls)
    for (let i = calls.length - 1; i >= 0; i--) {
      const call = calls[i]
      if (!call) continue
      const tool = String(safeGet(call, 'tool') ?? '')
      if (tool !== 'iterate_transcript' && !tool.endsWith('iterate_transcript')) continue
      const found = extractTranscript(safeGet(call, 'result')) ||
        extractTranscript(safeGet(call, 'message'))
      if (found) return found
    }
  }

  // Common pattern: assistant message content (tool-call blocks / strings).
  const messages = safeGet(s, 'messages')
  if (Array.isArray(messages)) {
    const msgs = /** @type {Array<Record<string, unknown>>} */ (messages)
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i]
      if (!msg) continue
      // Prefer the explicit tool-call surface first, then generic content.
      const calls = safeGet(msg, 'tool_calls')
      if (Array.isArray(calls)) {
        // Reverse: the last tool call in one message is the most recent —
        // two parallel iterate_transcript results must resolve to the newer
        // manifest ("Prefers the most recent one").
        const callList = /** @type {Array<Record<string, unknown>>} */ (calls)
        for (let j = callList.length - 1; j >= 0; j--) {
          const call = callList[j]
          if (!call) continue
          // OpenAI-style calls nest the payload under `function.arguments`
          // (a JSON string) — the shape scanSessionForReport already reads.
          // Missing it here meant a manifest echoed only in that surface was
          // invisible to the observatory (F1–F7 stayed empty).
          const fn = safeGet(call, 'function')
          const candidates = [
            // Result surface first: `{ name|tool, result }` message tool calls
            // (the same shape scanSessionForQualityGate already accepts).
            safeGet(call, 'result'),
            safeGet(call, 'response'),
            safeGet(call, 'message'),
            safeGet(call, 'arguments'),
            fn && typeof fn === 'object' ? safeGet(/** @type {Record<string, unknown>} */ (fn), 'arguments') : undefined,
          ]
          for (const args of candidates) {
            if (args === undefined || args === null) continue
            const found = extractTranscript(args)
            if (found) return found
          }
        }
      }
      const found = extractTranscript(safeGet(msg, 'content'))
      if (found) return found
    }
  }

  // Fallback: a host snapshot without the tool-call envelope (a restored
  // transcript, a rehydrated turn, a shell that surfaces artifacts directly)
  // may still carry a manifest somewhere in the tree. Deep-scan for it so the
  // dashboard and the observatory keep filling instead of degrading to the
  // first-run empty state. The manifest is returned RAW — callers normalize.
  const loose = findFirstInObject(session, isTranscriptManifest)
  return loose ? /** @type {Record<string, unknown>} */ (loose) : null
}

/**
 * Normalize the `validations` array the transcript capture carries (contract:
 * `{round, command, exitCode, allowed, rejectReason?}` — one row per
 * validation command run in a round). Defensive like every other normalizer:
 * junk rows are dropped, missing fields degrade to safe defaults, and the
 * input is never mutated.
 *
 * @param {unknown} raw
 * @returns {Array<{ round: number, command: string, exitCode: number | null, allowed: boolean, rejectReason?: string }>}
 */
export function normalizeValidations(raw) {
  if (!Array.isArray(raw)) return []
  const out = []
  for (const v of /** @type {unknown[]} */ (raw)) {
    if (!v || typeof v !== 'object') continue
    const rec = /** @type {Record<string, unknown>} */ (v)
    const roundRaw = Number(rec.round)
    const exitRaw = rec.exitCode
    const command = typeof rec.command === 'string' ? rec.command : String(rec.command ?? '')
    if (!command) continue
    const rejectReason = typeof rec.rejectReason === 'string' ? rec.rejectReason : ''
    out.push({
      round: Number.isFinite(roundRaw) && roundRaw > 0 ? Math.floor(roundRaw) : 0,
      command,
      exitCode: typeof exitRaw === 'number' && Number.isFinite(exitRaw) ? exitRaw : null,
      allowed: rec.allowed === true,
      ...(rejectReason ? { rejectReason } : {}),
    })
  }
  return out
}

// ─── Evidence viewers (v3.20): inline diff + validation output ──────────────

/** Per-item evidence budget (characters) for diff / command output. */
export const MAX_EVIDENCE_CHARS = 6000

/** Command-output budget is tighter: a stack trace tail is what matters. */
export const MAX_VALIDATION_OUTPUT_CHARS = 4000

/**
 * Bound one evidence string and mark the cut explicitly (never a silent
 * partial view that reads as the whole payload).
 *
 * @param {unknown} text
 * @param {number} [max]
 * @returns {string}
 */
export function capEvidenceText(text, max = MAX_EVIDENCE_CHARS) {
  if (typeof text !== 'string' || text.length === 0) return ''
  if (text.length <= max) return text
  return `${text.slice(0, max)}\n… (truncated, ${text.length - max} more chars)`
}

/**
 * Bound a command-output stream keeping its TAIL (the failure summary / stack
 * trace lives there). The cut is announced on its own first line.
 *
 * @param {unknown} text
 * @param {number} [max]
 * @returns {string}
 */
export function capOutputTail(text, max = MAX_VALIDATION_OUTPUT_CHARS) {
  if (typeof text !== 'string' || text.length === 0) return ''
  if (text.length <= max) return text
  return `… (truncated, showing last ${max} of ${text.length} chars)\n${text.slice(-max)}`
}

/**
 * Render raw `FileDiffHunk[]` JSON as unified-diff text. Mirrors the server
 * renderer; the client needs it for `iterate_diff` results echoed by hosts
 * older than the `diffText` field.
 *
 * @param {unknown} hunks
 * @returns {string}
 */
export function renderHunksText(hunks) {
  if (!Array.isArray(hunks)) return ''
  const parts = []
  for (const h of hunks) {
    if (!h || typeof h !== 'object') continue
    const rec = /** @type {Record<string, unknown>} */ (h)
    const content = typeof rec.content === 'string' ? rec.content : ''
    const oldStart = Number(rec.oldStart)
    const oldLines = Number(rec.oldLines)
    const newStart = Number(rec.newStart)
    const newLines = Number(rec.newLines)
    const at = Number.isFinite(oldStart) && Number.isFinite(oldLines) && Number.isFinite(newStart) && Number.isFinite(newLines)
      ? `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`
      : '@@'
    parts.push(`${at}\n${content}`)
  }
  return capEvidenceText(parts.join('\n\n'))
}

/**
 * Classify unified-diff text into renderable lines. Pure: the caller maps
 * kinds to colors/styling. `+++`/`---` file headers are treated as meta (not
 * an added/removed line), and a no-newline marker is meta too.
 *
 * @param {unknown} text
 * @returns {Array<{ kind: 'hunk' | 'add' | 'del' | 'meta' | 'context', text: string }>}
 */
export function parseDiffLines(text) {
  if (typeof text !== 'string' || text.length === 0) return []
  const out = []
  for (const line of text.split('\n')) {
    let kind = 'context'
    if (line.startsWith('@@')) kind = 'hunk'
    else if (line.startsWith('+++') || line.startsWith('---')) kind = 'meta'
    else if (line.startsWith('\\')) kind = 'meta'
    else if (line.startsWith('+')) kind = 'add'
    else if (line.startsWith('-')) kind = 'del'
    out.push({ kind, text: line })
  }
  return out
}

/**
 * Check whether an object is an `iterate_validate` result payload.
 *
 * @param {Record<string, unknown>} o
 * @returns {boolean}
 */
export function isValidationOutput(o) {
  if (!o || typeof o !== 'object') return false
  return (
    typeof safeGet(o, 'command') === 'string' &&
    typeof safeGet(o, 'allowed') === 'boolean' &&
    (typeof safeGet(o, 'stdout') === 'string' || typeof safeGet(o, 'stderr') === 'string')
  )
}

/**
 * Normalize one `iterate_validate` payload for the run console. Outputs are
 * tail-capped; structural flags degrade to false.
 *
 * @param {Record<string, unknown>} o
 * @returns {{ command: string, exitCode: number | null, allowed: boolean, stdout: string, stderr: string, timedOut: boolean, canceled: boolean, durationMs: number, truncated: boolean, rejectReason?: string }}
 */
export function normalizeValidationOutput(o) {
  const exitRaw = safeGet(o, 'exitCode')
  const durationRaw = Number(safeGet(o, 'durationMs'))
  const rejectReason = typeof safeGet(o, 'rejectReason') === 'string' ? String(safeGet(o, 'rejectReason')) : ''
  return {
    command: typeof safeGet(o, 'command') === 'string' ? String(safeGet(o, 'command')) : '',
    exitCode: typeof exitRaw === 'number' && Number.isFinite(exitRaw) ? exitRaw : null,
    allowed: safeGet(o, 'allowed') === true,
    stdout: capOutputTail(safeGet(o, 'stdout')),
    stderr: capOutputTail(safeGet(o, 'stderr')),
    timedOut: safeGet(o, 'timedOut') === true,
    canceled: safeGet(o, 'canceled') === true,
    durationMs: Number.isFinite(durationRaw) && durationRaw >= 0 ? Math.floor(durationRaw) : 0,
    truncated: safeGet(o, 'truncated') === true,
    ...(rejectReason ? { rejectReason } : {}),
  }
}

/**
 * Check whether an object is an `iterate_diff` result payload carrying a
 * renderable per-file diff (`diffText` on new hosts, raw hunks on old ones).
 *
 * @param {Record<string, unknown>} o
 * @returns {boolean}
 */
export function isDiffResult(o) {
  if (!o || typeof o !== 'object') return false
  return (
    safeGet(o, 'ok') === true &&
    typeof safeGet(o, 'file') === 'string' &&
    String(safeGet(o, 'file')).length > 0 &&
    (typeof safeGet(o, 'diffText') === 'string' || Array.isArray(safeGet(o, 'diff')))
  )
}

/** Newest-first walk over every tool-result candidate in a session snapshot. */
function forEachToolResultNode(session, toolName, visit) {
  if (!session || typeof session !== 'object') return
  const s = /** @type {Record<string, unknown>} */ (session)
  const matches = (name) => name === toolName || name.endsWith(toolName)

  const toolCalls = safeGet(s, 'toolCalls')
  if (Array.isArray(toolCalls)) {
    for (const call of /** @type {unknown[]} */ (toolCalls)) {
      if (!call || typeof call !== 'object') continue
      const rec = /** @type {Record<string, unknown>} */ (call)
      const tool = String(safeGet(rec, 'tool') ?? '')
      if (!matches(tool)) continue
      const result = safeGet(rec, 'result')
      if (result !== undefined && result !== null) visit(result)
      const message = safeGet(rec, 'message')
      if (message !== undefined && message !== null) visit(message)
    }
  }

  const messages = safeGet(s, 'messages')
  if (Array.isArray(messages)) {
    for (const msg of /** @type {unknown[]} */ (messages)) {
      if (!msg || typeof msg !== 'object') continue
      const m = /** @type {Record<string, unknown>} */ (msg)
      const calls = safeGet(m, 'tool_calls')
      if (Array.isArray(calls)) {
        for (const call of /** @type {unknown[]} */ (calls)) {
          if (!call || typeof call !== 'object') continue
          const rec = /** @type {Record<string, unknown>} */ (call)
          const name = String(safeGet(rec, 'name') ?? safeGet(rec, 'tool') ?? '')
          if (!matches(name)) continue
          const result = safeGet(rec, 'result') ?? safeGet(rec, 'response') ?? safeGet(rec, 'message')
          if (result !== undefined && result !== null) visit(result)
        }
      }
      const content = safeGet(m, 'content')
      if (content !== undefined && content !== null) visit(content)
    }
  }
}

/**
 * Collect every `iterate_validate` payload visible in the session stream.
 * Returns rows in session order (oldest → newest), deduped by payload identity
 * and bounded to the newest 20 — the run console matches a TRANSCRIPT
 * validation row to its command's latest output. A session with no validation
 * calls returns `[]` (the panel then renders the row without an output toggle).
 *
 * @param {unknown} session
 * @returns {Array<ReturnType<typeof normalizeValidationOutput>>}
 */
export function collectSessionValidationOutputs(session) {
  const seen = new Set()
  const out = []
  try {
    forEachToolResultNode(session, 'iterate_validate', (node) => {
      const payload = findFirstInObject(node, (o) => isValidationOutput(o))
      if (!payload || seen.has(payload)) return
      seen.add(payload)
      out.push(normalizeValidationOutput(payload))
    })
  } catch {
    return []
  }
  return out.slice(-20)
}

/**
 * Latest output row per command (last occurrence wins) — the lookup the F6
 * run console uses for each transcript validation row.
 *
 * @param {unknown} session
 * @returns {Record<string, ReturnType<typeof normalizeValidationOutput>>}
 */
export function mapValidationOutputsByCommand(session) {
  const out = {}
  for (const row of collectSessionValidationOutputs(session)) {
    if (!row.command) continue
    Object.defineProperty(out, row.command, { value: row, enumerable: true, configurable: true, writable: true })
  }
  return out
}

/**
 * Collect per-file diffs echoed by `iterate_diff` calls in the session stream.
 * Latest occurrence per file wins (a file fixed twice shows the accumulated
 * diff from the newest call). Used by F4 for fixes recorded before v3.20,
 * which carry no diff of their own.
 *
 * @param {unknown} session
 * @returns {Record<string, string>} normalized file → unified diff text
 */
export function collectSessionDiffs(session) {
  const out = {}
  try {
    forEachToolResultNode(session, 'iterate_diff', (node) => {
      const payload = findFirstInObject(node, (o) => isDiffResult(o))
      if (!payload) return
      const file = typeof safeGet(payload, 'file') === 'string' ? String(safeGet(payload, 'file')) : ''
      if (!file) return
      const text = typeof safeGet(payload, 'diffText') === 'string' && String(safeGet(payload, 'diffText')).length > 0
        ? capEvidenceText(String(safeGet(payload, 'diffText')))
        : renderHunksText(safeGet(payload, 'diff'))
      if (!text) return
      Object.defineProperty(out, file, { value: text, enumerable: true, configurable: true, writable: true })
    })
  } catch {
    return {}
  }
  return out
}

/**
 * Normalize a TranscriptManifest into a plain, JSON-safe object so rendering
 * never touches a live cordis proxy (which can throw on property reads). Every
 * optional/missing field degrades to a safe default; the input is never
 * mutated and unknown extra fields are dropped.
 *
 * @param {Record<string, unknown> | null | undefined} manifest
 * @returns {Record<string, unknown>}
 */
export function normalizeTranscript(manifest) {
  const src = manifest && typeof manifest === 'object'
    ? /** @type {Record<string, unknown>} */ (manifest)
    : {}
  const asNum = (v) => (typeof v === 'number' ? v : 0)
  const asStr = (v) => (typeof v === 'string' ? v : '')
  const asBool = (v) => v === true
  const asCount = (v) => (typeof v === 'number' ? v : 0)
  const asArray = (v) => (Array.isArray(v) ? /** @type {Array<Record<string, unknown>>} */ (v) : [])

  const rounds = asArray(safeGet(src, 'rounds')).map((r) => ({
    round: asNum(safeGet(r, 'round')),
    threads: asArray(safeGet(r, 'threads')).map((t) => ({
      dimension: asStr(safeGet(t, 'dimension')),
      attempt: asNum(safeGet(t, 'attempt')),
      messages: asArray(safeGet(t, 'messages')).map((m) => (typeof m === 'string' ? m : '')),
      readFiles: asArray(safeGet(t, 'readFiles')).map((f) => (typeof f === 'string' ? f : '')),
      findings: asArray(safeGet(t, 'findings')).map((f) => ({ ...f })),
    })),
  }))

  const cp = safeGet(src, 'checkpoint')
  const checkpoint = cp && typeof cp === 'object'
    ? {
        mode: asStr(safeGet(cp, 'mode')),
        round: asNum(safeGet(cp, 'round')),
        maxRounds: asNum(safeGet(cp, 'maxRounds')),
        fixedCount: asNum(safeGet(cp, 'fixedCount')),
        resumeCount: asNum(safeGet(cp, 'resumeCount')),
        updatedAt: asStr(safeGet(cp, 'updatedAt')),
      }
    : null

  const ng = safeGet(src, 'nudge')
  const nudge = ng && typeof ng === 'object'
    ? { timestamp: asStr(safeGet(ng, 'timestamp')), text: asStr(safeGet(ng, 'text')) }
    : null

  const ap = safeGet(src, 'approval')
  const tm = safeGet(src, 'taskMode')
  return {
    version: asNum(safeGet(src, 'version')),
    project: asStr(safeGet(src, 'project')),
    updatedAt: asStr(safeGet(src, 'updatedAt')),
    active: asBool(safeGet(src, 'active')),
    mode: asStr(safeGet(src, 'mode')) || null,
    // v3.0: harness task_mode (code/iterate), tolerated when absent.
    taskMode: tm === 'code' || tm === 'iterate' ? tm : null,
    goal: asStr(safeGet(src, 'goal')),
    phases: asArray(safeGet(src, 'phases')).map((p) => (typeof p === 'string' ? p : '')),
    round: asNum(safeGet(src, 'round')),
    maxRounds: asNum(safeGet(src, 'maxRounds')),
    // v3.5: why a FINISHED run stopped (converged / max_rounds_reached /
    // aborted_by_validation / aborted_by_config). Required for the
    // observatory badge to render the stop reason instead of a bare "已结束".
    stoppedReason: src.stoppedReason === null || src.stoppedReason === undefined
      ? null
      : asStr(safeGet(src, 'stoppedReason')) || null,
    rounds,
    convergence: asArray(safeGet(src, 'convergence')).map((n) => asCount(n)),
    findings: asArray(safeGet(src, 'findings')).map((f) => ({ ...f })),
    fixes: asArray(safeGet(src, 'fixes')).map((f) => ({
      ...f,
      // v3.20: bound the diff a hostile/hand-edited manifest can carry. The
      // renderer classifies lines itself; this only guarantees a string.
      ...(typeof safeGet(f, 'diff') === 'string' && String(safeGet(f, 'diff')).length > 0
        ? { diff: capEvidenceText(String(safeGet(f, 'diff'))) }
        : { diff: undefined }),
    })),
    live: asArray(safeGet(src, 'live')).map((e) => ({
      ts: typeof safeGet(e, 'ts') === 'number' ? String(safeGet(e, 'ts')) : asStr(safeGet(e, 'ts')),
      type: asStr(safeGet(e, 'type')),
      tool: asStr(safeGet(e, 'tool')),
      target: asStr(safeGet(e, 'target')),
    })),
    checkpoint,
    timeline: asArray(safeGet(src, 'timeline')).map((t) => ({ ...t })),
    // #6: per-round validation rows (command / exitCode / allowed), captured
    // by the workflow and persisted through `iterate_transcript capture`.
    validations: normalizeValidations(safeGet(src, 'validations')),
    nudge,
    approval: ap && typeof ap === 'object'
      ? { active: asBool(safeGet(ap, 'active')), policy: asStr(safeGet(ap, 'policy')) || 'ask' }
      : { active: false, policy: 'ask' },
  }
}

// ─── Quality command center session scans (v3.1+) ───────────────────────────
//
// The F8/F9/F10 observatory tabs render machine-readable data that the model
// already surfaces through `iterate_quality_gate` / `iterate_experience` /
// `iterate_defense_events`. Because the client cannot call harness tools, these
// scanners recover the LATEST result of each tool from the in-memory session
// stream (same reverse-chronological strategy as scanSessionForTranscript) and
// normalize it into a JSON-safe shape for rendering. Every field degrades to a
// safe default so a partial/malformed result never crashes the slot.

const DEFENSE_EVENT_TYPES = ['precondition_failed', 'rollback', 'invariant_violated', 'assumption_falsified']

/**
 * Check whether `obj` is a QualityGateSnapshot as produced by quality-store.ts.
 * Requires the three gate discriminators (overallStatus + overallScore +
 * dimensions array) so unrelated `{ snapshot: ... }` shapes never collide.
 *
 * @param {unknown} obj
 * @returns {boolean}
 */
export function isQualityGateSnapshot(obj) {
  if (!obj || typeof obj !== 'object') return false
  const o = /** @type {Record<string, unknown>} */ (obj)
  const status = safeGet(o, 'overallStatus')
  return (
    (status === 'pass' || status === 'fail' || status === 'pending') &&
    typeof safeGet(o, 'overallScore') === 'number' &&
    Array.isArray(safeGet(o, 'dimensions'))
  )
}

/**
 * Check whether `obj` is an `iterate_experience` result node. `list`/`search`
 * carry an `entries` array; `get`/`add` carry a single `entry` object. Either
 * shape is enough to render the F9 experience bank.
 *
 * @param {unknown} obj
 * @returns {boolean}
 */
export function isExperienceBankResult(obj) {
  if (!obj || typeof obj !== 'object') return false
  const o = /** @type {Record<string, unknown>} */ (obj)
  const entry = safeGet(o, 'entry')
  return (
    (Array.isArray(safeGet(o, 'entries')) && typeof safeGet(o, 'count') === 'number') ||
    (!!entry && typeof entry === 'object' && typeof safeGet(o, 'operation') === 'string')
  )
}

/**
 * Check whether `obj` is an `iterate_defense_events` result node. `list` carries
 * an `events` array, `counts` / `record` carry a `counts` map. Either shape is
 * enough to render the F10 defense event stream.
 *
 * @param {unknown} obj
 * @returns {boolean}
 */
export function isDefenseEventsResult(obj) {
  if (!obj || typeof obj !== 'object') return false
  const o = /** @type {Record<string, unknown>} */ (obj)
  const counts = safeGet(o, 'counts')
  return (
    (Array.isArray(safeGet(o, 'events')) && typeof safeGet(o, 'count') === 'number') ||
    (!!counts && typeof counts === 'object' && typeof safeGet(o, 'operation') === 'string')
  )
}

/**
 * Shared deep-find: first node in `obj` (circular + depth guarded) satisfying a
 * predicate, with the same traversal semantics as findReportInObject. String
 * nodes are parsed when they carry a JSON payload (`{...}` / `[...]`), so
 * STRING-encoded tool results / message contents are as visible to the
 * scanSessionFor* scanners as object nodes.
 *
 * @param {unknown} obj
 * @param {(o: Record<string, unknown>) => boolean} predicate
 * @param {Set<unknown>} [seen]
 * @param {number} [maxDepth=20]
 * @returns {Record<string, unknown> | null}
 */
export function findFirstInObject(obj, predicate, seen, maxDepth = 20) {
  if (maxDepth <= 0) return null
  // Guarded JSON.parse for string nodes; a plain / unparseable string has
  // nothing to scan. Keeps the same depth (one hop per parse) and seen guards.
  if (typeof obj === 'string') {
    const parsed = coerceJsonNode(obj)
    if (parsed === obj) return null // not (parseable) JSON text
    return findFirstInObject(parsed, predicate, seen, maxDepth - 1)
  }
  if (!obj || typeof obj !== 'object') return null

  const s = seen || new Set()
  if (s.has(obj)) return null
  s.add(obj)

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findFirstInObject(item, predicate, s, maxDepth - 1)
      if (found) return found
    }
    return null
  }

  if (typeof obj === 'object') {
    const o = /** @type {Record<string, unknown>} */ (obj)
    if (predicate(o)) return o
    for (const key of safeKeys(o)) {
      const val = safeGet(o, key)
      if (val && typeof val === 'object') {
        const found = findFirstInObject(val, predicate, s, maxDepth - 1)
        if (found) return found
      }
    }
  }
  return null
}

/** Deep-find the first QualityGateSnapshot inside `obj`. */
function findQualityGateInObject(obj) {
  return findFirstInObject(obj, (o) => isQualityGateSnapshot(o))
}

/** Deep-find the first `iterate_experience` result node inside `obj`. */
function findExperienceResultInObject(obj) {
  return findFirstInObject(obj, (o) => isExperienceBankResult(o))
}

/** Deep-find the first `iterate_defense_events` result node inside `obj`. */
function findDefenseResultInObject(obj) {
  return findFirstInObject(obj, (o) => isDefenseEventsResult(o))
}

/**
 * Return the raw result/message node of the most recent execution of `toolName`
 * in a session snapshot whose subtree actually contains a match for `find`.
 * Scans `session.toolCalls` (reverse chronological, matching the harness's
 * in-memory stream shape), then `session.messages[].tool_calls` (assistant
 * tool-call blocks), then falls back to `session.messages[].content` — the
 * content fallback loops newest→oldest and only accepts a message whose
 * content embeds a match, so a conversational closing message can never
 * shadow an earlier message's embedded result. A junk LATEST result is
 * skipped (an older valid one still surfaces) because `find` gates every
 * candidate. Returns the raw node (object or string) or null.
 *
 * @param {unknown} session
 * @param {string} toolName
 * @param {(node: unknown) => Record<string, unknown> | null} find deep-find
 *   predicate identifying a usable match inside a candidate node
 * @returns {unknown}
 */
export function latestToolResultNode(session, toolName, find) {
  if (!session || typeof session !== 'object') return null

  const s = /** @type {Record<string, unknown>} */ (session)

  const toolCalls = safeGet(s, 'toolCalls')
  if (Array.isArray(toolCalls)) {
    const calls = /** @type {Array<Record<string, unknown>>} */ (toolCalls)
    for (let i = calls.length - 1; i >= 0; i--) {
      const call = calls[i]
      if (!call) continue
      const tool = String(safeGet(call, 'tool') ?? '')
      if (tool !== toolName && !tool.endsWith(toolName)) continue
      const result = safeGet(call, 'result')
      if (result !== undefined && result !== null && find(result)) return result
      const message = safeGet(call, 'message')
      if (message !== undefined && message !== null && find(message)) return message
    }
  }

  const messages = safeGet(s, 'messages')
  if (Array.isArray(messages)) {
    const msgs = /** @type {Array<Record<string, unknown>>} */ (messages)
    // Assistant tool-call variant: the tool result may live on the call object
    // inside message.tool_calls rather than on session.toolCalls. Scan every
    // message for a matching call (newest-first) before falling back to the
    // raw contents — a conversational closing message must not shadow an
    // earlier message's real tool result.
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i]
      if (!msg) continue
      const calls = safeGet(msg, 'tool_calls')
      if (!Array.isArray(calls)) continue
      const callList = /** @type {Array<Record<string, unknown>>} */ (calls)
      for (let j = callList.length - 1; j >= 0; j--) {
        const call = callList[j]
        if (!call) continue
        const name = String(safeGet(call, 'name') ?? safeGet(call, 'tool') ?? '')
        if (name !== toolName && !name.endsWith(toolName)) continue
        const result = safeGet(call, 'result') ?? safeGet(call, 'response') ?? safeGet(call, 'message')
        if (result !== undefined && result !== null && find(result)) return result
        // `function.arguments` is deliberately NOT consulted here: it holds the
        // CALL INPUT, and rendering an input as a stored result would show an
        // `iterate_experience add` payload as if it were bank content. Inputs
        // are not results — only result/response/message surfaces count.
      }
    }
    // Content fallback: loop messages newest→oldest and return the first
    // content whose subtree actually embeds a match (the deep-scan finders
    // see inside STRING-encoded JSON payloads too). An unmatched newest
    // message must not shadow an older message's embedded result.
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i]
      if (!msg) continue
      const content = safeGet(msg, 'content')
      if (content === undefined || content === null) continue
      if (find(content)) return content
    }
  }

  return null
}

/**
 * Normalize a QualityGateSnapshot into a JSON-safe object (see
 * normalizeTranscript for the defensive style contract).
 *
 * @param {Record<string, unknown> | null | undefined} raw
 * @returns {Record<string, unknown>}
 */
export function normalizeQualityGateSnapshot(raw) {
  const src = raw && typeof raw === 'object'
    ? /** @type {Record<string, unknown>} */ (raw)
    : {}
  const asNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const asStr = (v) => (typeof v === 'string' ? v : '')
  const status = safeGet(src, 'overallStatus')
  const dims = Array.isArray(safeGet(src, 'dimensions')) ? safeGet(src, 'dimensions') : []
  return {
    timestamp: asStr(safeGet(src, 'timestamp')),
    overallStatus: status === 'pass' || status === 'fail' || status === 'pending' ? status : 'pending',
    overallScore: asNum(safeGet(src, 'overallScore')),
    verificationPassRate: asNum(safeGet(src, 'verificationPassRate')),
    totalChecks: asNum(safeGet(src, 'totalChecks')),
    passedChecks: asNum(safeGet(src, 'passedChecks')),
    failedChecks: asNum(safeGet(src, 'failedChecks')),
    failReason: asStr(safeGet(src, 'failReason')) || null,
    totalFindings: asNum(safeGet(src, 'totalFindings')),
    criticalCount: asNum(safeGet(src, 'criticalCount')),
    highCount: asNum(safeGet(src, 'highCount')),
    mediumCount: asNum(safeGet(src, 'mediumCount')),
    lowCount: asNum(safeGet(src, 'lowCount')),
    dimensions: (/** @type {unknown[]} */ (dims)).map((d) => {
      const rec = /** @type {Record<string, unknown>} */ (d && typeof d === 'object' ? d : {})
      const dimStatus = safeGet(rec, 'status')
      return {
        dimension: asStr(safeGet(rec, 'dimension')),
        convergenceRate: asNum(safeGet(rec, 'convergenceRate')),
        findingsCount: asNum(safeGet(rec, 'findingsCount')),
        fixedCount: asNum(safeGet(rec, 'fixedCount')),
        score: asNum(safeGet(rec, 'score')),
        status: dimStatus === 'pass' || dimStatus === 'warn' || dimStatus === 'fail' ? dimStatus : 'warn',
      }
    }),
  }
}

/**
 * Scan a session snapshot for the latest `iterate_quality_gate` result and
 * return its normalized QualityGateSnapshot (or null).
 *
 * @param {unknown} session
 * @returns {Record<string, unknown> | null}
 */
export function scanSessionForQualityGate(session) {
  const node = latestToolResultNode(session, 'iterate_quality_gate', findQualityGateInObject)
  if (node !== null) {
    const found = findQualityGateInObject(node)
    if (found) return normalizeQualityGateSnapshot(found)
  }
  // Fallback: a host snapshot without the tool-call envelope (a restored
  // transcript, a rehydrated turn, a shell that surfaces artifacts directly)
  // still carries the snapshot somewhere in the tree — deep-scan for it so
  // the panel fills instead of claiming "not pulled yet".
  const loose = findFirstInObject(session, isQualityGateSnapshot)
  return loose ? normalizeQualityGateSnapshot(loose) : null
}

/**
 * Normalize one persisted/caller experience entry into the JSON-safe shape the
 * F9 panel renders. Shared by the bank and match normalizers so both paths
 * agree on defaults (finite numbers, string arrays, null lastHitAt).
 *
 * @param {unknown} e
 * @returns {Record<string, unknown>}
 */
export function normalizeExperienceEntry(e) {
  const rec = /** @type {Record<string, unknown>} */ (e && typeof e === 'object' ? e : {})
  const asNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const asStr = (v) => (typeof v === 'string' ? v : '')
  const asArr = (v) => (Array.isArray(v) ? /** @type {unknown[]} */ (v) : [])
  return {
    id: asStr(safeGet(rec, 'id')),
    timestamp: asStr(safeGet(rec, 'timestamp')),
    dimension: asStr(safeGet(rec, 'dimension')),
    pattern: asStr(safeGet(rec, 'pattern')),
    description: asStr(safeGet(rec, 'description')),
    verifiedFix: asStr(safeGet(rec, 'verifiedFix')),
    findingSummary: asStr(safeGet(rec, 'findingSummary')),
    severity: asStr(safeGet(rec, 'severity')),
    hitCount: asNum(safeGet(rec, 'hitCount')),
    lastHitAt: asStr(safeGet(rec, 'lastHitAt')) || null,
    files: asArr(safeGet(rec, 'files')).map((f) => (typeof f === 'string' ? f : '')),
    tags: asArr(safeGet(rec, 'tags')).map((t) => (typeof t === 'string' ? t : '')),
  }
}

/**
 * Normalize an `iterate_experience` result node into a JSON-safe object.
 * `get`/`add` results (single `entry`) are folded into the `entries` array so
 * the F9 panel has one rendering path regardless of operation.
 *
 * @param {Record<string, unknown> | null | undefined} raw
 * @returns {Record<string, unknown>}
 */
export function normalizeExperienceBankResult(raw) {
  const src = raw && typeof raw === 'object'
    ? /** @type {Record<string, unknown>} */ (raw)
    : {}
  const asNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const asStr = (v) => (typeof v === 'string' ? v : '')
  const entry = safeGet(src, 'entry')
  const rawEntries = Array.isArray(safeGet(src, 'entries'))
    ? /** @type {unknown[]} */ (safeGet(src, 'entries'))
    : (entry && typeof entry === 'object' ? [entry] : [])
  return {
    operation: asStr(safeGet(src, 'operation')),
    count: asNum(safeGet(src, 'count')),
    totalHits: asNum(safeGet(src, 'totalHits')),
    added: safeGet(src, 'added') === true,
    entries: rawEntries.map((e) => normalizeExperienceEntry(e)),
  }
}

/**
 * Scan a session snapshot for the latest `iterate_experience` result and return
 * its normalized values (or null when the session has none).
 *
 * @param {unknown} session
 * @returns {Record<string, unknown> | null}
 */
export function scanSessionForExperienceBank(session) {
  const node = latestToolResultNode(session, 'iterate_experience', findExperienceResultInObject)
  if (node !== null) {
    const found = findExperienceResultInObject(node)
    if (found) return normalizeExperienceBankResult(found)
  }
  // Same deep-scan fallback as the quality-gate scanner (see above).
  const loose = findFirstInObject(session, isExperienceBankResult)
  return loose ? normalizeExperienceBankResult(loose) : null
}

/**
 * Check whether `obj` is an `iterate_experience` match result node. A match
 * result carries a `matches` array and a numeric `count` plus `operation:
 * 'match'`; the bank discriminator does not accept it (no `entries`/`entry`).
 *
 * @param {unknown} obj
 * @returns {boolean}
 */
export function isExperienceMatchResult(obj) {
  if (!obj || typeof obj !== 'object') return false
  const o = /** @type {Record<string, unknown>} */ (obj)
  return (
    safeGet(o, 'operation') === 'match' &&
    Array.isArray(safeGet(o, 'matches')) &&
    typeof safeGet(o, 'count') === 'number'
  )
}

/** Deep-find the first `iterate_experience` match result node inside `obj`. */
function findExperienceMatchInObject(obj) {
  return findFirstInObject(obj, (o) => isExperienceMatchResult(o))
}

/**
 * Normalize an `iterate_experience` `match` result node into a JSON-safe
 * object. Each match keeps its score/findingIndex/reasons/matchedFields and
 * a normalized entry (same shape as the F9 bank rows).
 *
 * @param {Record<string, unknown> | null | undefined} raw
 * @returns {Record<string, unknown>}
 */
export function normalizeExperienceMatchResult(raw) {
  const src = raw && typeof raw === 'object'
    ? /** @type {Record<string, unknown>} */ (raw)
    : {}
  const asNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const asStr = (v) => (typeof v === 'string' ? v : '')
  const asArr = (v) => (Array.isArray(v) ? /** @type {unknown[]} */ (v) : [])
  const rawMatches = Array.isArray(safeGet(src, 'matches'))
    ? /** @type {unknown[]} */ (safeGet(src, 'matches'))
    : []
  return {
    operation: 'match',
    count: asNum(safeGet(src, 'count')),
    considered: asNum(safeGet(src, 'considered')),
    findings: asNum(safeGet(src, 'findings')),
    totalHits: asNum(safeGet(src, 'totalHits')),
    matches: rawMatches.map((m) => {
      const rec = /** @type {Record<string, unknown>} */ (m && typeof m === 'object' ? m : {})
      return {
        findingIndex: asNum(safeGet(rec, 'findingIndex')),
        score: Math.max(0, Math.min(100, asNum(safeGet(rec, 'score')))),
        reasons: asArr(safeGet(rec, 'reasons')).map((r) => (typeof r === 'string' ? r : '')),
        matchedFields: asArr(safeGet(rec, 'matchedFields')).map((f) => (typeof f === 'string' ? f : '')),
        entry: normalizeExperienceEntry(safeGet(rec, 'entry')),
      }
    }),
  }
}

/**
 * Scan a session snapshot for the latest `iterate_experience` match result and
 * return its normalized values (or null when the session has none).
 *
 * @param {unknown} session
 * @returns {Record<string, unknown> | null}
 */
export function scanSessionForExperienceMatch(session) {
  const node = latestToolResultNode(session, 'iterate_experience', findExperienceMatchInObject)
  if (node !== null) {
    const found = findExperienceMatchInObject(node)
    if (found) return normalizeExperienceMatchResult(found)
  }
  // Same deep-scan fallback as the quality-gate scanner (see above).
  const loose = findFirstInObject(session, isExperienceMatchResult)
  return loose ? normalizeExperienceMatchResult(loose) : null
}

/**
 * Normalize an `iterate_defense_events` result node into a JSON-safe object.
 * `record` results (single `event` + `counts`) fold into the same shape as
 * `list`/`counts` so the F10 panel has one rendering path.
 *
 * @param {Record<string, unknown> | null | undefined} raw
 * @returns {Record<string, unknown>}
 */
export function normalizeDefenseEventsResult(raw) {
  const src = raw && typeof raw === 'object'
    ? /** @type {Record<string, unknown>} */ (raw)
    : {}
  const asNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const asStr = (v) => (typeof v === 'string' ? v : '')
  const countsRaw = safeGet(src, 'counts') && typeof safeGet(src, 'counts') === 'object'
    ? /** @type {Record<string, unknown>} */ (safeGet(src, 'counts'))
    : {}
  const counts = /** @type {Record<string, number>} */ ({})
  for (const type of DEFENSE_EVENT_TYPES) {
    const n = safeGet(countsRaw, type)
    counts[type] = typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0
  }
  const event = safeGet(src, 'event')
  const rawEvents = Array.isArray(safeGet(src, 'events'))
    ? /** @type {unknown[]} */ (safeGet(src, 'events'))
    : (event && typeof event === 'object' ? [event] : [])
  return {
    operation: asStr(safeGet(src, 'operation')),
    count: asNum(safeGet(src, 'count')),
    language: asStr(safeGet(src, 'language')),
    counts,
    events: rawEvents.map((e) => {
      const rec = /** @type {Record<string, unknown>} */ (e && typeof e === 'object' ? e : {})
      return {
        id: asStr(safeGet(rec, 'id')),
        timestamp: asStr(safeGet(rec, 'timestamp')),
        round: asNum(safeGet(rec, 'round')),
        type: asStr(safeGet(rec, 'type')),
        description: asStr(safeGet(rec, 'description')),
        defense: asStr(safeGet(rec, 'defense')),
        outcome: asStr(safeGet(rec, 'outcome')),
        file: asStr(safeGet(rec, 'file')) || null,
        line: asNum(safeGet(rec, 'line')) || null,
        severity: asStr(safeGet(rec, 'severity')),
      }
    }),
  }
}

/**
 * Scan a session snapshot for the latest `iterate_defense_events` result and
 * return its normalized values (or null when the session has none).
 *
 * @param {unknown} session
 * @returns {Record<string, unknown> | null}
 */
export function scanSessionForDefenseEvents(session) {
  const node = latestToolResultNode(session, 'iterate_defense_events', findDefenseResultInObject)
  if (node !== null) {
    const found = findDefenseResultInObject(node)
    if (found) return normalizeDefenseEventsResult(found)
  }
  // Same deep-scan fallback as the quality-gate scanner (see above).
  const loose = findFirstInObject(session, isDefenseEventsResult)
  return loose ? normalizeDefenseEventsResult(loose) : null
}

// ─── Preflight readiness report detection ────────────────────────────────────

/**
 * Check whether `obj` is an `iterate_preflight` report.
 *
 * Discriminator: a boolean `ready`, an array `checks`, and a numeric
 * `blocking`/`warnings` counter. The `ok:false` error shape (empty checks)
 * still matches so the panel can render the failure instead of claiming
 * "not pulled yet".
 *
 * @param {unknown} obj
 * @returns {boolean}
 */
export function isPreflightReport(obj) {
  if (!obj || typeof obj !== 'object') return false
  const o = /** @type {Record<string, unknown>} */ (obj)
  const ready = safeGet(o, 'ready')
  const checks = safeGet(o, 'checks')
  const blocking = safeGet(o, 'blocking')
  const warnings = safeGet(o, 'warnings')
  return (
    typeof ready === 'boolean' &&
    Array.isArray(checks) &&
    (typeof blocking === 'number' || typeof warnings === 'number')
  )
}

/** Deep-find the first `iterate_preflight` report node inside `obj`. */
function findPreflightReportInObject(obj) {
  return findFirstInObject(obj, (o) => isPreflightReport(o))
}

/**
 * Normalize an `iterate_preflight` report into a JSON-safe object.
 *
 * @param {Record<string, unknown> | null | undefined} raw
 * @returns {Record<string, unknown>}
 */
export function normalizePreflightReport(raw) {
  const src = raw && typeof raw === 'object'
    ? /** @type {Record<string, unknown>} */ (raw)
    : {}
  const asNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const asStr = (v) => (typeof v === 'string' ? v : '')
  const checks = Array.isArray(safeGet(src, 'checks')) ? safeGet(src, 'checks') : []
  return {
    ok: safeGet(src, 'ok') !== false,
    ready: safeGet(src, 'ready') === true,
    blocking: asNum(safeGet(src, 'blocking')),
    warnings: asNum(safeGet(src, 'warnings')),
    error: asStr(safeGet(src, 'error')) || null,
    checks: (/** @type {unknown[]} */ (checks)).map((c) => {
      const rec = /** @type {Record<string, unknown>} */ (c && typeof c === 'object' ? c : {})
      const status = safeGet(rec, 'status')
      const detail = safeGet(rec, 'detail')
      return {
        id: asStr(safeGet(rec, 'id')),
        status: status === 'pass' || status === 'warn' || status === 'fail' ? status : 'warn',
        detail: detail && typeof detail === 'object' ? detail : {},
      }
    }),
  }
}

/**
 * Scan a session snapshot for the latest `iterate_preflight` result and return
 * its normalized report (or null).
 *
 * @param {unknown} session
 * @returns {Record<string, unknown> | null}
 */
export function scanSessionForPreflight(session) {
  const node = latestToolResultNode(session, 'iterate_preflight', findPreflightReportInObject)
  if (node !== null) {
    const found = findPreflightReportInObject(node)
    if (found) return normalizePreflightReport(found)
  }
  // Same deep-scan fallback as the quality-gate scanner (see above).
  const loose = findFirstInObject(session, isPreflightReport)
  return loose ? normalizePreflightReport(loose) : null
}

// ─── Cross-session trend detection (F12) ─────────────────────────────────────

/** Operations the `iterate_trend` tool accepts (must match the tool schema). */
const TREND_OPERATIONS = ['list', 'record', 'remove', 'clear']

/**
 * Check whether `obj` is a computed trend summary (`iterate-trend/1`).
 * Discriminator: a `runs` array plus either the schema marker or a numeric
 * `count` — enough to distinguish it from a transcript (which also has arrays)
 * without trusting any derived field.
 *
 * @param {unknown} obj
 * @returns {boolean}
 */
export function isTrendSummary(obj) {
  if (!obj || typeof obj !== 'object') return false
  const o = /** @type {Record<string, unknown>} */ (obj)
  return (
    Array.isArray(safeGet(o, 'runs')) &&
    (safeGet(o, 'schema') === 'iterate-trend/1' || typeof safeGet(o, 'count') === 'number')
  )
}

/**
 * Check whether `obj` is an `iterate_trend` tool result wrapper
 * (`{operation, count, summary, markdown}`).
 *
 * @param {unknown} obj
 * @returns {boolean}
 */
export function isTrendResult(obj) {
  if (!obj || typeof obj !== 'object') return false
  const o = /** @type {Record<string, unknown>} */ (obj)
  const op = safeGet(o, 'operation')
  if (typeof op !== 'string' || TREND_OPERATIONS.indexOf(op) < 0) return false
  const summary = safeGet(o, 'summary')
  if (summary && typeof summary === 'object') return true
  return typeof safeGet(o, 'markdown') === 'string' || typeof safeGet(o, 'error') === 'string'
}

/** Deep-find the first trend summary or `iterate_trend` result inside `obj`. */
function findTrendInObject(obj) {
  return (
    findFirstInObject(obj, (o) => isTrendSummary(o)) ||
    findFirstInObject(obj, (o) => isTrendResult(o))
  )
}

/**
 * Extract the summary object from a raw summary, an `iterate_trend` tool
 * wrapper, or a string-encoded node. Returns the summary-shaped object
 * (possibly empty) or null when the node carries none. The client normalizes
 * the result through the shared trend model, so no derived field is trusted
 * here.
 *
 * @param {unknown} node
 * @returns {Record<string, unknown> | null}
 */
export function extractTrendSummary(node) {
  if (!node || typeof node !== 'object') return null
  const o = /** @type {Record<string, unknown>} */ (node)
  const summary = safeGet(o, 'summary')
  if (summary && typeof summary === 'object' && Array.isArray(safeGet(summary, 'runs'))) {
    return /** @type {Record<string, unknown>} */ (summary)
  }
  if (Array.isArray(safeGet(o, 'runs'))) return o
  return null
}

/**
 * Scan a session snapshot for the latest `iterate_trend` summary (or the
 * `trend` field embedded in a capture / report result). Returns the raw
 * summary object; the F12 panel normalizes it through `normalizeTrendSummary`
 * so the render can never disagree with the tool.
 *
 * @param {unknown} session
 * @returns {Record<string, unknown> | null}
 */
export function scanSessionForTrend(session) {
  const node = latestToolResultNode(session, 'iterate_trend', findTrendInObject)
  if (node !== null) {
    const found = findTrendInObject(node) ?? node
    const summary = extractTrendSummary(found)
    if (summary) return summary
  }
  // Fallback: a capture/report result embeds `trend`, or a restored snapshot
  // carries the summary directly.
  const loose = findTrendInObject(session)
  return loose ? extractTrendSummary(loose) : null
}

// ─── Run-summary / meta-review verdict detection ─────────────────────────────

/**
 * Check whether `obj` is an iterate dry-run run-summary object (the structured
 * object returned by the workflow at the end of a dry-run). It wraps the
 * ReviewReport and carries the meta-review verdict:
 *   { mode, goal, rounds, converged, ..., report, metaReview, finalReport }
 * The discriminator is `finalReport.verdict`, which only the meta-review
 * closing step produces ("approved" | "needs_revision"). This shape is distinct
 * from a ReviewReport (which has `convergence`/`findings`/`rounds`), so it never
 * collides with `isReviewReport`.
 *
 * @param {unknown} obj
 * @returns {obj is Record<string, unknown>}
 */
export function isRunSummary(obj) {
  if (!obj || typeof obj !== 'object') return false
  const o = /** @type {Record<string, unknown>} */ (obj)
  const final = safeGet(o, 'finalReport')
  return !!final &&
    typeof final === 'object' &&
    (safeGet(final, 'verdict') === 'approved' || safeGet(final, 'verdict') === 'needs_revision')
}

/**
 * Deep-scan an object tree for the first iterate run-summary (same traversal
 * semantics as `findReportInObject`, with circular-reference + depth guards).
 *
 * @param {unknown} obj
 * @param {Set<unknown>} [seen]
 * @param {number} [maxDepth=20]
 * @returns {Record<string, unknown> | null}
 */
export function findRunSummaryInObject(obj, seen, maxDepth = 20) {
  if (maxDepth <= 0) return null
  if (!obj || typeof obj !== 'object') return null

  const s = seen || new Set()
  if (s.has(obj)) return null
  s.add(obj)

  if (isRunSummary(obj)) return /** @type {Record<string, unknown>} */ (obj)

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findRunSummaryInObject(item, s, maxDepth - 1)
      if (found) return found
    }
    return null
  }

  const o = /** @type {Record<string, unknown>} */ (obj)
  for (const key of safeKeys(o)) {
    const val = safeGet(o, key)
    if (val && typeof val === 'object') {
      const found = findRunSummaryInObject(val, s, maxDepth - 1)
      if (found) return found
    }
  }

  return null
}

/**
 * Scan a session snapshot (or any object) for the latest iterate dry-run
 * run-summary that exposes a meta-review verdict. Prefers the most recent.
 *
 * @param {unknown} session
 * @returns {Record<string, unknown> | null}
 */
export function scanSessionForRunSummary(session) {
  if (!session || typeof session !== 'object') return null

  const s = /** @type {Record<string, unknown>} */ (session)

  // LATEST-first: walk chronological structures in reverse before the generic
  // deep find (which would return the FIRST match, i.e. the oldest run).
  // Common pattern: session.toolCalls[].result contains a run summary.
  const toolCalls = safeGet(s, 'toolCalls')
  if (Array.isArray(toolCalls)) {
    const calls = /** @type {Array<Record<string, unknown>>} */ (toolCalls)
    for (let i = calls.length - 1; i >= 0; i--) {
      const call = calls[i]
      if (!call) continue
      if (safeGet(call, 'tool') === 'workflow' || String(safeGet(call, 'tool') ?? '').endsWith('workflow')) {
        const found = findRunSummaryInObject(safeGet(call, 'result'), undefined, 24)
        if (found) return found
      }
    }
  }

  // Common pattern: assistant message content holding the workflow return.
  const messages = safeGet(s, 'messages')
  if (Array.isArray(messages)) {
    const msgs = /** @type {Array<Record<string, unknown>>} */ (messages)
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i]
      if (!msg) continue
      const found = findRunSummaryInObject(safeGet(msg, 'content'))
      if (found) return found
    }
  }

  return null
}

/**
 * Extract a compact, UI-friendly verdict from a run-summary object.
 * Returns null when the object is not a valid run-summary.
 *
 * @param {Record<string, unknown> | null | undefined} runSummary
 * @returns {{ verdict: 'approved' | 'needs_revision', reportIssues: number, checksRun: number, converged: boolean, totalRounds: number, totalFindings: number } | null}
 */
export function extractVerdict(runSummary) {
  if (!isRunSummary(runSummary)) return null
  const o = /** @type {Record<string, unknown>} */ (runSummary)
  const final = /** @type {Record<string, unknown>} */ (safeGet(o, 'finalReport'))
  const meta = safeGet(final, 'metaReview') && typeof safeGet(final, 'metaReview') === 'object'
    ? /** @type {Record<string, unknown>} */ (safeGet(final, 'metaReview'))
    : {}
  const issues = Array.isArray(safeGet(meta, 'issues')) ? safeGet(meta, 'issues') : []
  // `totalRounds` may be a bare number (dry-run returns `rounds`) or a count.
  const roundsVal = safeGet(o, 'rounds')
  const totalRounds = typeof roundsVal === 'number' ? roundsVal : (Array.isArray(roundsVal) ? roundsVal.length : 0)
  return {
    verdict: safeGet(final, 'verdict') === 'needs_revision' ? 'needs_revision' : 'approved',
    reportIssues: issues.length,
    checksRun: typeof safeGet(meta, 'checksRun') === 'number' ? safeGet(meta, 'checksRun') : 0,
    converged: safeGet(o, 'converged') === true,
    totalRounds,
    totalFindings: typeof safeGet(o, 'totalFindings') === 'number' ? safeGet(o, 'totalFindings') : 0,
  }
}

// ─── Normalization ───────────────────────────────────────────────────────────

/**
 * Normalize a ReviewReport, filling in missing optional fields with computed
 * defaults. Never mutates the input.
 *
 * @param {Record<string, unknown>} report
 * @returns {Record<string, unknown>}
 */
export function normalizeReport(report) {
  // Session/model text is arbitrary: `findings` / `rounds` may arrive as a
  // NON-ARRAY junk value ({} / string / number) — coerce at every ingestion
  // point so downstream map/iteration never throws `... is not iterable`.
  const convergence = /** @type {Record<string, unknown>} */ (report.convergence ?? {})
  const rounds = /** @type {Array<unknown>} */ (Array.isArray(report.rounds) ? report.rounds : [])
  const findings = /** @type {Array<Record<string, unknown>>} */ (Array.isArray(report.findings) ? report.findings : [])

  // Normalize convergence
  const totalRounds =
    typeof convergence.totalRounds === 'number'
      ? convergence.totalRounds
      : rounds.length

  // Why the run stopped: an explicit harness-provided reason always wins;
  // the derived fallback may only be stamped when the run is actually
  // FINISHED (flagged converged, or every budgeted round executed). An
  // in-progress run (rounds < totalRounds, not converged) must stay null —
  // stamping 'converged' mid-run would render a false finished badge.
  const explicitReason =
    typeof convergence.stoppedReason === 'string' && convergence.stoppedReason.trim()
      ? convergence.stoppedReason
      : null

  const normalizedConvergence = {
    totalRounds,
    findingsByRound: Array.isArray(convergence.findingsByRound)
      ? convergence.findingsByRound
      : rounds.map((r) => {
          const rr = /** @type {Record<string, unknown>} */ (r)
          return Array.isArray(rr?.findings) ? rr.findings.length : 0
        }),
    converged: convergence.converged === true,
    stoppedReason: explicitReason ??
      (convergence.converged === true
        ? 'converged'
        : rounds.length >= totalRounds
          ? 'max_rounds_reached'
          : null),
  }

  // Compute summary if missing. Always build a NEW object so the input's
  // summary (or any other field) is never mutated. `fixedCount` (normal mode
  // only) is carried through so the dashboard fix-count metric survives
  // normalization.
  let summary = report.summary
  if (!summary || typeof summary !== 'object') {
    summary = computeSummaryFromFindings(findings)
  } else {
    const s = /** @type {Record<string, unknown>} */ (summary)
    const computed = computeSummaryFromFindings(findings)
    summary = {
      totalFindings: typeof s.totalFindings === 'number' ? s.totalFindings : findings.length,
      critical: typeof s.critical === 'number' ? s.critical : computed.critical,
      high: typeof s.high === 'number' ? s.high : computed.high,
      medium: typeof s.medium === 'number' ? s.medium : computed.medium,
      low: typeof s.low === 'number' ? s.low : computed.low,
      byDimension: s.byDimension && typeof s.byDimension === 'object'
        ? s.byDimension
        : computed.byDimension,
      ...(typeof s.fixedCount === 'number' ? { fixedCount: s.fixedCount } : {}),
    }
  }

  return {
    mode: report.mode ?? 'dry-run',
    goal: report.goal ?? '',
    dimensions: Array.isArray(report.dimensions) ? report.dimensions : [],
    maxReviewRounds: report.maxReviewRounds ?? totalRounds,
    rounds,
    findings,
    convergence: normalizedConvergence,
    summary,
  }
}

/**
 * Compute summary stats from findings array.
 *
 * @param {Array<Record<string, unknown>>} findings
 * @returns {{ totalFindings: number, critical: number, high: number, medium: number, low: number, byDimension: Record<string, number> }}
 */
function computeSummaryFromFindings(findings) {
  // Coerce: a junk (non-array) findings value must degrade to "no findings",
  // not throw `... is not iterable` during React render.
  const list = Array.isArray(findings) ? findings : []
  const counts = { critical: 0, high: 0, medium: 0, low: 0 }
  // NULL-PROTOTYPE map: `dimension` comes from arbitrary review/model text, so
  // a finding tagged `__proto__` / `constructor` / `toString` must count as an
  // ordinary bucket instead of reading (or assigning through) the prototype
  // chain. `{} ` would make `byDimension['__proto__'] ?? 0` return
  // Object.prototype and produce garbage counts — mirrors review.ts, which
  // already creates its summary map with Object.create(null).
  /** @type {Record<string, number>} */
  const byDimension = Object.create(null)

  for (const f of list) {
    if (!f || typeof f !== 'object') continue
    const sev = String(f.severity ?? 'low')
    // OWN-property check: `'__proto__' in counts` is true via the prototype
    // chain, which would corrupt the tally with a non-number.
    if (Object.prototype.hasOwnProperty.call(counts, sev)) counts[sev]++
    const dim = String(f.dimension ?? 'unknown')
    byDimension[dim] = (byDimension[dim] ?? 0) + 1
  }

  return {
    totalFindings: list.length,
    critical: counts.critical,
    high: counts.high,
    medium: counts.medium,
    low: counts.low,
    byDimension,
  }
}

export { computeSummaryFromFindings }

// ─── Convergence helpers ─────────────────────────────────────────────────────

/**
 * Compute progress percentage (0-100) from a normalized report.
 *
 * @param {Record<string, unknown>} report
 * @returns {number}
 */
export function computeConvergenceProgress(report) {
  const convergence = /** @type {Record<string, unknown>} */ (report.convergence ?? {})
  const totalRounds = typeof convergence.totalRounds === 'number'
    ? convergence.totalRounds
    : 1
  const currentRounds = currentRoundNumber(report)
  // Guard against an empty report (totalRounds <= 0) producing NaN.
  if (!(totalRounds > 0)) return 0
  return Math.min(100, Math.round((currentRounds / totalRounds) * 100))
}

/**
 * The actual current round (1-indexed) carried by a report. Uses the highest
 * per-round `round` field: a normal-mode aggregate ships ONLY the live round
 * (`rounds: [{round: r, ...}]`), so `rounds.length` would be stuck at 1 while
 * the run is on round 3. Dry-run aggregates ship the cumulative list, where
 * the round numbers and the array length agree anyway.
 *
 * @param {Record<string, unknown>} report
 * @returns {number}
 */
export function currentRoundNumber(report) {
  // Coerce: `rounds` may be a non-array junk value in arbitrary session text —
  // `for...of {}` would throw `... is not iterable`.
  const rounds = /** @type {Array<Record<string, unknown>>} */ (Array.isArray(report.rounds) ? report.rounds : [])
  let max = 0
  for (const r of rounds) {
    if (!r || typeof r !== 'object') continue
    const n = Number(r.round)
    if (Number.isFinite(n) && n > max) max = n
  }
  // Fallback: no usable round numbers → array length (covers all-0 rounds).
  return rounds.length > 0 && max === 0 ? rounds.length : max
}

/**
 * Get the current round number (1-indexed) from a report.
 *
 * @param {Record<string, unknown>} report
 * @returns {number}
 */
export function getCurrentRound(report) {
  return currentRoundNumber(report)
}

/**
 * Get the total round count (max) from a report.
 *
 * @param {Record<string, unknown>} report
 * @returns {number}
 */
export function getTotalRounds(report) {
  const convergence = /** @type {Record<string, unknown>} */ (report.convergence ?? {})
  return typeof convergence.totalRounds === 'number'
    ? convergence.totalRounds
    : 1
}

// ─── Severity stats ──────────────────────────────────────────────────────────

/**
 * Count findings by severity. Returns an object with `critical`, `high`,
 * `medium`, `low` keys.
 *
 * @param {Record<string, unknown>} report
 * @returns {{ critical: number, high: number, medium: number, low: number }}
 */
export function severityStats(report) {
  // Coerce at the ingestion point: non-array `findings` degrades to [].
  const findings = /** @type {Array<Record<string, unknown>>} */ (Array.isArray(report.findings) ? report.findings : [])
  const counts = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const f of findings) {
    if (!f || typeof f !== 'object') continue
    const sev = String(f.severity ?? 'low')
    // OWN-property check: a junk severity of `__proto__`/`constructor` is not
    // a bucket and must not read through the prototype chain (`counts[sev]++`
    // would turn into NaN and try to reassign the prototype).
    if (Object.prototype.hasOwnProperty.call(counts, sev)) counts[sev]++
  }
  return counts
}

// ─── Dimension grouping ──────────────────────────────────────────────────────

/**
 * Group findings by dimension. Returns a Record<string, Array<finding>>.
 *
 * @param {Record<string, unknown>} report
 * @returns {Record<string, Array<Record<string, unknown>>>}
 */
export function groupByDimension(report) {
  // Coerce at the ingestion point: non-array `findings` degrades to [].
  const findings = /** @type {Array<Record<string, unknown>>} */ (Array.isArray(report.findings) ? report.findings : [])
  // NULL-PROTOTYPE buckets: `dimension` is arbitrary model text, so
  // `__proto__` would otherwise resolve to Object.prototype (truthy → skip the
  // bucket assignment) and crash on `.push` — or worse, mutate the prototype.
  /** @type {Record<string, Array<Record<string, unknown>>>} */
  const groups = Object.create(null)
  for (const f of findings) {
    if (!f || typeof f !== 'object') continue
    const dim = String(f.dimension ?? 'unknown')
    if (!Object.prototype.hasOwnProperty.call(groups, dim)) groups[dim] = []
    groups[dim].push(f)
  }
  return groups
}

// ─── Triage state ────────────────────────────────────────────────────────────

/** Triage verdict values */
export const TRIAGE_VERDICTS = /** @type {const} */ (['keep', 'skip', 'ignore'])

/**
 * Build initial triage state for a report. Each finding gets a default verdict
 * of 'keep'. Returns a Map where key = finding index (string), value = verdict.
 *
 * @param {Record<string, unknown>} report
 * @returns {Record<string, 'keep' | 'skip' | 'ignore'>}
 */
export function buildTriageState(report) {
  // Coerce: non-array `findings` ({} / string) must not fabricate keys.
  const findings = /** @type {Array<unknown>} */ (Array.isArray(report.findings) ? report.findings : [])
  /** @type {Record<string, 'keep' | 'skip' | 'ignore'>} */
  const state = {}
  for (let i = 0; i < findings.length; i++) {
    state[String(i)] = 'keep'
  }
  return state
}

// ─── Report hashing (for localStorage key) ────────────────────────────────────

/**
 * Create a deterministic hash string from a report's key fields.
 * Used as localStorage key for persisting triage verdicts.
 *
 * @param {Record<string, unknown>} report
 * @returns {string}
 */
export function hashReport(report) {
  // Coerce: non-array `findings` degrades to [] instead of throwing on the
  // `for...of` below.
  const findings = /** @type {Array<Record<string, unknown>>} */ (Array.isArray(report.findings) ? report.findings : [])
  // FNV-1a over EVERY finding (file|line|dimension|summary) so two different
  // reports never share a verdict store, while re-running the identical review
  // restores the same verdicts.
  let h = 0x811c9dc5
  const mix = (s) => {
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i)
      h = Math.imul(h, 0x01000193) >>> 0
    }
  }
  mix(`${String(report.mode ?? '')}|`)
  for (const f of findings) {
    if (!f || typeof f !== 'object') continue
    mix(`${String(f.file ?? '')}|${typeof f.line === 'number' ? f.line : 0}|${String(f.dimension ?? '')}|${String(f.summary ?? '')}\n`)
  }
  return `iterate-triage-${h.toString(36)}`
}

// ─── Known-intentional YAML builder ──────────────────────────────────────────

/**
 * Convert triage entries with verdict 'ignore' to a YAML-compatible text
 * snippet for known_intentional entries.
 *
 * @param {Array<{ file: string, line?: number, dimension: string, reason: string }>} entries
 * @returns {string}
 */
export function toKnownIntentionalYaml(entries) {
  if (!entries || entries.length === 0) return ''

  const lines = ['known_intentional:']
  for (const e of entries) {
    lines.push(`  - file: ${JSON.stringify(e.file)}`)
    if (e.line !== undefined && e.line > 0) {
      lines.push(`    line: ${e.line}`)
    }
    lines.push(`    dimension: ${JSON.stringify(e.dimension)}`)
    lines.push(`    reason: ${JSON.stringify(e.reason)}`)
  }
  return lines.join('\n')
}

/**
 * Build a text instruction that the user can paste to the model to trigger
 * `iterate_triage` tool call. Works even if the user hasn't yet configured
 * an `iterate_triage` tool — the instruction tells the model what to do.
 *
 * @param {Array<{ file: string, line?: number, dimension: string, reason: string }>} entries
 * @returns {string}
 */
export function buildApplyInstruction(entries) {
  if (!entries || entries.length === 0) return ''

  const payload = JSON.stringify(
    {
      operation: 'apply',
      entries: entries.map((e) => ({
        file: e.file,
        ...(e.line !== undefined ? { line: e.line } : {}),
        dimension: e.dimension,
        reason: e.reason,
      })),
    },
    null,
    2,
  )

  return (
    `请调用 \`iterate_triage\` 应用下面的 known_intentional 条目（粘贴后由模型调用 ` +
    `\`iterate_triage\` 的 \`operation: "apply"\` 写入配置：自动去重、写入前备份、失败自动回滚）：\n\n` +
    `\`\`\`json\n${payload}\n\`\`\`\n\n` +
    `写入完成后请复制面板的「回读已写入条目」指令（\`iterate_triage\` \`operation: "list"\`）核对结果。`
  )
}

/**
 * Copy-back instruction for the triage write-back loop: after an `apply`, the
 * user needs the stored entries echoed back so the panel's "待写回" count has a
 * confirmation step (copy → apply → read back).
 *
 * @returns {string}
 */
export function buildTriageReadbackInstruction() {
  return (
    '请调用 `iterate_triage` 回读当前已写入配置的 known_intentional 条目，' +
    '并把每条的 file / line / dimension / reason 原样列出来供我核对：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'list' }, null, 2)}\n` +
    '```'
  )
}

/**
 * Build a text instruction to UN-mark (remove) known-intentional entries.
 *
 * Mirrors {@link buildApplyInstruction} so a mis-triaged verdict can be
 * undone with the exact same keys (`file|dimension|line`); `reason` is
 * intentionally omitted from the payload because it is not part of the
 * identity. The instruction points at `iterate_triage` `operation:"remove"`,
 * which backs up the config and rolls back on a failed write.
 *
 * @param {Array<{ file: string, line?: number, dimension: string }>} entries
 * @returns {string}
 */
export function buildRemoveInstruction(entries) {
  if (!entries || entries.length === 0) return ''

  const payload = JSON.stringify(
    {
      operation: 'remove',
      entries: entries.map((e) => ({
        file: e.file,
        ...(e.line !== undefined ? { line: e.line } : {}),
        dimension: e.dimension,
      })),
    },
    null,
    2,
  )

  return (
    `请调用 \`iterate_triage\` 撤销下面的 known_intentional 条目（粘贴后由模型调用 ` +
    `\`iterate_triage\` 的 \`operation: "remove"\` 从配置删除：仅按 file / dimension / line 匹配，` +
    `写入前备份、失败自动回滚）：\n\n` +
    `\`\`\`json\n${payload}\n\`\`\`\n\n` +
    `撤销完成后请复制面板的「回读已写入条目」指令（\`iterate_triage\` \`operation: "list"\`）核对结果。`
  )
}

/**
 * Build a text instruction to reset the whole known_intentional list.
 * Points at `iterate_triage` `operation:"clear"` (backup + rollback included).
 *
 * @returns {string}
 */
export function buildClearInstruction() {
  return (
    '请调用 `iterate_triage` 清空当前配置里全部 known_intentional 条目' +
    '（`operation: "clear"`，仅清空该列表，配置其余字段不动；写入前备份、失败自动回滚），' +
    '完成后用 `iterate_triage` `operation: "list"` 核对列表已为空：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'clear' }, null, 2)}\n` +
    '```'
  )
}

/**
 * Collect ignored entries from triage state + findings, returning the
 * structured data ready for `iterate_triage` tool call.
 *
 * @param {Record<string, 'keep' | 'skip' | 'ignore'>} triageState
 * @param {Array<Record<string, unknown>>} findings
 * @returns {Array<{ file: string, line?: number, dimension: string, reason: string }>}
 */
export function collectIgnoredEntries(triageState, findings) {
  // Coerce: a non-array findings value must never index string characters.
  const list = Array.isArray(findings) ? findings : []
  const entries = []
  for (const [idx, verdict] of Object.entries(triageState)) {
    if (verdict !== 'ignore') continue
    const finding = list[Number(idx)]
    if (!finding) continue
    entries.push({
      file: String(finding.file ?? ''),
      ...(typeof finding.line === 'number' && finding.line > 0
        ? { line: finding.line }
        : {}),
      dimension: String(finding.dimension ?? ''),
      reason: String(finding.summary ?? ''),
    })
  }
  return entries
}

/**
 * Build a paste-able Markdown triage report containing EVERY finding and its
 * verdict (keep / skip / ignore). Exporting the full decision set matters:
 * previously only `a` (ignore) verdicts had a write-back path while `n` (skip)
 * existed solely in localStorage and vanished on refresh.
 *
 * Pure and defensive: malformed findings/state never throw; invalid verdict
 * values fall back to `keep` (the triage default). Returns '' when there are
 * no findings so callers can disable the action.
 *
 * @param {Record<string, 'keep' | 'skip' | 'ignore'> | null | undefined} triageState
 * @param {Array<Record<string, unknown>>} findings
 * @param {'zh' | 'en'} [lang]
 * @returns {string}
 */
export function buildTriageExport(triageState, findings, lang = 'zh') {
  const list = Array.isArray(findings) ? findings : []
  if (list.length === 0) return ''
  const state = triageState && typeof triageState === 'object' && !Array.isArray(triageState)
    ? triageState
    : {}
  const en = lang === 'en'
  const labels = en
    ? { keep: 'fix', skip: 'skip', ignore: 'known intentional' }
    : { keep: '修复', skip: '跳过', ignore: '已知有意' }
  const counts = { keep: 0, skip: 0, ignore: 0 }
  const escapeCell = (value) =>
    String(value ?? '').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim()
  const rows = []
  for (let i = 0; i < list.length; i++) {
    const raw = list[i]
    const finding = raw && typeof raw === 'object' ? raw : {}
    const rawVerdict = state[String(i)]
    const verdict = TRIAGE_VERDICTS.includes(rawVerdict) ? rawVerdict : 'keep'
    counts[verdict]++
    const file = String(finding.file ?? '').trim() || '?'
    const line = typeof finding.line === 'number' && finding.line > 0 ? `:${finding.line}` : ''
    const dimension = String(finding.dimension ?? '').trim() || '—'
    const severity = String(finding.severity ?? '').trim() || 'low'
    const summary = escapeCell(finding.summary ?? '') || '—'
    rows.push(
      `| ${i + 1} | ${labels[verdict]} (${verdict}) | ${escapeCell(`${file}${line}`)} | ${escapeCell(dimension)} | ${escapeCell(severity)} | ${summary} |`,
    )
  }
  const header = en
    ? [
        '# Triage report',
        '',
        `Total ${list.length}: fix (keep) ${counts.keep} · skip (skip) ${counts.skip} · known intentional (ignore) ${counts.ignore}`,
        '',
        '| # | Verdict | File | Dimension | Severity | Summary |',
        '| --- | --- | --- | --- | --- | --- |',
      ]
    : [
        '# 分诊报告',
        '',
        `共 ${list.length} 项：修复 (keep) ${counts.keep} · 跳过 (skip) ${counts.skip} · 已知有意 (ignore) ${counts.ignore}`,
        '',
        '| # | 判定 | 文件 | 维度 | 严重度 | 摘要 |',
        '| --- | --- | --- | --- | --- | --- |',
      ]
  return [...header, ...rows].join('\n')
}

// ─── Paste-able instruction payloads (copy-to-command contract) ─────────────
//
// The browser client cannot call harness tools, so every action button copies
// a text the user pastes back into the session. These builders are the SINGLE
// source of truth for those payloads (src/client/index.ts imports them), and
// every payload is written against the real parameter schema declared in
// src/tools/*.ts so test/parse.test.ts can assert field alignment.

/** Placeholder the model must replace with the NEW full file content. */
const CONTENT_PLACEHOLDER = '<由模型填写：修复后的完整文件内容>'
/** Placeholder the model must replace with the current iteration round. */
const ROUND_PLACEHOLDER = '<由模型填写：当前迭代轮次（≥1 的整数）>'

/**
 * Startup instructions copied by the empty-dashboard CTA.
 *
 * dsh exposes NO command / slash-command registration surface to plugins: the
 * cordis Context services are `tools`, `systemPrompt`, `sessions`, `jobs`,
 * `agents`, `llm`, `sandbox`, `sandboxPolicy`, `approval`, `sessionProjections`
 * and `ptcRuntime` — there is no `ctx.command` / prompt-command registry, and
 * `cordis.patch.yml` only inserts the bundle. So `/iterate` never existed as a
 * command; the CTA instead copies natural-language instructions that the model
 * resolves through the `workflow` tool exactly as the skill prompt teaches
 * ("When the user asks to review or iterate on the project … run an iterate
 * workflow by calling the `workflow` tool", mode normal / dry-run).
 *
 * @type {string}
 */
export const START_INSTRUCTION_FULL =
  '开始一次完整迭代（审查 → 修复 → 验证 → 复盘）：请调用 `workflow` 工具运行 iterate 工作流，' +
  'mode: "normal"，按系统提示的 Iterate Workflow 执行 plan → 多线程并行评审 → 分诊 → 原子修复 → 每轮验证 → 循环直至收敛或达到 max_rounds → 终报并 `iterate_transcript` capture。' +
  '开跑前先 `iterate_config({operation:"read"})` 检查 validation.commands：若为空，先停下来提示我用 `iterate_config` 写入验证命令，否则本轮迭代不受任何测试保护。'

/**
 * Dry-run (review-only) startup instruction — mirrors the skill prompt's
 * "review only / dry run / 不要改文件 → mode: dry-run" branch.
 *
 * @type {string}
 */
export const START_INSTRUCTION_REVIEW_ONLY =
  '开始一次仅评审（dry-run，不修改任何文件）：请调用 `workflow` 工具运行 iterate 工作流，' +
  'mode: "dry-run"，按系统提示的 Iterate Workflow 执行 plan → 多线程并行评审 → 分诊 → `iterate_review aggregate` / `meta-review` 终报并 `iterate_transcript` capture；' +
  '全程不要调用 `iterate_fix` / `iterate_rollback`。'

/** The registered startup instruction set the client CTA copies from. */
export const START_INSTRUCTIONS = {
  full: START_INSTRUCTION_FULL,
  reviewOnly: START_INSTRUCTION_REVIEW_ONLY,
}

/**
 * Scoped dry-run review instruction (right-click menu: file / directory).
 *
 * `iterate_review plan` has no per-call `scope` parameter, so a single-file or
 * single-directory review is expressed as a directed instruction the model
 * resolves through the `workflow` tool exactly like the full dry-run flow, but
 * with the review scope explicitly narrowed to the clicked subject. The user
 * never has to type the path themselves.
 *
 * @param {{ file?: string, line?: number, dir?: string }} scope
 * @returns {string} empty when no scope is given (defensive; never throw)
 */
export function buildScopedReviewInstruction(scope) {
  const hasFile = scope && typeof scope.file === 'string' && scope.file.length > 0
  const hasDir = !hasFile && scope && typeof scope.dir === 'string' && scope.dir.length > 0
  if (!hasFile && !hasDir) return ''
  const subject = hasFile
    ? `文件 \`${scope.file}\`${typeof scope.line === 'number' && scope.line > 0 ? `（第 ${scope.line} 行）` : ''}`
    : `目录 \`${scope.dir}\``
  return (
    `开始一次仅评审（dry-run，不修改任何文件），审查范围限定在${subject}：` +
    '请调用 `workflow` 工具运行 iterate 工作流，mode: "dry-run"，' +
    `按系统提示的 Iterate Workflow 执行 plan → 评审 → 分诊 → \`iterate_review aggregate\` / \`meta-review\` 终报并 \`iterate_transcript\` capture；` +
    `评审时把范围限定在${subject}，其余文件仅作上下文、不得给出修复。` +
    '全程不要调用 `iterate_fix` / `iterate_rollback`。'
  )
}

/** Normalize an arbitrary finding-ish node into the payload field set. */
function fixFindingPayload(finding) {
  const f = finding && typeof finding === 'object' ? finding : {}
  const file = String(f.file ?? '')
  return {
    file,
    ...(typeof f.line === 'number' && f.line > 0 ? { line: f.line } : {}),
    dimension: String(f.dimension ?? ''),
    severity: String(f.severity ?? ''),
    summary: String(f.summary ?? ''),
    ...(f.failure_scenario ? { failure_scenario: String(f.failure_scenario) } : {}),
    ...(f.suggested_fix ? { suggested_fix: String(f.suggested_fix) } : {}),
  }
}

/**
 * Staged `iterate_fix` instruction for ONE finding.
 *
 * The tool schema (`src/tools/fix.ts`) requires `file` / `content` / `finding`
 * / `round`; a raw JSON blob without `content` + `round` made the model guess
 * the two hardest values, so the payload now names every required field and
 * marks the two the model must fill in (`content` = the full NEW file, `round`
 * = the current round) instead of pretending to ship a complete call.
 *
 * @param {Record<string, unknown>} finding
 * @param {{ round?: number } | null} [opts] current round, when known by the UI
 * @returns {string}
 */
export function buildFixInstruction(finding, opts) {
  const payload = fixFindingPayload(finding)
  if (!payload.file) return ''
  const round = opts && Number.isInteger(opts.round) ? opts.round : null
  const call = {
    file: payload.file,
    content: CONTENT_PLACEHOLDER,
    finding: payload,
    round: round !== null ? round : ROUND_PLACEHOLDER,
  }
  return [
    '请修复下面这一个 finding。`iterate_fix` 一次只接受一个 finding，且 file / content / finding / round 四个参数全部必填：',
    `步骤 1：读取 \`${payload.file}\`，按 finding 生成修复后的【完整文件内容】（content 占位必须换成真实文件内容）。`,
    `步骤 2：调用 \`iterate_fix\`，把 content 与 round 填成真实值${round !== null ? `（本轮 round = ${round}）` : ''}：`,
    '```json',
    JSON.stringify(call, null, 2),
    '```',
    '需要超过 atomic 行数上限时，另加 "force": true。',
  ].join('\n')
}

/**
 * Batch assign instruction: N findings, but `iterate_fix` has NO array
 * parameter — the payload says so explicitly ("一次一个").
 *
 * @param {Array<Record<string, unknown>>} findings
 * @returns {string}
 */
export function buildAssignFixesInstruction(findings) {
  const list = (Array.isArray(findings) ? findings : [])
    .filter((f) => f && typeof f === 'object')
  if (list.length === 0) return ''
  const payload = list.map((f) => fixFindingPayload(f)).filter((p) => p.file)
  if (payload.length === 0) return ''
  return [
    `请修复下面这 ${payload.length} 个 findings。注意：\`iterate_fix\` 每次只处理【一个】finding（没有数组入参），请逐个调用 iterate_fix——一次一个 finding，处理完一个再发起下一个，绝不要把整批数组当作参数传入。`,
    '每个 finding 都走同样的两步：① 读取文件生成修复后的完整 content；② 调用 iterate_fix（file / content / finding / round 必填，content 与 round 由你填写）。',
    '待修复清单：',
    '```json',
    JSON.stringify(payload, null, 2),
    '```',
  ].join('\n')
}

/**
 * Architectural-fix approval instruction: `force: true` exists on the tool,
 * but the four required fields still apply — the old text implied a lone
 * `force` flag was enough.
 *
 * @param {Array<Record<string, unknown>>} [findings] optional scoped findings
 * @returns {string}
 */
export function buildArchitecturalFixInstruction(findings) {
  const list = (Array.isArray(findings) ? findings : []).filter((f) => f && typeof f === 'object')
  const lines = [
    '请批准并执行架构型修复（允许超过 atomic 行数上限）：对每个架构型 finding 逐个调用 `iterate_fix`，一次一个 finding，并显式设置 `"force": true`；',
    'file / content / finding / round 四个必填参数一个都不能少（content = 修复后的完整文件内容，round = 当前迭代轮次，两者由你填写）。',
  ]
  if (list.length > 0) {
    lines.push('本项目剩余架构型 finding：', '```json', JSON.stringify(list.map((f) => fixFindingPayload(f)), null, 2), '```')
  }
  return lines.join('\n')
}

/**
 * `iterate_checkpoint` resume payload. The tool's `mode` / `round` /
 * `maxRounds` / `fixedCount` are SAVE-only inputs; `resume` takes nothing but
 * `operation`, and `maxRounds: null` was an invalid-integer field.
 *
 * @returns {string}
 */
export function buildCheckpointResumeInstruction() {
  return (
    '请调用 `iterate_checkpoint` 从断点恢复迭代（加载断点并把 resumeCount +1）：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'resume' }, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_checkpoint` clear payload (stale checkpoint reset).
 *
 * @returns {string}
 */
export function buildCheckpointClearInstruction() {
  return (
    '请调用 `iterate_checkpoint` 清除当前断点：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'clear' }, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_quality_gate` query instruction with explicit JSON args — the old
 * plain-prose version had no `operation` and occasionally lost the enum.
 *
 * @returns {string}
 */
export function buildQualityGateQueryInstruction() {
  return (
    '请调用 `iterate_quality_gate` 查询当前质量门禁状态（读取磁盘上持久化的证书）：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'read' }, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_quality_gate` clear payload (reset a stale FAIL certificate).
 *
 * @returns {string}
 */
export function buildQualityGateClearInstruction() {
  return (
    '请调用 `iterate_quality_gate` 清除当前质量门禁证书：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'clear' }, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_quality_gate` compute payload — the one-click "recompute the gate
 * from THIS session" builder.
 *
 * The gate's `compute` operation needs a hand-shaped payload
 * (`dimensions` / `findings` / `validationResults` / `findingsByRound` /
 * `fixedByDimension`) that a human cannot reliably type by hand — especially
 * the per-dimension per-round convergence series. This builder turns the
 * observatory's manifest (already normalized into the session stream) into
 * that payload, so the model applies the exact data the user is looking at.
 *
 * Every field is optional and only included when non-empty (an empty findings
 * list is still a legal `compute` — it yields a `pending` certificate, never
 * a fabricated FAIL — so a caller may still emit a bare `{ operation }`).
 * The returned text is a paste-able natural-language instruction, mirroring
 * the rest of the panel's copy-to-command payloads.
 *
 * @param {{
 *   dimensions?: string[],
 *   findings?: Array<{ dimension: string, severity: string, file: string, line?: number }>,
 *   validationResults?: Array<{ command: string, exitCode: number }>,
 *   findingsByRound?: Record<string, number[]>,
 *   fixedByDimension?: Record<string, number>,
 * } | null | undefined} input
 * @returns {string}
 */
export function buildQualityGateComputeInstruction(input) {
  const src = input && typeof input === 'object' ? input : {}
  const cleanStr = (v) => typeof v === 'string' && v.length > 0
  const dimensions = Array.isArray(src.dimensions)
    ? src.dimensions.filter((d) => typeof d === 'string' && d.length > 0)
    : []
  const findings = Array.isArray(src.findings)
    ? src.findings.filter((f) => f && typeof f === 'object' && cleanStr(f.dimension) && cleanStr(f.file))
        .map((f) => ({
          dimension: f.dimension,
          severity: typeof f.severity === 'string' && f.severity ? f.severity : 'medium',
          file: f.file,
          ...(typeof f.line === 'number' && Number.isFinite(f.line) && f.line > 0 ? { line: f.line } : {}),
        }))
    : []
  const validationResults = Array.isArray(src.validationResults)
    ? src.validationResults
        .filter((v) => v && typeof v === 'object' && cleanStr(v.command) && typeof v.exitCode === 'number' && Number.isFinite(v.exitCode))
        .map((v) => ({ command: v.command, exitCode: v.exitCode }))
    : []
  const findingsByRound = {}
  if (src.findingsByRound && typeof src.findingsByRound === 'object' && !Array.isArray(src.findingsByRound)) {
    for (const [dim, series] of Object.entries(src.findingsByRound)) {
      const clean = Array.isArray(series)
        ? series.filter((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
        : []
      if (clean.length > 0) findingsByRound[dim] = clean
    }
  }
  const fixedByDimension = {}
  if (src.fixedByDimension && typeof src.fixedByDimension === 'object' && !Array.isArray(src.fixedByDimension)) {
    for (const [dim, n] of Object.entries(src.fixedByDimension)) {
      if (typeof n === 'number' && Number.isFinite(n) && n >= 0) fixedByDimension[dim] = n
    }
  }
  const payload = { operation: 'compute' }
  if (dimensions.length > 0) payload.dimensions = dimensions
  if (findings.length > 0) payload.findings = findings
  if (validationResults.length > 0) payload.validationResults = validationResults
  if (Object.keys(findingsByRound).length > 0) payload.findingsByRound = findingsByRound
  if (Object.keys(fixedByDimension).length > 0) payload.fixedByDimension = fixedByDimension
  return (
    '请调用 `iterate_quality_gate` 重算质量门禁证书（从当前会话推导维度/发现/验证结果并持久化）：\n\n' +
    '```json\n' +
    `${JSON.stringify(payload, null, 2)}\n` +
    '```'
  )
}

/**
 * Reduce a normalized transcript manifest (+ the session-scanned quality gate)
 * into the `iterate_quality_gate compute` input. Pure: reads only the fields
 * the observatory already renders, so the one-click recompute can never
 * disagree with what the user is looking at.
 *
 * @param {Record<string, unknown> | null | undefined} manifest normalized transcript
 * @param {{ dimensions?: Array<{ dimension?: string }> } | null | undefined} qualityGate
 * @returns {{
 *   dimensions: string[],
 *   findings: Array<{ dimension: string, severity: string, file: string, line?: number }>,
 *   validationResults: Array<{ command: string, exitCode: number }>,
 *   findingsByRound: Record<string, number[]>,
 *   fixedByDimension: Record<string, number>,
 * }}
 */
export function deriveQualityGateComputeInput(manifest, qualityGate) {
  const m = manifest && typeof manifest === 'object' ? manifest : {}
  const asArray = (v) => (Array.isArray(v) ? v : [])

  // dimensions: union of every thread dimension across rounds, falling back
  // to the already-computed gate's dimension names (a dry-run with no threads
  // but a previous certificate still recomputes with the same gated set).
  const dims = []
  for (const r of asArray(m.rounds)) {
    for (const t of asArray(r && r.threads)) {
      const d = t && typeof t.dimension === 'string' ? t.dimension : ''
      if (d && !dims.includes(d)) dims.push(d)
    }
  }
  if (dims.length === 0 && qualityGate && Array.isArray(qualityGate.dimensions)) {
    for (const d of qualityGate.dimensions) {
      const name = d && typeof d.dimension === 'string' ? d.dimension : ''
      if (name && !dims.includes(name)) dims.push(name)
    }
  }

  const findings = []
  for (const f of asArray(m.findings)) {
    if (!f || typeof f !== 'object') continue
    if (typeof f.dimension !== 'string' || !f.dimension) continue
    if (typeof f.file !== 'string' || !f.file) continue
    findings.push({
      dimension: f.dimension,
      severity: typeof f.severity === 'string' && f.severity ? f.severity : 'medium',
      file: f.file,
      ...(typeof f.line === 'number' && Number.isFinite(f.line) && f.line > 0 ? { line: f.line } : {}),
    })
  }

  const validationResults = []
  for (const v of asArray(m.validations)) {
    if (!v || typeof v !== 'object') continue
    if (typeof v.command !== 'string' || !v.command) continue
    if (typeof v.exitCode !== 'number' || !Number.isFinite(v.exitCode)) continue
    validationResults.push({ command: v.command, exitCode: v.exitCode })
  }

  // findingsByRound: per dimension, per review round, the number of findings
  // raised that round — a true convergence series (latest last), padded to the
  // round count so the gate's convergenceRate measures the actual first→last
  // shrink even when a dimension is absent from a round's threads (0).
  const rounds = asArray(m.rounds)
  const allDims = dims.slice()
  for (const r of rounds) {
    for (const t of asArray(r && r.threads)) {
      const d = t && typeof t.dimension === 'string' ? t.dimension : ''
      if (d && !allDims.includes(d)) allDims.push(d)
    }
  }
  const byRound = {}
  for (const d of allDims) {
    byRound[d] = []
  }
  for (const r of rounds) {
    for (const d of allDims) {
      let n = 0
      for (const t of asArray(r && r.threads)) {
        if (!t || t.dimension !== d) continue
        for (const f of asArray(t && t.findings)) {
          if (f && typeof f === 'object' && typeof f.dimension === 'string' && f.dimension === d) n += 1
        }
      }
      byRound[d].push(n)
    }
  }

  // fixedByDimension: attribute successful fixes to a dimension by matching
  // the fixed file (and line, when both sides carry one) to a finding. A fix
  // with no match is left unattributed — the field is optional and a gate
  // recompute stays correct without it.
  const fixedByDimension = {}
  const findingsIndex = findings
  for (const fx of asArray(m.fixes)) {
    if (!fx || typeof fx !== 'object' || fx.success !== true) continue
    const file = typeof fx.file === 'string' ? fx.file : ''
    if (!file) continue
    let dim = ''
    for (const f of findingsIndex) {
      if (f.file !== file) continue
      if (typeof f.line === 'number' && typeof fx.line === 'number' && f.line !== fx.line) continue
      dim = f.dimension
      break
    }
    if (!dim) continue
    fixedByDimension[dim] = (fixedByDimension[dim] || 0) + 1
  }

  return {
    dimensions: dims,
    findings,
    validationResults,
    findingsByRound: byRound,
    fixedByDimension,
  }
}

/**
 * `iterate_preflight` readiness-check payload (runs the pre-run checklist).
 *
 * @returns {string}
 */
export function buildPreflightInstruction() {
  return (
    '请调用 `iterate_preflight` 运行开跑前预检（只读：校验 validation.commands、git、脏工作区、' +
    '陈旧质量门禁与中断断点）：\n\n' +
    '```json\n' +
    `${JSON.stringify({}, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_config` write instruction that installs the validation commands the
 * preflight panel detected. Copies the exact command set the user saw, so the
 * model applies it deterministically instead of re-detecting (and drifting).
 *
 * @param {string[]} commands
 * @returns {string}
 */
export function buildValidationApplyInstruction(commands) {
  const list = Array.isArray(commands)
    ? commands.filter((c) => typeof c === 'string' && c.length > 0)
    : []
  const payload = {
    operation: 'write',
    updates: { validation: { commands: { default: list } } },
  }
  return (
    '请调用 `iterate_config` 把检测到的验证命令写入 `validation.commands.default`（会先备份配置）：\n\n' +
    '```json\n' +
    `${JSON.stringify(payload, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_rollback` payload for one applied fix id.
 *
 * @param {string} id
 * @returns {string}
 */
export function buildRollbackInstruction(id) {
  return (
    '请调用 `iterate_rollback` 回滚以下修复：\n\n' +
    '```json\n' +
    `${JSON.stringify({ id: String(id || '') }, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_diff` instruction for one file (F4 legacy fixes that predate the
 * persisted diff). Defensive: an empty path yields a summary-mode call rather
 * than `{file:""}` (which the tool would treat as an error).
 *
 * @param {unknown} file
 * @returns {string}
 */
export function buildDiffInstruction(file) {
  const path = typeof file === 'string' ? file.trim() : ''
  const payload = path ? { file: path } : {}
  return (
    `请调用 \`iterate_diff\` 读取${path ? ` \`${path}\` ` : '所有已修复文件的'}差异，并把完整返回结果回显到会话里：\n\n` +
    '```json\n' +
    `${JSON.stringify(payload, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_experience` list instruction (F9 empty state + header button).
 *
 * @returns {string}
 */
export function buildExperienceListInstruction() {
  return (
    '请调用 `iterate_experience` 列出经验银行中的所有经验，并把完整返回结果回显到会话里：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'list' }, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_experience` match instruction (F9 header button): rank the bank
 * against the current review findings. Carries the findings as JSON so the
 * model calls `match` directly without re-deriving them. Non-array input is
 * treated as an empty list — the instruction is always valid JSON.
 *
 * @param {unknown} findings
 * @returns {string}
 */
export function buildExperienceMatchInstruction(findings) {
  const list = Array.isArray(findings) ? findings : []
  return (
    '请调用 `iterate_experience` 的 match 操作，把当前评审发现与经验银行中的历史经验逐条匹配（按相似度评分排序），并把完整返回结果回显到会话里：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'match', findings: list }, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_defense_events` list instruction (F10 empty state + header button).
 *
 * @returns {string}
 */
export function buildDefenseEventsListInstruction() {
  return (
    '请调用 `iterate_defense_events` 列出全部防御事件，并把完整返回结果回显到会话里：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'list' }, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_trend` list instruction (F12 empty state + header button). The
 * archive lives at `.iterate/runs.json` and is written automatically by
 * `iterate_transcript capture`; `list` reads it back with the newest 20 points.
 *
 * @returns {string}
 */
export function buildTrendListInstruction() {
  return (
    '请调用 `iterate_trend` 读取跨会话质量趋势（历史归档在 `.iterate/runs.json`，每个 dsh 会话一个点），并把完整返回结果回显到会话里：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'list', limit: 20 }, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_trend` record instruction (F12 header button) — archive the current
 * transcript + quality gate as one trend point (capture usually does this).
 *
 * @returns {string}
 */
export function buildTrendRecordInstruction() {
  return (
    '请调用 `iterate_trend` 把当前 transcript + 质量门禁归档为一个跨会话趋势点，并把返回结果回显到会话里：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'record' }, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_trend` clear instruction (F12 header button) — reset the archive.
 *
 * @returns {string}
 */
export function buildTrendClearInstruction() {
  return (
    '请调用 `iterate_trend` 清空跨会话趋势归档（不可撤销，必要时先导出 Markdown）：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'clear' }, null, 2)}\n` +
    '```'
  )
}

/**
 * `iterate_trend` remove instruction for one archived run identity. An empty
 * id degrades to a `list` call rather than `{operation:"remove",runId:""}`
 * (which the tool would reject as a missing id).
 *
 * @param {unknown} runId
 * @returns {string}
 */
export function buildTrendRemoveInstruction(runId) {
  const id = typeof runId === 'string' ? runId.trim() : ''
  const payload = id ? { operation: 'remove', runId: id } : { operation: 'list', limit: 20 }
  return (
    `请调用 \`iterate_trend\` 删除一条归档运行${id ? `（\`${id}\`）` : ''}，并把返回结果回显到会话里：\n\n` +
    '```json\n' +
    `${JSON.stringify(payload, null, 2)}\n` +
    '```'
  )
}

/**
 * Disk snapshot pull instruction (#4): the browser client has no filesystem
 * access, so the only way to fill the panels from `.iterate/` is to ask the
 * model to call the read-side tools and echo their FULL results back into the
 * session stream (which is exactly what the session scanners consume).
 *
 * @returns {string}
 */
export function buildDiskSnapshotInstruction() {
  const lines = [
    '请从磁盘拉取 iterate 快照：逐个调用下面的只读工具，并把每个工具的【完整返回结果】原样回显到会话里（不要只给摘要——插件面板靠这些回显填充）：',
  ]
  DISK_SNAPSHOT_SOURCES.forEach((s, i) => {
    lines.push(`${i + 1}. \`${s.tool}\`（${s.label}）：${JSON.stringify(s.args)}`)
  })
  lines.push('回显后，观测台实时流 / F2 跨轮对比 / F5 断点 / F8 质量门禁 / F9 经验银行 / F10 防御事件 / F12 跨会话趋势会自动读取这些结果。')
  return lines.join('\n')
}

/**
 * Read-side tools whose results fill the client panels, with the exact
 * argument objects their schemas accept (all operations are optional-input).
 * @type {Array<{ tool: string, args: Record<string, unknown>, label: string }>}
 */
export const DISK_SNAPSHOT_SOURCES = [
  { tool: 'iterate_status', args: {}, label: '运行状态汇总' },
  { tool: 'iterate_transcript', args: { operation: 'read' }, label: 'transcript 观测清单' },
  { tool: 'iterate_quality_gate', args: { operation: 'read' }, label: '质量门禁证书' },
  { tool: 'iterate_experience', args: { operation: 'list' }, label: '经验银行' },
  { tool: 'iterate_defense_events', args: { operation: 'list' }, label: '防御事件流' },
  { tool: 'iterate_trend', args: { operation: 'list', limit: 20 }, label: '跨会话质量趋势' },
  { tool: 'iterate_history', args: {}, label: '决策日志与修复注册表（跨轮/跨会话对比）' },
]

/**
 * Whether `toolName` has actually been called in this session snapshot — the
 * difference between "磁盘无数据" (we pulled it and it is empty) and "尚未拉取"
 * (we never asked the model to read it).
 *
 * @param {unknown} session
 * @param {string} toolName
 * @returns {boolean}
 */
export function toolCalledInSession(session, toolName) {
  if (!session || typeof session !== 'object' || typeof toolName !== 'string' || !toolName) return false
  const s = /** @type {Record<string, unknown>} */ (session)

  const toolCalls = safeGet(s, 'toolCalls')
  if (Array.isArray(toolCalls)) {
    for (const call of /** @type {unknown[]} */ (toolCalls)) {
      if (!call || typeof call !== 'object') continue
      const t = String(safeGet(/** @type {Record<string, unknown>} */ (call), 'tool') ?? '')
      if (t === toolName || t.endsWith(toolName)) return true
    }
  }

  const messages = safeGet(s, 'messages')
  if (Array.isArray(messages)) {
    for (const msg of /** @type {unknown[]} */ (messages)) {
      if (!msg || typeof msg !== 'object') continue
      const calls = safeGet(/** @type {Record<string, unknown>} */ (msg), 'tool_calls')
      if (!Array.isArray(calls)) continue
      for (const call of /** @type {unknown[]} */ (calls)) {
        if (!call || typeof call !== 'object') continue
        const c = /** @type {Record<string, unknown>} */ (call)
        const name = String(safeGet(c, 'name') ?? safeGet(c, 'tool') ?? '')
        if (name === toolName || name.endsWith(toolName)) return true
        const fn = safeGet(c, 'function')
        if (fn && typeof fn === 'object' && String(safeGet(/** @type {Record<string, unknown>} */ (fn), 'name') ?? '') === toolName) {
          return true
        }
      }
    }
  }
  return false
}

/**
 * Empty-state copy that separates the two very different "nothing here"
 * situations: the tool was never pulled from disk (call to action) vs. it was
 * pulled and the disk really has no data.
 *
 * @param {boolean} pulled whether the backing tool was called this session
 * @param {string} topic what is missing (e.g. "质量门禁证书")
 * @param {'zh'|'en'} [lang] UI language (the caller localizes `topic` itself)
 * @returns {string}
 */
export function diskEmptyStateText(pulled, topic, lang = 'zh') {
  const subject = topic || (lang === 'en' ? 'data' : '数据')
  if (lang === 'en') {
    return pulled
      ? `Pulled from disk: ${subject} has no records yet (the disk is empty).`
      : `Not pulled from disk yet: ${subject} lives under the project's .iterate/ — copy the "Pull disk snapshot" instruction back into the session and it will fill in.`
  }
  return pulled
    ? `已从磁盘拉取：${subject}暂无记录（磁盘无数据）。`
    : `尚未从磁盘拉取${subject}：数据存放在项目 .iterate/ 下，点「拉取磁盘快照」复制指令发回会话即可回填。`
}

// ─── Finding filtering ──────────────────────────────────────────────────────

/**
 * Normalize a caller-supplied filter into a stable shape.
 * Unknown severity values are dropped; search is lower-cased + trimmed.
 *
 * @param {{ severities?: string[], dimensions?: string[], search?: string } | null | undefined} filter
 * @returns {{ severities: string[], dimensions: string[], search: string }}
 */
export function normalizeFindingFilter(filter) {
  const f = filter && typeof filter === 'object' ? filter : {}
  const severities = Array.isArray(f.severities)
    ? f.severities.filter((s) => SEVERITY_ORDER.includes(String(s)))
    : []
  const dimensions = Array.isArray(f.dimensions)
    ? f.dimensions.filter((d) => typeof d === 'string' && d.length > 0)
    : []
  const search = typeof f.search === 'string' ? f.search.trim().toLowerCase() : ''
  return { severities, dimensions, search }
}

/**
 * Whether a single finding matches a normalized filter.
 * An empty filter matches everything.
 *
 * @param {Record<string, unknown>} finding
 * @param {{ severities: string[], dimensions: string[], search: string }} filter
 * @returns {boolean}
 */
export function findingMatches(finding, filter) {
  if (!finding || typeof finding !== 'object') return false
  const f = normalizeFindingFilter(filter)
  const sev = String(finding.severity ?? 'low')
  if (f.severities.length > 0 && !f.severities.includes(sev)) return false
  const dim = String(finding.dimension ?? '')
  if (f.dimensions.length > 0 && !f.dimensions.includes(dim)) return false
  if (f.search) {
    const haystack = [
      String(finding.file ?? ''),
      String(finding.summary ?? ''),
      String(finding.dimension ?? ''),
      String(finding.suggested_fix ?? ''),
    ].join(' ').toLowerCase()
    if (haystack.indexOf(f.search) < 0) return false
  }
  return true
}

/**
 * Filter a findings array, returning only the matches.
 *
 * @param {Array<Record<string, unknown>>} findings
 * @param {{ severities?: string[], dimensions?: string[], search?: string } | null | undefined} filter
 * @returns {Array<Record<string, unknown>>}
 */
export function filterFindings(findings, filter) {
  const f = normalizeFindingFilter(filter)
  return (Array.isArray(findings) ? findings : []).filter((finding) => findingMatches(finding, f))
}

/**
 * Filter a findings array, returning the matches together with their ORIGINAL
 * indices. Batch operations act on these indices so the triage state (keyed by
 * original index) stays consistent even when some findings are hidden.
 *
 * @param {Array<Record<string, unknown>>} findings
 * @param {{ severities?: string[], dimensions?: string[], search?: string } | null | undefined} filter
 * @returns {{ filtered: Array<Record<string, unknown>>, indices: number[] }}
 */
export function filterFindingsWithIndices(findings, filter) {
  const f = normalizeFindingFilter(filter)
  const list = Array.isArray(findings) ? findings : []
  const filtered = []
  const indices = []
  for (let i = 0; i < list.length; i++) {
    if (findingMatches(list[i], f)) {
      filtered.push(list[i])
      indices.push(i)
    }
  }
  return { filtered, indices }
}

/**
 * Build the severity + dimension filter options with per-option counts, so the
 * UI can render chips/selects and show how many findings each filters down to.
 *
 * @param {Array<Record<string, unknown>>} findings
 * @returns {{ severities: Array<{ value: string, count: number }>, dimensions: Array<{ value: string, count: number }> }}
 */
export function buildFilterOptions(findings) {
  const list = Array.isArray(findings) ? findings : []
  const severities = SEVERITY_ORDER.map((value) => ({ value, count: 0 }))
  /** @type {Record<string, number>} */
  const dimCounts = {}
  for (const f of list) {
    // TriagePanel feeds report findings in unconditionally — ONE null / junk
    // element must not kill the whole filter bar with a TypeError.
    if (!f || typeof f !== 'object') continue
    const sev = String(f.severity ?? 'low')
    const sv = severities.find((s) => s.value === sev)
    if (sv) sv.count++
    const dim = String(f.dimension ?? 'unknown')
    dimCounts[dim] = (dimCounts[dim] ?? 0) + 1
  }
  return {
    severities: severities.map((s) => ({ ...s })),
    dimensions: Object.keys(dimCounts).map((value) => ({ value, count: dimCounts[value] })),
  }
}

// ─── Triage batch operations ────────────────────────────────────────────────

/**
 * Count how many findings carry each verdict.
 *
 * @param {Record<string, 'keep' | 'skip' | 'ignore'>} triageState
 * @returns {{ keep: number, skip: number, ignore: number }}
 */
export function countVerdicts(triageState) {
  const counts = { keep: 0, skip: 0, ignore: 0 }
  for (const v of Object.values(triageState ?? {})) {
    if (v === 'keep' || v === 'skip' || v === 'ignore') counts[v]++
  }
  return counts
}

/**
 * Set the verdict for a list of finding indices. Returns a NEW state
 * (the input is never mutated).
 *
 * @param {Record<string, 'keep' | 'skip' | 'ignore'>} triageState
 * @param {number[]} indices
 * @param {'keep' | 'skip' | 'ignore'} verdict
 * @returns {Record<string, 'keep' | 'skip' | 'ignore'>}
 */
export function batchSetVerdict(triageState, indices, verdict) {
  // TRIAGE_VERDICTS is the source of truth for valid verdict keys — anything
  // outside it (unknown key, junk type) is rejected unchanged.
  if (!TRIAGE_VERDICTS.includes(verdict)) return triageState
  if (!Array.isArray(indices) || indices.length === 0) return triageState
  const next = { ...triageState }
  for (const idx of indices) {
    if (typeof idx === 'number' && Number.isInteger(idx) && idx >= 0) {
      next[String(idx)] = verdict
    }
  }
  return next
}

/**
 * Set the verdict for ALL findings (or only the given index whitelist).
 *
 * @param {Record<string, 'keep' | 'skip' | 'ignore'>} triageState
 * @param {'keep' | 'skip' | 'ignore'} verdict
 * @param {number[]} [indices]
 * @returns {Record<string, 'keep' | 'skip' | 'ignore'>}
 */
export function setAllVerdicts(triageState, verdict, indices) {
  // Delegates to batchSetVerdict, whose TRIAGE_VERDICTS validation rejects an
  // unknown verdict key here as well (unchanged state is returned).
  const targets = Array.isArray(indices)
    ? indices
    : Object.keys(triageState ?? {}).map(Number)
  return batchSetVerdict(triageState, targets, verdict)
}

// ─── History & trend ────────────────────────────────────────────────────────

/**
 * Per-round finding counts (including severity breakdown), oldest first.
 * Derived from `report.rounds`.
 *
 * @param {Record<string, unknown>} report
 * @returns {Array<{ round: number, count: number, critical: number, high: number, medium: number, low: number }>}
 */
export function buildRoundHistory(report) {
  const rounds = Array.isArray(report.rounds) ? report.rounds : []
  return rounds.map((r) => {
    if (!r || typeof r !== 'object') return { round: 0, count: 0, critical: 0, high: 0, medium: 0, low: 0 }
    const rr = /** @type {Record<string, unknown>} */ (r)
    const findings = Array.isArray(rr.findings) ? rr.findings : []
    const sev = severityStats({ findings })
    return {
      round: typeof rr.round === 'number' ? rr.round : 0,
      count: findings.length,
      critical: sev.critical,
      high: sev.high,
      medium: sev.medium,
      low: sev.low,
    }
  })
}

/**
 * Findings-by-round trend points. Prefers the explicit
 * `convergence.findingsByRound` when present, otherwise derives from rounds.
 *
 * @param {Record<string, unknown>} report
 * @returns {Array<{ round: number, count: number }>}
 */
export function buildFindingTrend(report) {
  const conv = /** @type {Record<string, unknown>} */ (report.convergence ?? {})
  if (Array.isArray(conv.findingsByRound)) {
    return conv.findingsByRound.map((n, i) => ({ round: i + 1, count: typeof n === 'number' ? n : 0 }))
  }
  return buildRoundHistory(report).map((h) => ({ round: h.round, count: h.count }))
}

/**
 * Trend metrics for the dashboard chart + summary line.
 *
 * @param {Record<string, unknown>} report
 * @returns {{ points: Array<{ round: number, count: number }>, total: number, firstRound: number, lastRound: number, reductionPercent: number, converged: boolean }}
 */
export function computeTrendMetrics(report) {
  const conv = /** @type {Record<string, unknown>} */ (report.convergence ?? {})
  const points = buildFindingTrend(report)
  const total = points.reduce((sum, p) => sum + p.count, 0)
  const firstRound = points.length > 0 ? points[0].count : 0
  const lastRound = points.length > 0 ? points[points.length - 1].count : 0
  const reductionPercent = firstRound > 0 ? Math.round(((firstRound - lastRound) / firstRound) * 100) : 0
  return {
    points,
    total,
    firstRound,
    lastRound,
    reductionPercent,
    converged: conv.converged === true,
  }
}

/**
 * Peak count among trend points (for chart scaling). Never returns 0 so the
 * chart always has a sane baseline.
 *
 * @param {Array<{ round: number, count: number }>} points
 * @returns {number}
 */
export function trendMax(points) {
  let max = 1
  for (const p of Array.isArray(points) ? points : []) {
    if (typeof p.count === 'number' && p.count > max) max = p.count
  }
  return max
}

// ─── Stop reason badges (v3.5.5) ─────────────────────────────────────────────
//
// Every value the iterate loop can report as `stoppedReason` — including the
// schema-retry batch (schema_invalid / no_usable_reviewer_output / inconclusive)
// — maps to a concrete label in zh and en. Unknown values still get a readable
// default instead of a bare "已结束" / "Done". Kept in parse.js so both the
// client observatory badge and Node unit tests share one source of truth.

/**
 * Badge label for a run's `stoppedReason`, or null/undefined-safe.
 *
 * @param {unknown} reason
 * @param {'zh'|'en'} [lang] UI language (default zh, the model-facing default)
 *
 * @param {string | null | undefined} reason
 * @returns {string}
 */
export function stoppedReasonLabel(reason, lang = 'zh') {
  const zh = {
    converged: '已结束 · 已收敛（无新发现）',
    max_rounds_reached: '已结束 · 达到轮数上限',
    aborted_by_validation: '已结束 · 验证失败后回滚停止',
    aborted_by_config: '已结束 · 验证命令不在白名单（配置需修复）',
    inconclusive: '已结束 · 轮次结论不明（审查输出无效）',
    schema_invalid: '已结束 · 审查输出连续 schema 校验失败',
    no_usable_reviewer_output: '已结束 · 无可用审查输出',
  }
  const en = {
    converged: 'Done \u00b7 converged (no new findings)',
    max_rounds_reached: 'Done \u00b7 reached the round limit',
    aborted_by_validation: 'Done \u00b7 rolled back after a validation failure',
    aborted_by_config: 'Done \u00b7 validation command not allow-listed (config needs fixing)',
    inconclusive: 'Done \u00b7 inconclusive rounds (invalid review output)',
    schema_invalid: 'Done \u00b7 repeated schema validation failures in review output',
    no_usable_reviewer_output: 'Done \u00b7 no usable review output',
  }
  // Object.hasOwn, NOT `zh[reason]`: a model/hand-edited `stoppedReason` of
  // `__proto__` / `constructor` / `toString` would otherwise resolve through
  // the PROTOTYPE CHAIN to Object.prototype or a function (never a string) and
  // crash React ("Objects are not valid as a React child") when the badge
  // renders it. An own-key hit is the only way to return a table value; any
  // other value degrades to a plain text label.
  const table = lang === 'en' ? en : zh
  if (typeof reason === 'string' && Object.hasOwn(table, reason)) return table[reason]
  const text = typeof reason === 'string' && reason !== '' ? reason : ''
  if (lang === 'en') return text ? `Done \u00b7 ${text}` : 'Done'
  return text ? `已结束 · ${text}` : '已结束'
}

// ─── Completion notification ────────────────────────────────────────────────

/**
 * One-line completion summary for notifications ("已收敛 / 已达最大轮数").
 *
 * @param {Record<string, unknown>} report
 * @param {'zh'|'en'} [lang] UI language
 * @returns {string}
 */
export function buildCompletionSummary(report, lang = 'zh') {
  const conv = /** @type {Record<string, unknown>} */ (report.convergence ?? {})
  const rounds = getCurrentRound(report)
  const total = getTotalRounds(report)
  const stats = severityStats(report)
  const converged = conv.converged === true
  const totalFindings = stats.critical + stats.high + stats.medium + stats.low
  // The persisted `stoppedReason` is the authoritative "why" — a validation
  // abort or a schema failure must NOT be reported as "reached the round
  // limit". A normalized report nests it under `convergence.stoppedReason`
  // (normalizeReport); a raw harness report may carry it at the top level.
  // Fall back to the convergence flag only when no reason was stored (older
  // transcripts predate the field).
  const stopped = typeof conv.stoppedReason === 'string'
    ? conv.stoppedReason
    : typeof report.stoppedReason === 'string'
      ? report.stoppedReason
      : ''
  const reason = stopped
    ? completionReason(stopped, lang, total)
    : converged
      ? (lang === 'en' ? 'converged' : '已收敛')
      : (lang === 'en' ? `reached the round limit ${total}` : `已达最大轮数 ${total}`)
  if (lang === 'en') {
    return `iterate review complete \u00b7 ${rounds}/${total} rounds \u00b7 ${totalFindings} findings \u00b7 ${reason}`
  }
  return `iterate 评审完成 · ${rounds}/${total} 轮 · ${totalFindings} 项发现 · ${reason}`
}

/**
 * Compact "why the run ended" phrase for the completion summary.
 * Mirrors `stoppedReasonLabel` but drops the "已结束 · " prefix so it reads
 * inside the one-line summary. Unknown reasons degrade to the raw value.
 *
 * @param {string} reason
 * @param {string} lang
 * @param {number} total
 * @returns {string}
 */
function completionReason(reason, lang, total) {
  const zh = {
    converged: '已收敛',
    max_rounds_reached: `已达最大轮数 ${total}`,
    aborted_by_validation: '验证失败后回滚',
    aborted_by_config: '验证命令未在白名单',
    inconclusive: '轮次结论不明',
    schema_invalid: '审查输出 schema 校验失败',
    no_usable_reviewer_output: '无可用审查输出',
  }
  const en = {
    converged: 'converged',
    max_rounds_reached: `reached the round limit ${total}`,
    aborted_by_validation: 'rolled back after a validation failure',
    aborted_by_config: 'validation command not allow-listed',
    inconclusive: 'inconclusive rounds',
    schema_invalid: 'review output failed schema validation',
    no_usable_reviewer_output: 'no usable review output',
  }
  const table = lang === 'en' ? en : zh
  // Object.hasOwn, NOT `table[reason]`: a hand-edited `__proto__` reason must
  // not resolve through the prototype chain to a non-string.
  return Object.hasOwn(table, reason) ? table[reason] : reason
}

// ─── Config edit guidance ───────────────────────────────────────────────────

/**
 * Editable config fields, used by the settings picker (rendered in the UI) and
 * by the copy-paste guide / instruction builders (model-facing, always zh).
 * `label`/`hint` are `{ zh, en }` pairs — the UI localizes them with
 * `field.label[getLang()]`, while the guide builders below read `.zh`.
 * @type {Array<{ key: string, label: { zh: string, en: string }, hint: { zh: string, en: string } }>}
 */
export const CONFIG_EDIT_FIELDS = [
  {
    key: 'goal',
    label: { zh: '目标', en: 'Goal' },
    hint: { zh: '一句话描述本次迭代目标（字符串）', en: "One-sentence description of this iteration's goal (a string)" },
  },
  {
    key: 'dimensions',
    label: { zh: '审查维度', en: 'Review dimensions' },
    hint: { zh: '数组，如 ["correctness","security"]', en: 'Array, e.g. ["correctness","security"]' },
  },
  {
    key: 'max_rounds',
    label: { zh: '最大轮数', en: 'Max rounds' },
    hint: { zh: '正整数', en: 'Positive integer' },
  },
  {
    key: 'review.scope',
    label: { zh: '审查范围', en: 'Review scope' },
    hint: { zh: '"full" 或 "changed-only"', en: '"full" or "changed-only"' },
  },
  {
    key: 'reasoning_effort',
    label: { zh: '审查推理强度', en: 'Review reasoning effort' },
    hint: { zh: '"low" / "medium" / "high"，缺省跟随模型默认', en: '"low" / "medium" / "high"; omitted = follow the model default' },
  },
  {
    key: 'validation.commands',
    label: { zh: '验证命令', en: 'Validation commands' },
    hint: {
      zh: '数组，每项是一条白名单命令字符串，如 ["npm test","npm run lint"]；每轮验证逐条执行。留空数组 = 不验证（本轮迭代不受任何测试保护）',
      en: 'Array of allow-listed command strings, e.g. ["npm test","npm run lint"]; run one by one every round. An empty array = no verification (this iteration runs with no test protection)',
    },
  },
  {
    key: 'language',
    label: { zh: '界面语言', en: 'Interface language' },
    hint: {
      zh: '"zh" 或 "en"（默认 "en"）：控制审批理由、防御事件标签等面向人文案的语言',
      en: '"zh" or "en" (default "en"): language of human-facing copy such as approval rationales and defense-event labels',
    },
  },
  {
    key: 'personalization.known_intentional',
    label: { zh: '已知有意问题', en: 'Known intentional issues' },
    hint: {
      zh: '数组，每项 {file, line?, dimension, reason}；命中条目在评审中被跳过。可用分诊面板的「回读已写入条目」核对',
      en: 'Array of {file, line?, dimension, reason}; findings hitting an entry are skipped in review. Verify via the triage panel\'s "read back written entries"',
    },
  },
  {
    key: 'atomic.max_lines',
    label: { zh: '原子修复上限行数', en: 'Atomic fix line cap' },
    hint: { zh: '正整数', en: 'Positive integer' },
  },
  {
    key: 'git.push_per_round',
    label: { zh: '每轮推送', en: 'Push per round' },
    hint: { zh: 'true / false', en: 'true / false' },
  },
]

/**
 * Static copy-paste config editing guide (shown in the settings page).
 *
 * @returns {string}
 */
export function buildConfigEditGuide() {
  const lines = [
    'iterate 配置编辑指引',
    '---------------------',
    '配置文件：项目根目录 iterate.config.yaml。',
    '',
    '⚠ 未配置 validation.commands 时迭代不被保护：该轮会直接中止（fail-closed），',
    '  空验证结果/验证未执行绝不当作“验证通过”，运行以 converged_unverified /',
    '  aborted_by_config 收尾而不是 plain converged。第一次启动迭代前，',
    '  请先给 validation.commands 配上至少一条真实命令（如 npm test）。',
    '',
    '可编辑字段：',
    ...CONFIG_EDIT_FIELDS.map((f) => `- ${f.key}（${f.label.zh}）：${f.hint.zh}`),
    '',
    '让模型帮你改：',
    '1. 调用 iterate_config({ operation: "read" }) 查看当前配置；',
    '2. 说明想改的字段，例如「把 max_rounds 改成 5，validation.commands 加上 npm test」；',
    '3. 模型会调用 iterate_config({ operation: "write", updates: {...} }) 写入，写入前自动备份，失败自动回滚。',
    '',
    '也可以用设置页的“选字段 → 生成写入指令”直接复制第 3 步的指令粘贴给模型。',
  ]
  return lines.join('\n')
}

/**
 * Build a copy-paste instruction for a desired config change. The user picks
 * the fields they want to change; the resulting text is meant to be pasted to
 * the model to trigger an `iterate_config` write.
 *
 * @param {Record<string, unknown>} desiredChanges
 * @returns {string}
 */
export function buildConfigEditInstruction(desiredChanges) {
  const payload = JSON.stringify({ operation: 'write', updates: desiredChanges }, null, 2)
  return `请调用 \`iterate_config\` 写入以下配置更新：\n\n\`\`\`json\n${payload}\n\`\`\``
}

/** Placeholder for a config value the user still has to supply. */
export const CONFIG_VALUE_PLACEHOLDER = '<由模型填写：该字段的新值>'

/**
 * Look up an editable config field by its dotted key (gap #8).
 *
 * @param {string} key
 * @returns {{ key: string, label: { zh: string, en: string }, hint: { zh: string, en: string } } | null}
 */
export function configFieldByKey(key) {
  if (typeof key !== 'string' || !key) return null
  return CONFIG_EDIT_FIELDS.find((f) => f.key === key) ?? null
}

/**
 * Gap #8: turn a single selected config field into a paste-able write
 * instruction. `value` may be omitted, in which case an explicit
 * "filled in by the model" placeholder is emitted so the user knows what to
 * complete (same convention as the other instruction builders).
 *
 * @param {string} key
 * @param {unknown} [value]
 * @returns {string}
 */
export function buildConfigFieldInstruction(key, value) {
  const field = configFieldByKey(key)
  // Model-facing instruction text: always zh, like every other builder here.
  const label = field ? field.label.zh : key
  const hint = field ? field.hint.zh : '见 iterate.config.yaml'
  const updates = { [key]: value === undefined ? CONFIG_VALUE_PLACEHOLDER : value }
  // Delegate the payload to `buildConfigEditInstruction` so the multi-field
  // builder stays a live code path (it used to be test-only dead code).
  const payload = buildConfigEditInstruction(updates)
  return [
    `配置字段 · ${label}（${key}）`,
    `字段说明：${hint}`,
    '',
    payload,
    '',
    '写入前请先 \`operation: "read"\` 展示当前值；写入由工具自动备份，失败自动回滚。',
  ].join('\n')
}

// ─── Config read-back (write → read-back loop) ──────────────────────────────
//
// The triage panel got a read-back instruction (#7); the config editor only
// generated writes, so there was no way to SEE what the file actually says
// after pasting an instruction. These three pieces close that loop: an
// instruction the settings card copies, a session scanner that picks the
// echoed result back up, and a dotted-path resolver that surfaces the value
// of the field the user currently has selected.

/**
 * Copy-paste instruction that makes the model call `iterate_config` read and
 * echo the full result (including `config`) into the session, where the
 * settings card can display it.
 *
 * @returns {string}
 */
export function buildConfigReadInstruction() {
  return (
    '请调用 `iterate_config` 回读当前生效配置，并把完整结果（含 config 字段）原样回显，' +
    '供我核对界面上展示的当前值：\n\n' +
    '```json\n' +
    `${JSON.stringify({ operation: 'read' }, null, 2)}\n` +
    '```'
  )
}

/**
 * Top-level keys of an iterate config, derived from the editable field list
 * so a newly editable section is covered by the predicate automatically.
 * @type {string[]}
 */
const CONFIG_TOP_LEVEL_KEYS = [...new Set(CONFIG_EDIT_FIELDS.map((f) => f.key.split('.')[0]))]

/**
 * Is `v` an effective iterate config? Requires several known top-level keys:
 * `loadEffectiveConfig` always merges the built-in defaults, so a real config
 * is complete — while a stray `{ goal: ... }` record elsewhere in the
 * transcript cannot impersonate one.
 *
 * @param {unknown} v
 * @returns {boolean}
 */
export function isEffectiveConfig(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const rec = /** @type {Record<string, unknown>} */ (v)
  let hits = 0
  for (const key of CONFIG_TOP_LEVEL_KEYS) {
    if (Object.hasOwn(rec, key)) hits += 1
    if (hits >= 3) return true
  }
  return false
}

/**
 * Locate the config inside one `iterate_config` tool result. Reads and writes
 * both report it under `config`; a section read (`data`) is deliberately not
 * accepted because it is only a slice.
 *
 * @param {unknown} v
 * @returns {Record<string, unknown> | null}
 */
export function findConfigInResult(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const rec = /** @type {Record<string, unknown>} */ (v)
  const cfg = safeGet(rec, 'config')
  if (isEffectiveConfig(cfg)) return /** @type {Record<string, unknown>} */ (cfg)
  return isEffectiveConfig(v) ? rec : null
}

/**
 * Latest effective config echoed into the session: the newest full
 * `iterate_config` result (read or post-write), falling back to a deep scan
 * for a config that reached the stream without the tool envelope (restored
 * transcript, host that surfaces artifacts directly).
 *
 * @param {unknown} session
 * @returns {Record<string, unknown> | null}
 */
export function scanSessionForConfigRead(session) {
  const node = latestToolResultNode(session, 'iterate_config', findConfigInResult)
  if (node !== null) {
    const cfg = findConfigInResult(node)
    if (cfg) return cfg
  }
  const loose = findFirstInObject(session, isEffectiveConfig)
  return loose ? /** @type {Record<string, unknown>} */ (loose) : null
}

/**
 * Resolve a dotted editable-field key (`validation.commands`, `review.scope`)
 * against a read-back config.
 *
 * @param {Record<string, unknown> | null | undefined} config
 * @param {string} key dotted field key from CONFIG_EDIT_FIELDS
 * @returns {{ resolved: boolean, value: unknown }} `value` is undefined when unresolved
 */
export function configValueByPath(config, key) {
  if (!config || typeof config !== 'object' || typeof key !== 'string' || !key) {
    return { resolved: false, value: undefined }
  }
  let node = /** @type {unknown} */ (config)
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return { resolved: false, value: undefined }
    const rec = /** @type {Record<string, unknown>} */ (node)
    if (!Object.hasOwn(rec, part)) return { resolved: false, value: undefined }
    node = rec[part]
  }
  return { resolved: true, value: node }
}

/**
 * Keyboard shortcut → triage verdict mapping (used by the triage panel).
 * @type {Record<string, 'keep' | 'skip' | 'ignore'>}
 */
export const VERDICT_SHORTCUTS = {
  y: 'keep',
  Y: 'keep',
  n: 'skip',
  N: 'skip',
  a: 'ignore',
  A: 'ignore',
}

/**
 * Map a keyboard event key to a triage verdict, or null when the key is not a
 * triage shortcut.
 *
 * @param {string} key
 * @returns {'keep' | 'skip' | 'ignore' | null}
 */
export function keyToVerdict(key) {
  const verdict = VERDICT_SHORTCUTS[key]
  // TRIAGE_VERDICTS is the verdict source of truth: a shortcut entry whose
  // value falls outside the verdict set is not a triage shortcut.
  return verdict !== undefined && TRIAGE_VERDICTS.includes(verdict) ? verdict : null
}

// ─── Select-all keys ────────────────────────────────────────────────────────

/**
 * Every finding index in a triage state, sorted ascending.
 * Used by the select-all toggle so batch operations can target ALL findings
 * (not just the currently visible/filtered ones).
 *
 * @param {Record<string, 'keep' | 'skip' | 'ignore'> | null | undefined} triageState
 * @returns {number[]}
 */
export function allVerdictKeys(triageState) {
  const state = triageState && typeof triageState === 'object' ? triageState : {}
  return Object.keys(state)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 0)
    .sort((a, b) => a - b)
}

// ─── Runtime status guide ────────────────────────────────────────────────────

/**
 * Runtime artifacts produced under `<projectRoot>/.iterate/`.
 * @type {Array<{ key: string, label: string, hint: string }>}
 */
export const RUNTIME_ARTIFACTS = [
  {
    key: 'decision-log.jsonl',
    label: '决策日志',
    hint: '追加式 JSONL，记录每轮 plan / review / fix / revert / validation 决策',
  },
  {
    key: 'checkpoint.json',
    label: '迭代断点',
    hint: '长迭代的进度快照，中断后可恢复（iterate_checkpoint）',
  },
  {
    key: 'fixes/registry.json',
    label: '修复注册表',
    hint: '每个原子修复的 id / diff / 备份路径（iterate_fix / iterate_diff）',
  },
  {
    key: 'fixes/*.bak',
    label: '修复备份',
    hint: '每次修复前的原文件备份，回滚依赖（iterate_rollback）',
  },
]

/**
 * Copy-paste guide for inspecting / pruning the runtime state. Shown in the
 * settings "状态概览" card so the user knows exactly where artifacts live and
 * which tools inspect them.
 *
 * @returns {string}
 */
export function buildRuntimeStatusGuide() {
  const lines = [
    'iterate 运行时状态概览',
    '----------------------',
    '所有运行时产物位于项目根目录 .iterate/ 下：',
    '',
    ...RUNTIME_ARTIFACTS.map((a) => `- ${a.key}（${a.label}）：${a.hint}`),
    '',
    '查看状态：让模型调用 iterate_status（汇总）或 iterate_history（明细）。',
    '清理状态：让模型调用 iterate_prune（默认 dry-run，只报告不删除，显式 dryRun:false 才真正清理）。',
    '重置状态：中断后重新开始前，可分别让模型调用 iterate_checkpoint(operation:"clear")、',
    '  iterate_quality_gate(operation:"clear")、iterate_defense_events(operation:"clear")',
    '  清除陈旧断点、质量门禁证书与防御事件流。',
  ]
  return lines.join('\n')
}

// ─── Runtime-observatory UI pure helpers ─────────────────────────────────────

/**
 * Filter the live reviewer-activity feed by activity type. An empty/unknown
 * `type` matches everything; entries are returned in their original (newest
 * first) order. Purely defensive: non-array input yields [].
 *
 * @param {unknown} entries
 * @param {unknown} type
 * @returns {Array<Record<string, unknown>>}
 */
export function filterLiveEntries(entries, type) {
  const list = Array.isArray(entries) ? entries : []
  const t = typeof type === 'string' ? type.trim() : ''
  if (!t) return list.slice()
  return list.filter((e) => e && typeof e === 'object' && String(e.type ?? '') === t)
}

/**
 * Filter decision-timeline entries by type / round / free-text search, then
 * sort newest first by timestamp string (timeline entries are not guaranteed
 * to be reverse-ordered in the manifest).
 *
 * - `type`: exact `entry.type` match when non-empty.
 * - `round`: exact `entry.round` string match when non-empty.
 * - `search`: case-insensitive substring over type + round + JSON data.
 *
 * @param {unknown} entries
 * @param {{ type?: unknown, round?: unknown, search?: unknown } | null | undefined} opts
 * @returns {Array<Record<string, unknown>>}
 */
export function filterTimelineEntries(entries, opts) {
  const list = Array.isArray(entries) ? entries : []
  const o = opts && typeof opts === 'object' ? opts : {}
  const type = typeof o.type === 'string' ? o.type : ''
  const round = typeof o.round === 'string' ? o.round : ''
  const q = typeof o.search === 'string' ? o.search.trim().toLowerCase() : ''
  const filtered = list.filter((t) => {
    if (!t || typeof t !== 'object') return false
    if (type && String(t.type ?? '') !== type) return false
    if (round && String(t.round ?? '') !== round) return false
    if (q) {
      let dataText = ''
      try {
        dataText = JSON.stringify(t.data ?? {})
      } catch {
        // A self-referential `data` reference would throw on stringify — degrade
        // to a string representation rather than crashing the search.
        dataText = t.data === undefined ? '{}' : String(t.data)
      }
      const hay = [String(t.type ?? ''), String(t.round ?? ''), dataText].join(' ').toLowerCase()
      if (hay.indexOf(q) < 0) return false
    }
    return true
  })
  return filtered
    .slice()
    .sort((a, b) => String(b.timestamp ?? '').localeCompare(String(a.timestamp ?? '')))
}

/**
 * Serialize the full observatory state (manifest + live feed + pulled disk
 * snapshots) into a JSON string the client can copy/export. Always includes an
 * `exportedAt` stamp and guards against non-serializable / oversized payloads
 * by falling back to the manifest only.
 *
 * Gap #11: `extra` lets the caller attach the disk-side artifacts
 * (qualityGate / experienceBank / defenseEvents / report) that the export
 * previously dropped, so the copy actually captures the on-disk state.
 *
 * @param {unknown} manifest
 * @param {unknown} live
 * @param {Record<string, unknown>} [extra]
 * @returns {string}
 */
export function serializeObservatoryExport(manifest, live, extra) {
  const payload = {
    exportedAt: new Date().toISOString(),
    manifest: manifest && typeof manifest === 'object' ? manifest : null,
    live: Array.isArray(live) ? live : [],
    ...pickExportExtras(extra),
  }
  try {
    return JSON.stringify(payload, null, 2)
  } catch {
    // A cyclic / non-serializable manifest must not crash the copy action.
    return JSON.stringify({ exportedAt: payload.exportedAt, manifest: null, live: [] }, null, 2)
  }
}

/** Disk-side keys the export recognizes (gap #11). */
export const EXPORT_EXTRA_KEYS = ['qualityGate', 'experienceBank', 'defenseEvents', 'report']

/**
 * Copy only the known extra keys, dropping `undefined` so the export shape
 * stays stable when a snapshot has not been pulled yet.
 *
 * @param {unknown} extra
 * @returns {Record<string, unknown>}
 */
function pickExportExtras(extra) {
  const out = {}
  if (!extra || typeof extra !== 'object') return out
  for (const key of EXPORT_EXTRA_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(extra, key)) continue
    const value = extra[key]
    if (value === undefined) continue
    out[key] = value
  }
  return out
}

/**
 * Gap #13: build the cross-round comparison table for a single session.
 * One row per round: findings raised, findings fixed, severity mix and the
 * validation command outcomes recorded on the manifest.
 *
 * `fixed` counts SUCCESSFUL fixes applied in that round, taken from the
 * transcript's `fixes` (each `{ round, success }`) — the review `findings`
 * schema carries no `status`, so reading `f.status` here always yielded 0.
 *
 * Cross-*session* comparison is intentionally out of scope — that is what the
 * #4 pull instruction is for (see `buildDiskSnapshotInstruction`).
 *
 * @param {unknown} report
 * @param {unknown} validations
 * @param {unknown} [fixes] transcript fixes (`{round, success}[]`) for the fixed counts
 * @returns {Array<{round: number, findings: number, fixed: number, severities: Record<string, number>, validations: Array<{command: string, exitCode: number|null, allowed: boolean}>}>}
 */
export function buildRoundComparison(report, validations, fixes) {
  const rounds = new Map()
  const rowsFor = (round) => {
    const n = Number(round)
    const key = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
    if (!rounds.has(key)) {
      rounds.set(key, { round: key, findings: 0, fixed: 0, severities: Object.create(null), validations: [] })
    }
    return rounds.get(key)
  }

  const list = report && Array.isArray(report.findings) ? report.findings : []
  for (const f of list) {
    if (!f || typeof f !== 'object') continue
    const row = rowsFor(f.round)
    row.findings += 1
    const sev = typeof f.severity === 'string' && f.severity ? f.severity : 'unknown'
    row.severities[sev] = (row.severities[sev] || 0) + 1
  }

  // Fixed counts come from applied fixes (real data), not a finding `status`
  // the findings schema never produces.
  const fixList = Array.isArray(fixes) ? fixes : []
  for (const fx of fixList) {
    if (!fx || typeof fx !== 'object') continue
    if ((/** @type {Record<string, unknown>} */ (fx)).success !== true) continue
    rowsFor((/** @type {Record<string, unknown>} */ (fx)).round).fixed += 1
  }

  const vals = Array.isArray(validations) ? validations : []
  for (const v of vals) {
    if (!v || typeof v !== 'object') continue
    const row = rowsFor(v.round)
    row.validations.push({
      command: typeof v.command === 'string' ? v.command : '',
      exitCode: typeof v.exitCode === 'number' ? v.exitCode : null,
      allowed: v.allowed === true,
    })
  }

  return [...rounds.values()]
    .filter((r) => r.round > 0)
    .sort((a, b) => a.round - b.round)
    .map((r) => ({ ...r, severities: { ...r.severities } }))
}

/**
 * Gap #5: decide what the convergence dashboard should say.
 *
 * - `running` — a manifest exists and the run has not stopped: show the live
 *   round/phase instead of the onboarding copy (gap #5's actual bug: the old
 *   check was `!transcript`, so a run in progress still rendered "how to start").
 * - `done`    — a manifest exists but the run is no longer active: show the
 *   outcome (with `stoppedReason` when the workflow recorded one).
 * - `empty`   — nothing has run yet: show the start-instruction prompt.
 *
 * @param {unknown} transcript normalized transcript (or a raw manifest)
 * @returns {{state: 'running'|'done'|'empty', round: number, phase: string, stoppedReason: string}}
 */
export function dashboardRunState(transcript) {
  const t = transcript && typeof transcript === 'object' ? transcript : null
  if (!t) return { state: 'empty', round: 0, phase: '', stoppedReason: '' }
  const rawRound = Number(t.round)
  const round = Number.isFinite(rawRound) && rawRound > 0 ? Math.floor(rawRound) : 1
  const stoppedReason = typeof t.stoppedReason === 'string' ? t.stoppedReason.trim() : ''
  return {
    state: t.active === true ? 'running' : 'done',
    round,
    phase: latestPhase(t.phases),
    stoppedReason,
  }
}

/**
 * Latest non-empty workflow phase name (plan / review / fix / validate /
 * report …) from the transcript manifest's phase list. The last recorded
 * phase is the one the run is currently in (or last finished).
 *
 * @param {unknown} phases
 * @returns {string}
 */
export function latestPhase(phases) {
  const list = Array.isArray(phases) ? phases : []
  let latest = ''
  for (const p of list) {
    if (typeof p === 'string' && p.trim()) latest = p.trim()
  }
  return latest
}

// ─── Composer hint / run indicator (v3.21, dsh 0.2.3-alpha.1) ────────────────
//
// dsh 0.2.3-alpha.1 added two plugin-facing session slots the iterate UI now
// uses to make the run state visible where the user actually types:
//   - `conversation.input.placeholder` (chain): inline guidance in the empty
//     composer. We ONLY claim it for sessions that carry iterate context, so a
//     non-iterate session keeps the host's built-in prompt.
//   - `conversation.session.panel.indicator` (list): a status dot on the
//     session panel toggle, visible while the panel is closed.
// Both derive from the SAME session state the dashboard already renders, so a
// user who collapses the dashboard / scrolls away still sees the phase and
// knows where to press. Pure: no React, no DOM, no i18n — the caller maps the
// returned descriptor to localized copy.

/**
 * Derive the empty-composer hint for a session, or `null` to decline the
 * `conversation.input.placeholder` chain (the host then shows its built-in
 * prompt). Never throws on hostile session shapes — every scanner degrades.
 *
 * @param {unknown} session opaque host session snapshot
 * @returns {null | { kind: 'running', round: number, phase: string }
 *                | { kind: 'done', round: number, reason: string }
 *                | { kind: 'converged', round: number, total: number, findings: number }
 *                | { kind: 'active', round: number, findings: number }}
 */
export function composerHintState(session) {
  if (!session || typeof session !== 'object') return null

  // A live/stopped transcript beats an aggregated report: it carries the
  // current round + phase even before round 1's report lands.
  const rawTranscript = scanSessionForTranscript(session)
  if (rawTranscript) {
    const transcript = normalizeTranscript(rawTranscript)
    const runState = dashboardRunState(transcript)
    if (runState.state === 'running') {
      return { kind: 'running', round: runState.round, phase: runState.phase }
    }
    if (runState.state === 'done') {
      return { kind: 'done', round: runState.round, reason: runState.stoppedReason }
    }
  }

  const rawReport = scanSessionForReport(session)
  if (rawReport) {
    const report = normalizeReport(rawReport)
    const round = getCurrentRound(report)
    const total = getTotalRounds(report)
    const stats = severityStats(report)
    const findings = stats.critical + stats.high + stats.medium + stats.low
    const converged = report.convergence?.converged === true
    return converged
      ? { kind: 'converged', round, total, findings }
      : { kind: 'active', round, findings }
  }

  return null
}

/**
 * Session panel-toggle run indicator: 'running' (an active iterate run),
 * 'converged' (the last run converged), 'active' (a report exists but has not
 * converged), or `null` when the session carries no iterate context.
 *
 * @param {unknown} session opaque host session snapshot
 * @returns {'running' | 'converged' | 'active' | null}
 */
export function sessionRunIndicator(session) {
  if (!session || typeof session !== 'object') return null
  const rawTranscript = scanSessionForTranscript(session)
  if (rawTranscript) {
    const transcript = normalizeTranscript(rawTranscript)
    if (transcript.active === true) return 'running'
  }
  const rawReport = scanSessionForReport(session)
  if (rawReport) {
    const report = normalizeReport(rawReport)
    return report.convergence?.converged === true ? 'converged' : 'active'
  }
  return null
}

// ─── Tool-call annotations (v3.27, dsh 0.4.1-alpha.1 `tool.call.annotation`) ─
//
// dsh 0.4.1-alpha.1 added `tool.call.annotation`: a session-scoped list slot
// the tool-call row renders in its accessory seat, identified only by the
// recorded `callId` + wire `toolName`. The client derives the verdict from the
// SAME session snapshot the dashboard already sees (never fabricated): match
// the call id on the session stream, then reduce the real tool result to a
// compact descriptor the client localizes. Unknown tools / unreadable payloads
// return null so the annotation row renders nothing.

/** Property names a call id may occupy on a session / message / call node. */
const CALL_ID_KEYS = ['callId', 'call_id', 'toolCallId', 'tool_call_id', 'id']

/** Whether `o` carries `callId` on any known identity field. */
function hasCallId(o, callId) {
  for (const key of CALL_ID_KEYS) {
    if (safeGet(o, key) === callId) return true
  }
  return false
}

/** Wire tool name carried by a call / message node (or ''). */
function toolNameOfCall(o) {
  const name = safeGet(o, 'tool') ?? safeGet(o, 'name') ?? safeGet(o, 'toolName')
  return typeof name === 'string' ? name : ''
}

/**
 * Result payload carried by a call / message object. Result surfaces come
 * first; an error-only node is normalized to `{ error }` so the derivation
 * still sees the failure. Returns null when the node carries no result.
 *
 * @param {Record<string, unknown>} o
 * @returns {unknown}
 */
function payloadOfCall(o) {
  for (const key of ['result', 'response', 'output', 'message', 'content']) {
    const v = safeGet(o, key)
    if (v !== undefined && v !== null) return v
  }
  const err = safeGet(o, 'error')
  if (typeof err === 'string' && err.trim()) return { error: err }
  return null
}

/**
 * Unwrap a raw tool result into the structured payload it encodes. Handles:
 *   - object results (the common case in the session stream),
 *   - JSON-encoded strings (arbitrary session text),
 *   - content-block arrays / `{ content: [{type:'text', text}] }` envelopes
 *     (hosts that serialize a result as model-visible text).
 * Plain conversational text stays a string and is rejected by the caller —
 * the annotation never guesses a verdict from unstructured prose.
 *
 * @param {unknown} raw
 * @param {number} [depth=0]
 * @returns {unknown}
 */
function unwrapToolResult(raw, depth = 0) {
  if (depth > 3) return null
  const v = coerceJsonNode(raw)
  if (Array.isArray(v)) {
    const texts = []
    for (const block of v) {
      if (block && typeof block === 'object') {
        const text = safeGet(/** @type {Record<string, unknown>} */ (block), 'text')
        if (typeof text === 'string') texts.push(text)
      }
    }
    return texts.length > 0 ? unwrapToolResult(texts.join('\n'), depth + 1) : null
  }
  if (v && typeof v === 'object') {
    const content = safeGet(/** @type {Record<string, unknown>} */ (v), 'content')
    if (Array.isArray(content)) {
      const looksLikeResult = ['ok', 'report', 'snapshot', 'operation', 'ready', 'allowed', 'exitCode', 'error', 'count', 'entries']
        .some((k) => safeGet(/** @type {Record<string, unknown>} */ (v), k) !== undefined)
      if (!looksLikeResult) return unwrapToolResult(content, depth + 1)
    }
    return v
  }
  return null
}

/**
 * Locate the result payload of a specific tool call on a session snapshot.
 * Scans, newest-first: `session.toolCalls[]`, tool-result messages, assistant
 * `tool_calls[]` entries, then a bounded deep scan for an object carrying the
 * call id plus a result-bearing field. Never throws on hostile/proxied shapes.
 *
 * @param {unknown} session
 * @param {string} callId
 * @returns {{ tool: string, result: unknown } | null}
 */
export function findToolCallResultById(session, callId) {
  if (!session || typeof session !== 'object') return null
  if (typeof callId !== 'string' || !callId) return null
  const s = /** @type {Record<string, unknown>} */ (session)

  const toolCalls = safeGet(s, 'toolCalls')
  if (Array.isArray(toolCalls)) {
    const calls = /** @type {Array<Record<string, unknown>>} */ (toolCalls)
    for (let i = calls.length - 1; i >= 0; i--) {
      const call = calls[i]
      if (!call || typeof call !== 'object') continue
      if (!hasCallId(call, callId)) continue
      const result = payloadOfCall(call)
      if (result !== null) return { tool: toolNameOfCall(call), result }
    }
  }

  const messages = safeGet(s, 'messages')
  if (Array.isArray(messages)) {
    const msgs = /** @type {Array<Record<string, unknown>>} */ (messages)
    // 1. Tool-result messages (`role: 'tool'`, `tool_call_id`, `content`).
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i]
      if (!msg || typeof msg !== 'object') continue
      if (!hasCallId(msg, callId)) continue
      const result = payloadOfCall(msg)
      if (result !== null) return { tool: toolNameOfCall(msg), result }
    }
    // 2. Assistant `tool_calls[]` entries carrying the result inline.
    for (let i = msgs.length - 1; i >= 0; i--) {
      const msg = msgs[i]
      if (!msg || typeof msg !== 'object') continue
      const calls = safeGet(msg, 'tool_calls')
      if (!Array.isArray(calls)) continue
      const callList = /** @type {Array<Record<string, unknown>>} */ (calls)
      for (let j = callList.length - 1; j >= 0; j--) {
        const call = callList[j]
        if (!call || typeof call !== 'object') continue
        if (!hasCallId(call, callId)) continue
        const result = payloadOfCall(call)
        if (result !== null) return { tool: toolNameOfCall(call), result }
      }
    }
  }

  // 3. Bounded deep scan: a host may nest recorded calls under events/logs.
  const found = findFirstInObject(
    s,
    (o) => hasCallId(o, callId) && payloadOfCall(o) !== null,
    undefined,
    20,
  )
  if (found) return { tool: toolNameOfCall(found), result: payloadOfCall(found) }
  return null
}

/** Short tool key used by the client formatter ('' for non-iterate tools). */
function annotationToolKey(toolName) {
  if (typeof toolName !== 'string' || !toolName) return ''
  if (toolName.endsWith('iterate_quality_gate')) return 'gate'
  if (toolName.endsWith('iterate_review')) return 'review'
  if (toolName.endsWith('iterate_validate')) return 'validate'
  if (toolName.endsWith('iterate_preflight')) return 'preflight'
  if (toolName.endsWith('iterate_fix')) return 'fix'
  if (toolName.endsWith('iterate_rollback')) return 'rollback'
  if (toolName.endsWith('iterate_triage')) return 'triage'
  return ''
}

/** Defensive string/number readers for result objects. */
function resultString(v) {
  return typeof v === 'string' ? v : ''
}
function resultNumber(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

/**
 * Reduce a real tool result to a compact annotation descriptor, or null.
 *
 * Descriptor shapes (all carry `tone`: 'ok' | 'warn' | 'bad' | 'info'):
 *   { kind: 'review', critical, high, medium, low, total, converged, round, totalRounds }
 *   { kind: 'review-plan' }
 *   { kind: 'gate', status, score, failedChecks, totalChecks, verificationPassRate, failReason }
 *   { kind: 'gate-clear' }
 *   { kind: 'validate', allowed, ok, exitCode, timedOut, canceled, command, durationMs, truncated, reason }
 *   { kind: 'preflight', ready, blocking, warnings, checks }
 *   { kind: 'fix', file, added, removed, diffSummary, warning }
 *   { kind: 'rollback', file }
 *   { kind: 'triage', op, count }
 *   { kind: 'error', tool, message }
 *
 * @param {string} toolName wire tool name
 * @param {unknown} rawResult raw result node (object / JSON string / content blocks)
 * @returns {Record<string, unknown> | null}
 */
export function deriveToolCallAnnotation(toolName, rawResult) {
  const tool = annotationToolKey(toolName)
  if (!tool) return null
  const payload = unwrapToolResult(rawResult)
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null
  const o = /** @type {Record<string, unknown>} */ (payload)
  const err = resultString(safeGet(o, 'error')).trim()
  const errorOf = () => ({ kind: 'error', tone: 'bad', tool, message: err })

  if (tool === 'review') {
    if (err) return errorOf()
    let report = null
    const direct = safeGet(o, 'report')
    if (isReviewReport(direct)) report = direct
    if (!report) {
      const finalReport = safeGet(o, 'finalReport')
      if (isReviewReport(finalReport)) report = finalReport
    }
    if (!report && isReviewReport(o)) report = o
    if (!report) report = findReportInObject(o)
    if (report) {
      const norm = normalizeReport(report)
      const counts = severityStats(norm)
      const total = counts.critical + counts.high + counts.medium + counts.low
      const highPlus = counts.critical + counts.high
      const converged = norm.convergence?.converged === true
      return {
        kind: 'review',
        tone: total === 0 ? 'ok' : highPlus > 0 ? 'bad' : 'warn',
        critical: counts.critical,
        high: counts.high,
        medium: counts.medium,
        low: counts.low,
        total,
        converged,
        round: getCurrentRound(norm),
        totalRounds: getTotalRounds(norm),
      }
    }
    if (safeGet(o, 'operation') === 'plan') return { kind: 'review-plan', tone: 'info' }
    return null
  }

  if (tool === 'gate') {
    if (err) return errorOf()
    let snap = null
    if (isQualityGateSnapshot(o)) snap = o
    if (!snap) {
      const s1 = safeGet(o, 'snapshot')
      if (isQualityGateSnapshot(s1)) snap = s1
    }
    if (!snap) snap = findFirstInObject(o, (x) => isQualityGateSnapshot(x))
    if (snap) {
      const n = normalizeQualityGateSnapshot(snap)
      const status = n.overallStatus
      return {
        kind: 'gate',
        tone: status === 'pass' ? 'ok' : status === 'fail' ? 'bad' : 'warn',
        status,
        score: n.overallScore,
        failedChecks: n.failedChecks,
        totalChecks: n.totalChecks,
        verificationPassRate: n.verificationPassRate,
        failReason: resultString(n.failReason),
      }
    }
    if (safeGet(o, 'operation') === 'clear') return { kind: 'gate-clear', tone: 'info' }
    return null
  }

  if (tool === 'validate') {
    const allowed = safeGet(o, 'allowed')
    const exitCode = safeGet(o, 'exitCode')
    if (allowed === false) {
      const reason = resultString(safeGet(o, 'rejectReason')) || err
      return {
        kind: 'validate',
        tone: 'bad',
        allowed: false,
        ok: false,
        exitCode: resultNumber(exitCode, -1),
        timedOut: false,
        canceled: false,
        command: resultString(safeGet(o, 'command')),
        durationMs: resultNumber(safeGet(o, 'durationMs')),
        truncated: false,
        reason,
      }
    }
    if (allowed === true && typeof exitCode === 'number' && Number.isFinite(exitCode)) {
      const timedOut = safeGet(o, 'timedOut') === true
      const canceled = safeGet(o, 'canceled') === true
      const ok = exitCode === 0 && !timedOut && !canceled
      return {
        kind: 'validate',
        tone: ok ? 'ok' : 'bad',
        allowed: true,
        ok,
        exitCode,
        timedOut,
        canceled,
        command: resultString(safeGet(o, 'command')),
        durationMs: resultNumber(safeGet(o, 'durationMs')),
        truncated: safeGet(o, 'truncated') === true,
        reason: '',
      }
    }
    if (err) return errorOf()
    return null
  }

  if (tool === 'preflight') {
    if (err) return errorOf()
    if (isPreflightReport(o)) {
      const n = normalizePreflightReport(o)
      return {
        kind: 'preflight',
        tone: n.ready === true ? 'ok' : 'bad',
        ready: n.ready === true,
        blocking: n.blocking,
        warnings: n.warnings,
        checks: n.checks.length,
      }
    }
    return null
  }

  if (tool === 'fix') {
    const ok = safeGet(o, 'ok')
    if (ok === false || (err && ok !== true)) return errorOf()
    if (ok === true) {
      const warning = resultString(safeGet(o, 'warning'))
      return {
        kind: 'fix',
        tone: 'ok',
        file: resultString(safeGet(o, 'file')),
        added: resultNumber(safeGet(o, 'linesAdded')),
        removed: resultNumber(safeGet(o, 'linesRemoved')),
        diffSummary: resultString(safeGet(o, 'diffSummary')),
        warning,
      }
    }
    return null
  }

  if (tool === 'rollback') {
    const ok = safeGet(o, 'ok')
    if (err || ok === false) return errorOf()
    if (ok === true) {
      let file = ''
      const rec = safeGet(o, 'record')
      if (rec && typeof rec === 'object') {
        const r = /** @type {Record<string, unknown>} */ (rec)
        const finding = safeGet(r, 'finding')
        if (finding && typeof finding === 'object') {
          file = resultString(safeGet(/** @type {Record<string, unknown>} */ (finding), 'file'))
        }
        if (!file) file = resultString(safeGet(r, 'file'))
      }
      return { kind: 'rollback', tone: 'warn', ok: true, file }
    }
    return null
  }

  if (tool === 'triage') {
    if (err) return errorOf()
    const op = resultString(safeGet(o, 'operation'))
    if (op === 'apply') return { kind: 'triage', tone: 'ok', op, count: resultNumber(safeGet(o, 'added')) }
    if (op === 'remove') return { kind: 'triage', tone: 'info', op, count: resultNumber(safeGet(o, 'removed')) }
    if (op === 'clear') {
      const cleared = safeGet(o, 'cleared')
      return { kind: 'triage', tone: 'info', op, count: resultNumber(cleared !== undefined ? cleared : safeGet(o, 'count')) }
    }
    if (op === 'list') {
      const entries = safeGet(o, 'entries')
      return { kind: 'triage', tone: 'info', op, count: Array.isArray(entries) ? entries.length : resultNumber(safeGet(o, 'count')) }
    }
    return null
  }

  return null
}

/**
 * Derive the annotation for one call inside one session snapshot.
 *
 * @param {unknown} session
 * @param {string} callId
 * @param {string} [toolName]
 * @returns {Record<string, unknown> | null}
 */
export function toolCallAnnotationFromSession(session, callId, toolName) {
  const hit = findToolCallResultById(session, callId)
  if (!hit) return null
  const name = typeof toolName === 'string' && toolName ? toolName : hit.tool
  return deriveToolCallAnnotation(name, hit.result)
}

/**
 * Derive the annotation for a call across several cached session snapshots
 * (the client's session cache, newest first).
 *
 * @param {unknown} sessions
 * @param {string} callId
 * @param {string} [toolName]
 * @returns {Record<string, unknown> | null}
 */
export function toolCallAnnotationFromSessions(sessions, callId, toolName) {
  if (!Array.isArray(sessions)) return null
  for (const session of sessions) {
    const ann = toolCallAnnotationFromSession(session, callId, toolName)
    if (ann) return ann
  }
  return null
}