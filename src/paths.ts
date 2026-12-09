/**
 * Shared filesystem layout for the iterate plugin's runtime state.
 *
 * All runtime artifacts live under `<projectRoot>/.iterate/`:
 *   .iterate/decision-log.jsonl   — append-only decision log
 *   .iterate/fixes/               — fix system: backups + fix registry
 *   .iterate/checkpoint.json      — iteration checkpoint (resume support)
 *
 * Kept separate from config-loader so every tool points at the same dirs.
 */

import { join } from 'node:path'

/** Runtime state root for a project (e.g. `<projectRoot>/.iterate`). */
export function iterateDir(projectRoot: string): string {
  return join(projectRoot, '.iterate')
}

/** Fix-system directory (backups + registry). */
export function fixesDir(projectRoot: string): string {
  return join(iterateDir(projectRoot), 'fixes')
}

/** Fix-registry file (JSON). */
export function fixRegistryPath(projectRoot: string): string {
  return join(fixesDir(projectRoot), 'registry.json')
}

/** Fix-backup file for one fix id + timestamp. */
export function fixBackupPath(projectRoot: string, id: string, timestamp: string): string {
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, '_')
  return join(fixesDir(projectRoot), `${safe}_${timestamp.replace(/[:.]/g, '-')}.bak`)
}

/** Iteration checkpoint file (JSON). */
export function checkpointPath(projectRoot: string): string {
  return join(iterateDir(projectRoot), 'checkpoint.json')
}

/** Runtime-observatory transcript file (JSON). */
export function transcriptPath(projectRoot: string): string {
  return join(iterateDir(projectRoot), 'transcript.json')
}

/**
 * Cross-session quality trend archive (JSON). Unlike `transcript.json` — which
 * is overwritten by every capture — this file keeps one point per dsh session
 * so regressions across sessions stay visible.
 */
export function trendArchivePath(projectRoot: string): string {
  return join(iterateDir(projectRoot), 'runs.json')
}

/**
 * Backup written when the trend archive cannot be parsed. Keeping the raw bytes
 * (instead of silently replacing them) lets a user recover hand-edited history.
 */
export function trendArchiveBackupPath(projectRoot: string, timestamp: string): string {
  const safe = timestamp.replace(/[:.]/g, '-')
  return join(iterateDir(projectRoot), `runs.corrupt-${safe}.json`)
}
