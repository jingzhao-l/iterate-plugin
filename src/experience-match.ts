/**
 * src/experience-match.ts — match current review findings against the
 * historical experience bank.
 *
 * The bank already stores verified fixes, but until now a caller could only
 * search it by free text. That misses the most useful question a reviewer asks
 * before fixing anything: "which of MY current findings have I already solved
 * before, and how similar are they?" This module answers that question
 * deterministically and without I/O so the tool, the unit tests, and any future
 * consumer share one scoring definition.
 *
 * Scoring is additive and capped at 100:
 *
 * | signal                     | max |
 * |----------------------------|-----|
 * | dimension match            |  35 |
 * | file / path overlap        |  25 |
 * | summary / fix text overlap |  30 |
 * | severity match             |  10 |
 * | tag match                  |   9 |
 * | repeated-hit confidence    |   5 |
 *
 * Every input is treated as hostile: persisted banks are hand-editable and the
 * tool receives caller JSON. Nothing here throws on malformed fields — unusable
 * findings normalize to `null`, unusable entries are skipped, and every
 * returned number is finite.
 */

import type { ExperienceEntry } from './types.ts'

/** A caller/persisted finding reduced to the signals the matcher uses. */
export interface ExperienceFinding {
  dimension: string
  severity: string
  file: string
  line: number | null
  text: string
}

/** One ranked experience match for one finding. */
export interface ExperienceMatch {
  /** Index of the finding in the caller-supplied array. */
  findingIndex: number
  entry: ExperienceEntry
  /** 0–100, higher is more similar. */
  score: number
  /** Human-readable reasons, ordered by weight. */
  reasons: string[]
  /** Machine-readable signal names aligned with `reasons`. */
  matchedFields: string[]
}

/** Matching knobs. All values are clamped to safe ranges. */
export interface ExperienceMatchOptions {
  /** Maximum matches returned across all findings. Default 50, cap 100. */
  limit?: number
  /** Maximum matches kept per finding before the global sort. Default 3. */
  perFinding?: number
  /** Matches below this score are dropped. Default 1. */
  minScore?: number
}

/** Tokens too common to prove similarity. */
const STOPWORDS: ReadonlySet<string> = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'under',
  'when', 'then', 'than', 'are', 'was', 'were', 'has', 'have', 'had', 'not',
  'but', 'its', 'their', 'there', 'here', 'which', 'while', 'where', 'what',
  'who', 'why', 'how', 'all', 'any', 'can', 'may', 'might', 'must', 'should',
  'would', 'could', 'will', 'shall', 'does', 'did', 'doing', 'done', 'also',
  'only', 'more', 'most', 'some', 'such', 'each', 'every', 'both', 'either',
  'via', 'per', 'use', 'used', 'uses', 'using', 'one', 'two', 'new', 'old',
  'fix', 'fixes', 'fixed', 'bug', 'bugfix', 'issue', 'error', 'code', 'file',
  'files', 'line', 'lines', 'test', 'tests', 'make', 'made',
])

/** Coerce a persisted/caller value to a finite, non-negative integer. */
function intOrZero(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.max(0, Math.floor(value))
}

function nonEmptyString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** Split a path into normalized segments (backslashes, `./`, case, empties). */
function pathSegments(value: unknown): string[] {
  const raw = nonEmptyString(value)
  if (!raw) return []
  return raw
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .toLowerCase()
    .split('/')
    .filter((part) => part.length > 0 && part !== '.')
}

function basename(segments: string[]): string {
  return segments.length > 0 ? segments[segments.length - 1] ?? '' : ''
}

/**
 * Normalize one caller-supplied finding. The tool accepts the transcript's
 * `ObsFinding` shape (`summary` / `failure_scenario` / `suggested_fix`) plus
 * the common aliases (`message` / `text` / `description` / `findingSummary`).
 * Returns null when the object carries no usable signal at all.
 */
