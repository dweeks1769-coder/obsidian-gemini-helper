/**
 * Easy Git remembers a fingerprint of every note from the last good sync. When a sync is cut off after notes
 * arrive but before that memory is saved, the note keeps its old fingerprint, and no later sync fixes it.
 * The next time GitHub's copy changes, the phone's older copy then looks like an edit and wins.
 *
 * This finds those fingerprints and corrects them. It only ever touches the memory, never a note.
 * No Obsidian imports here, so every rule can be tested. The shapes match Easy Git 2.0.1's own code.
 */
export interface FileRecord { sha: string; size: number; mtime?: number }
export interface Destination { id: string; lastSyncState?: { files: Record<string, FileRecord> }; encryption?: unknown; pendingCryptoMetaRemoval?: boolean }
export interface Mapping { id: string; vaultFolder?: string; direction: string; paused?: boolean; destinations: Destination[] }
export interface SyncRun { timestamp: number; durationMs: number; destinationId: string; ok: boolean; conflicts: number; filesTouched: number; changedPaths?: string[] }

/** Notes whose fingerprint looked wrong on an earlier look: the note's real fingerprint, and when that was seen. */
export type Suspects = Record<string, { sha: string; seen: number }>;

/** A little room, so a clock that is slightly off never counts as proof. */
const MARGIN = 5000;
const SHA = /^[0-9a-f]{40}$/;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const has = (record: object, path: string) => Object.prototype.hasOwnProperty.call(record, path);
const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const isFile = (value: unknown): value is FileRecord => isRecord(value) && typeof value.sha === "string" && SHA.test(value.sha) && typeof value.size === "number";

export function readSuspects(raw: unknown): Suspects {
  if (!isRecord(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, { sha: string; seen: number }] =>
    isRecord(entry[1]) && typeof entry[1].sha === "string" && SHA.test(entry[1].sha) && isTime(entry[1].seen)));
}

/** The newest sync of this folder, but only when it is one that can prove something. */
export function goodRun(mapping: Mapping, log: unknown): SyncRun | undefined {
  // With two places to sync to, or with encryption, the log can't prove enough.
  if (mapping.direction !== "both" || mapping.paused || mapping.destinations.length !== 1) return undefined;
  const [destination] = mapping.destinations;
  if (destination.encryption || destination.pendingCryptoMetaRemoval || !destination.lastSyncState || !Array.isArray(log)) return undefined;
  const run = log.find((entry: unknown) => isRecord(entry) && entry.destinationId === destination.id) as Partial<SyncRun> | undefined;
  if (!run || run.ok !== true || run.conflicts !== 0 || !isTime(run.timestamp) || typeof run.durationMs !== "number" || run.durationMs < 0) return undefined;
  if (!Array.isArray(run.changedPaths) || run.changedPaths.length !== run.filesTouched) return undefined;
  return run as SyncRun;
}

/**
 * Easy Git leaves a note alone in a clean sync only when it matches its memory or matches GitHub.
 * So a note that was the same before and after a clean sync, wasn't touched by it, and doesn't match the memory,
 * must match GitHub. That takes two looks with a whole sync between them.
 */
export function examine(remembered: Record<string, FileRecord>, local: Record<string, FileRecord>, run: SyncRun, before: Suspects, now: number): { fixes: Record<string, FileRecord>; suspects: Suspects } {
  const fixes: Record<string, FileRecord> = {};
  const suspects: Suspects = {};
  const started = run.timestamp - run.durationMs;
  const changed = run.changedPaths ?? [];
  for (const [path, note] of Object.entries(local)) {
    if (!has(remembered, path) || !isFile(note) || !isFile(remembered[path]) || remembered[path].sha === note.sha) continue;
    const last = has(before, path) ? before[path] : undefined;
    const seen = last?.sha === note.sha && last.seen <= now ? last.seen : now;
    const proven = seen < started - MARGIN
      && isTime(note.mtime) && note.mtime < started - MARGIN
      && !changed.some(item => item.includes(path));
    if (proven) fixes[path] = { sha: note.sha, size: note.size, mtime: note.mtime };
    else suspects[path] = { sha: note.sha, seen };
  }
  return { fixes, suspects };
}

/** His own note goes blank and full again all the time, so it's left alone here, the same as in the vault's own guard. */
export const HIS_NOTE = "Notes to Claude from Darren.md";

/**
 * Easy Git writes its memory only at the very end of a sync. When GitHub moved meanwhile, it starts over, and a note
 * that just came in then looks like his own edit, with a newer time on it, so the older copy wins (seen about ten times
 * in three hours on Jan 1, 2027). This writes the note down the moment it lands. True when it did.
 */
export function landed(mapping: Mapping, destination: Destination | undefined, action: unknown, stat: { size: number; mtime: number } | undefined): boolean {
  if (!isRecord(action) || (action.op !== "pull-add" && action.op !== "pull-modify") || typeof action.path !== "string" || typeof action.remoteSha !== "string" || !SHA.test(action.remoteSha)) return false;
  if (!stat || action.path === HIS_NOTE || mapping.direction !== "both" || mapping.destinations.length !== 1 || destination?.encryption || !destination?.lastSyncState) return false;
  destination.lastSyncState.files[action.path] = { sha: action.remoteSha, size: stat.size, mtime: stat.mtime };
  return true;
}
