import type { App, Plugin } from "obsidian";
import { examine, goodRun, landed, readSuspects, type Destination, type FileRecord, type Mapping } from "./syncMemoryCore";

const ID = "easy-git";
/** The version whose code this was checked against. Any other one is left alone until it has been read too. */
const CHECKED = "2.0.1";
const SUSPECTS_KEY = "rpg-engine-sync-suspects";
/** Set once the banners have been turned down, so his own later choice is never changed back. */
const QUIET_KEY = "rpg-engine-sync-quiet";

/** The few parts of Easy Git this uses. Its sign-in is never read: saving goes through Easy Git's own save. */
interface EasyGit {
  manifest?: { version?: string };
  settings?: { mappings?: Mapping[]; syncLog?: unknown; notificationLevel?: string; showNotifications?: boolean };
  isSyncing?: (id: string) => boolean;
  scanLocalShas?: (mapping: Mapping) => Promise<Record<string, FileRecord>>;
  saveSettings?: () => Promise<void>;
  engine?: Engine;
}
type Bring = (mapping: Mapping, destination: Destination, action: unknown, ...rest: unknown[]) => Promise<unknown>;
interface Engine { applyPullModify?: Bring }
type Stat = (mapping: Mapping, path: string) => { size: number; mtime: number } | undefined;

/** Writes each note into Easy Git's memory the moment it comes in. Returns how to take this off again, or nothing when that part of Easy Git isn't there. */
export function writeLandings(git: EasyGit, stat: Stat): (() => void) | undefined {
  const { engine } = git, bring = engine?.applyPullModify;
  if (!engine || typeof bring !== "function" || !git.saveSettings) return undefined;
  const ours: Bring = async (mapping, destination, action, ...rest) => {
    const result = await bring.call(engine, mapping, destination, action, ...rest);
    // The note is in either way. Trouble here must never stop his sync.
    try {
      const { path } = action as { path: string };
      if (landed(mapping, destination, action, stat(mapping, path))) await git.saveSettings?.();
    } catch (error) {
      console.error("Couldn't write down a note that landed", error);
    }
    return result;
  };
  engine.applyPullModify = ours;
  return () => { if (engine.applyPullModify === ours) engine.applyPullModify = bring; };
}

function find(app: App): EasyGit | undefined {
  const { plugins } = app as App & { plugins?: { plugins?: Record<string, EasyGit | undefined> } };
  const git = plugins?.plugins?.[ID];
  return git?.manifest?.version === CHECKED ? git : undefined;
}

/** With a sync every 30 seconds, a banner for each one is always in the way. Easy Git's own "Errors only" keeps the ones that matter. True when it's settled. */
export async function quietBanners(git: EasyGit): Promise<boolean> {
  const { settings } = git;
  if (!settings || !git.saveSettings || !Array.isArray(settings.mappings)) return false;
  if (settings.mappings.some(({ id }) => git.isSyncing?.(id))) return false;
  const level = settings.notificationLevel ?? (settings.showNotifications === false ? "off" : "all");
  if (level !== "all") return true;
  settings.notificationLevel = "errors";
  settings.showNotifications = true;
  await git.saveSettings();
  return true;
}

/** Looks at one folder after a clean sync, and returns how many fingerprints it corrected. */
export async function mendFolder(git: EasyGit, mapping: Mapping, load: () => unknown, store: (value: unknown) => void): Promise<number> {
  const { settings } = git;
  if (!settings || !git.isSyncing || !git.scanLocalShas || !git.saveSettings) return 0;
  const run = goodRun(mapping, settings.syncLog);
  const state = mapping.destinations[0]?.lastSyncState;
  if (!run || !state || git.isSyncing(mapping.id)) return 0;
  const local = await git.scanLocalShas(mapping);
  // Reading the notes takes a moment. If a sync ran meanwhile, this look proves nothing.
  if (git.isSyncing(mapping.id) || goodRun(mapping, settings.syncLog)?.timestamp !== run.timestamp || mapping.destinations[0]?.lastSyncState !== state) return 0;
  const all = load();
  const kept = typeof all === "object" && all !== null && !Array.isArray(all) ? all as Record<string, unknown> : {};
  const { fixes, suspects } = examine(state.files, local, run, readSuspects(kept[mapping.id]), Date.now());
  // No waiting from the check above to here, so a sync can't start halfway through.
  Object.assign(state.files, fixes);
  store({ ...kept, [mapping.id]: suspects });
  const count = Object.keys(fixes).length;
  if (count) await git.saveSettings();
  return count;
}

/** Keeps Easy Git's memory right, so an old copy on the phone can't win over a newer one on GitHub. */
export function registerSyncMemory(plugin: Plugin): void {
  const { app } = plugin;
  const looked = new Map<string, number>();
  let busy = false;
  /** The Easy Git this is on, since an update to it makes a new one. */
  let on: EasyGit | undefined, off: (() => void) | undefined;
  plugin.register(() => { off?.(); });
  const stat: Stat = ({ vaultFolder = "" }, path) => app.vault.getFileByPath([vaultFolder.replace(/^\/+|\/+$/g, ""), path].filter(Boolean).join("/"))?.stat;
  const look = async () => {
    const git = find(app);
    if (git && git !== on && git.engine) {
      off?.();
      on = git;
      off = writeLandings(git, stat);
      if (!off) console.error("Couldn't find the part of Easy Git that brings notes in");
    }
    if (busy || !git || !Array.isArray(git.settings?.mappings)) return;
    busy = true;
    try {
      if (app.loadLocalStorage(QUIET_KEY) !== "1" && await quietBanners(git)) app.saveLocalStorage(QUIET_KEY, "1");
      for (const mapping of git.settings.mappings) {
        const run = goodRun(mapping, git.settings.syncLog);
        // One look for each finished sync is enough.
        if (!run || looked.get(mapping.id) === run.timestamp || git.isSyncing?.(mapping.id)) continue;
        looked.set(mapping.id, run.timestamp);
        const count = await mendFolder(git, mapping, () => app.loadLocalStorage(SUSPECTS_KEY), value => { app.saveLocalStorage(SUSPECTS_KEY, value); });
        if (count) console.debug(`Corrected Easy Git's memory of ${count} notes`);
      }
    } catch (error) {
      console.error("Couldn't check Easy Git's memory", error instanceof Error ? error.message : "unknown reason");
    } finally {
      busy = false;
    }
  };
  plugin.registerInterval(window.setInterval(() => { void look(); }, 15_000));
}