export function normalizeExperienceFinding(raw: unknown): ExperienceFinding | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  const dimension = nonEmptyString(value.dimension)
  const severity = nonEmptyString(value.severity).toLowerCase()
  const file = nonEmptyString(value.file) || nonEmptyString(Array.isArray(value.files) ? value.files[0] : '')
  const line = intOrZero(value.line) || null
  const tagText = Array.isArray(value.tags)
    ? value.tags.filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0).join(' ')
    : ''
  const text = [
    nonEmptyString(value.summary),
    nonEmptyString(value.message),
    nonEmptyString(value.text),
    nonEmptyString(value.description),
    nonEmptyString(value.findingSummary),
    nonEmptyString(value.failure_scenario),
    nonEmptyString(value.suggested_fix),
    tagText,
  ]
    .filter(Boolean)
    .join(' ')

  // A finding with no dimension, no file and no prose cannot be matched; it is
  // not an error, just noise in the caller's array.
  if (!dimension && !file && !text) return null
  return { dimension, severity, file, line, text }
}

/** Case/camelCase/snake-aware token set, stopwords and 1–2 char noise removed. */
function tokenize(text: string): Set<string> {
  const tokens = new Set<string>()
  if (!text) return tokens
  const split = text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .match(/[a-z0-9]+|[\u4e00-\u9fff]{2,}/gu)
  if (!split) return tokens
  for (const token of split) {
    if (token.length < 3 && !/[\u4e00-\u9fff]/.test(token)) continue
    if (STOPWORDS.has(token)) continue
    tokens.add(token)
  }
  return tokens
}

/** Whether two tokens are equal or one is a short inflection-ish prefix. */
function tokensRelated(a: string, b: string): boolean {
  if (a === b) return true
  if (/[\u4e00-\u9fff]/.test(a) || /[\u4e00-\u9fff]/.test(b)) return false
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  if (short.length < 4) return false
  return long.startsWith(short) && long.length - short.length <= 3
}

/** Distinct finding tokens related to any entry token. */
function sharedTokens(findingText: string, entryText: string): string[] {
  const entryTokens = [...tokenize(entryText)]
  const shared = new Set<string>()
  for (const token of tokenize(findingText)) {
    if (entryTokens.some((other) => tokensRelated(token, other))) shared.add(token)
  }
  return [...shared].sort()
}

/**
 * Best path overlap between the finding's file and the entry's files.
 * Exact path 25, same basename 18, ancestor/descendant 14, two shared
 * segments 12, one shared segment in multi-segment paths 6.
 */
function pathOverlap(findingFile: string, entryFiles: unknown): number {
  const target = pathSegments(findingFile)
  if (target.length === 0) return 0
  if (!Array.isArray(entryFiles)) return 0
  let best = 0
  for (const raw of entryFiles) {
    const candidate = pathSegments(raw)
    if (candidate.length === 0) continue
    if (candidate.join('/') === target.join('/')) {
      best = Math.max(best, 25)
      continue
    }
    if (basename(candidate) === basename(target)) {
      best = Math.max(best, 18)
      continue
    }
    const candidatePath = candidate.join('/')
    const targetPath = target.join('/')
    // An ancestor directory contains the other path as a prefix (not suffix):
    // `src/components` owns `src/components/button.tsx`.
    if (candidatePath.startsWith(`${targetPath}/`) || targetPath.startsWith(`${candidatePath}/`)) {
      best = Math.max(best, 14)
      continue
    }
    const shared = candidate.filter((part) => target.includes(part)).length
    if (shared >= 2) best = Math.max(best, 12)
    else if (shared === 1 && Math.min(candidate.length, target.length) > 1) best = Math.max(best, 6)
  }
  return best
}

/** Clamp a knob to an integer range. */
function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.floor(value)))
}

