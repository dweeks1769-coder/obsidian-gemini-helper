import { CUT } from "./vaultCopyCore";
import type { PhoneFiles } from "./vaultSaveCore";

/** The Tweaker was copied on Dec 30, 2026 at 1:34 PM. Anything older than this is already in it. */
export const COPIED_AT = Date.parse("2026-12-30T13:00:00-08:00");
/** What was in the Tweaker before an update, if it isn't something an update put there. Nothing gets lost. */
export const KEPT = "Before the update";
const STAYS = /(^|\/)(\.git|\.trash|settings backups|sa files)\//i;
/** Only a plugin's own program. The Tweaker keeps its own settings, its look, and its list of plugins that are on. */
const PROGRAM = ["main.js", "manifest.json", "styles.css"];

export interface Marks { at: number; wrote: Record<string, string> }
export interface Source { path: string; mtime: number }

export const freshMarks = (saved: unknown): Marks => {
  const { at, wrote } = (saved ?? {}) as Partial<Marks>;
  return typeof at === "number" && typeof wrote === "object" && wrote !== null ? { at, wrote: { ...wrote } } : { at: COPIED_AT, wrote: {} };
};

/** A short fingerprint, so an update knows its own work when it sees it again. */
export function print(bytes: Uint8Array): string {
  let hash = 2166136261;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 16777619);
  return `${bytes.length}-${(hash >>> 0).toString(36)}`;
}

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, at) => byte === b[at]);
const safe = (path: string) => !!path && !path.startsWith("/") && !path.split("/").includes("..");

/** The notes that changed since the last update. */
export const changedSince = (files: Source[], at: number): string[] =>
  files.filter(({ path, mtime }) => mtime >= at && safe(path) && !STAYS.test(path) && !path.startsWith(`${KEPT}/`)).map(({ path }) => path);

/** The programs of the plugins that both vaults have, and never the two that sync. */
export function programs(configDir: string, folders: string[]): string[] {
  return folders.map(folder => folder.slice(folder.lastIndexOf("/") + 1)).filter(id => id && !CUT.includes(id.toLowerCase()))
    .flatMap(id => PROGRAM.map(file => `${configDir}/plugins/${id}/${file}`));
}

/**
 * One way only: it reads from this vault and writes in the other one, and there's nothing in here that writes back
 * ("Updates go one way only, from the Workshop Vault to the Tweaker Vault. Nothing ever gets copied back." Yes from Darren, Dec 30, 2026, 4:08 PM).
 * It never deletes anything.
 */
export async function pushTo(phone: PhoneFiles, place: string, read: (path: string) => Promise<ArrayBuffer>, notes: string[], tools: string[], marks: Marks, day: string): Promise<{ wrote: number; kept: number }> {
  if (!await phone.exists(place)) throw new Error("It isn't on this iPhone.");
  const made = new Set<string>([place]);
  const folder = async (path: string): Promise<void> => {
    if (made.has(path)) return;
    await folder(path.slice(0, path.lastIndexOf("/")));
    if (!await phone.exists(path)) await phone.mkdir(path);
    made.add(path);
  };
  const save = async (path: string, bytes: Uint8Array) => {
    const to = `${place}/${path}`;
    await folder(to.slice(0, to.lastIndexOf("/")));
    await phone.writeBinary(to, bytes.slice().buffer as ArrayBuffer);
    if (!same(new Uint8Array(await phone.readBinary(to)), bytes)) throw new Error("A file didn't get saved.");
  };
  let wrote = 0, kept = 0;
  const one = async (path: string, note: boolean) => {
    if (!safe(path)) throw new Error("Something would land outside the vault.");
    const bytes = new Uint8Array(await read(path)), to = `${place}/${path}`;
    if (await phone.exists(to)) {
      const old = new Uint8Array(await phone.readBinary(to));
      if (same(old, bytes)) return;
      if (note && marks.wrote[path] !== print(old)) {
        await save(`${KEPT}/${day}/${path}`, old);
        kept++;
      }
    }
    await save(path, bytes);
    if (note) marks.wrote[path] = print(bytes);
    wrote++;
  };
  for (const path of notes) await one(path, true);
  for (const path of tools) await one(path, false);
  return { wrote, kept };
}