/** Score one (entry, finding) pair. Pure and total. */
export function scoreExperienceMatch(
  entry: ExperienceEntry,
  finding: ExperienceFinding,
): { score: number; reasons: string[]; matchedFields: string[] } {
  const reasons: string[] = []
  const matchedFields: string[] = []
  let score = 0

  const entryDimension = nonEmptyString(entry.dimension)
  if (entryDimension && finding.dimension && entryDimension.toLowerCase() === finding.dimension.toLowerCase()) {
    score += 35
    matchedFields.push('dimension')
    reasons.push(`dimension: ${entryDimension}`)
  }

  const overlap = pathOverlap(finding.file, entry.files)
  if (overlap > 0) {
    score += overlap
    matchedFields.push('file')
    reasons.push(`file: ${finding.file}`)
  }

  if (entry.severity && finding.severity && String(entry.severity).toLowerCase() === finding.severity) {
    score += 10
    matchedFields.push('severity')
    reasons.push(`severity: ${entry.severity}`)
  }

  const entryText = [
    nonEmptyString(entry.pattern),
    nonEmptyString(entry.description),
    nonEmptyString(entry.findingSummary),
    nonEmptyString(entry.verifiedFix),
  ]
    .filter(Boolean)
    .join(' ')
  const shared = sharedTokens(finding.text, entryText)
  if (shared.length > 0) {
    // Six points per shared term, plus a phrase bonus when the whole pattern
    // appears verbatim in the finding prose. Capped so text alone cannot
    // outrank a dimension + file match.
    let textScore = Math.min(24, shared.length * 6)
    const pattern = nonEmptyString(entry.pattern).toLowerCase()
    if (pattern.length >= 6 && finding.text.toLowerCase().includes(pattern)) textScore += 6
    textScore = Math.min(30, textScore)
    score += textScore
    matchedFields.push('text')
    reasons.push(`shared terms: ${shared.slice(0, 4).join(', ')}`)
  }

  const entryTags = Array.isArray(entry.tags)
    ? entry.tags.filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0)
    : []
  const findingLower = finding.text.toLowerCase()
  const tagHits = entryTags.filter((tag) => tag.length >= 2 && findingLower.includes(tag.toLowerCase()))
  if (tagHits.length > 0) {
    score += Math.min(9, tagHits.length * 3)
    matchedFields.push('tag')
    reasons.push(`tags: ${tagHits.slice(0, 3).join(', ')}`)
  }

  const hits = intOrZero(entry.hitCount)
  if (hits >= 2) {
    const bonus = Math.min(5, Math.floor(hits / 2))
    score += bonus
    matchedFields.push('hits')
    reasons.push(`previously hit ${hits}×`)
  }

  return { score: Math.min(100, score), reasons, matchedFields }
}

/**
 * Rank the bank against every finding.
 *
 * Each finding keeps its best `perFinding` entries (score ≥ `minScore`), then
 * the combined list is sorted by score, finding order, and hit count and cut to
 * `limit`. The result is deterministic for identical inputs.
 */
export function matchExperiences(
  entries: readonly ExperienceEntry[],
  findings: readonly ExperienceFinding[],
  options: ExperienceMatchOptions = {},
): ExperienceMatch[] {
  // `limit: 0` / `perFinding: 0` mean "return none" rather than silently
  // returning one match; bad types fall back to the documented defaults.
  const limit = clampInt(options.limit, 50, 0, 100)
  const perFinding = clampInt(options.perFinding, 3, 0, 10)
  const minScore = clampInt(options.minScore, 1, 0, 100)
  const usableEntries = Array.isArray(entries)
    ? entries.filter((entry): entry is ExperienceEntry => {
        if (!entry || typeof entry !== 'object') return false
        return Boolean(nonEmptyString(entry.dimension) || nonEmptyString(entry.pattern) || nonEmptyString(entry.description))
      })
    : []

  const matches: ExperienceMatch[] = []
  findings.forEach((finding, findingIndex) => {
    if (!finding || typeof finding !== 'object') return
    const ranked: ExperienceMatch[] = []
    for (const entry of usableEntries) {
      const scored = scoreExperienceMatch(entry, finding)
      if (scored.score >= minScore) {
        ranked.push({ findingIndex, entry, ...scored })
      }
    }
    ranked.sort(
      (a, b) =>
        b.score - a.score ||
        intOrZero(b.entry.hitCount) - intOrZero(a.entry.hitCount) ||
        String(a.entry.id).localeCompare(String(b.entry.id)),
    )
    matches.push(...ranked.slice(0, perFinding))
  })

  matches.sort(
    (a, b) =>
      b.score - a.score ||
      a.findingIndex - b.findingIndex ||
      intOrZero(b.entry.hitCount) - intOrZero(a.entry.hitCount) ||
      String(a.entry.id).localeCompare(String(b.entry.id)),
  )
  return matches.slice(0, limit)
}
