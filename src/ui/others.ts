import { requestUrl, type App } from "obsidian";
import { behindList, type Installed, type Watched } from "./othersCore";

const KEY = "rpg-engine-other-versions";
/** New versions of other people's plugins aren't in a hurry. */
const EVERY_MS = 6 * 3_600_000;
interface Seen { at: number; newest: Record<string, string> }
let watched: Watched[] = [];
let looking = false;

function seen(app: App): Seen {
  const saved = app.loadLocalStorage(KEY) as Partial<Seen> | null;
  return typeof saved?.at === "number" && saved.newest && typeof saved.newest === "object" ? { at: saved.at, newest: saved.newest } : { at: 0, newest: {} };
}

/** The outside plugins he has switched on that have a newer version out. Undefined until they've been looked up. */
export function behind(app: App): string[] | undefined {
  const { newest } = seen(app);
  if (!watched.some(({ id }) => newest[id])) return undefined;
  const { plugins } = app as App & { plugins?: { manifests?: Record<string, Installed>; enabledPlugins?: Set<string> } };
  const on = Object.values(plugins?.manifests ?? {}).filter(({ id }) => plugins?.enabledPlugins?.has(id) && watched.some(one => one.id === id));
  return behindList(on, newest);
}

/** Looks up the newest version of each one. It only looks. Nothing is ever put in, because Claude vets those first. */
export async function lookAtOthers(app: App, list: Watched[]): Promise<void> {
  const added = list.some(({ id }) => !watched.some(one => one.id === id));
  watched = list;
  const before = seen(app);
  const missing = added && list.some(({ id }) => !before.newest[id]);
  if (looking || !list.length || (!missing && Date.now() - before.at < EVERY_MS)) return;
  looking = true;
  try {
    const newest = { ...before.newest };
    await Promise.all(list.map(async ({ id, repo }) => {
      try {
        const { id: found, version } = JSON.parse((await requestUrl({ url: `https://github.com/${repo}/releases/latest/download/manifest.json` })).text) as { id?: unknown; version?: unknown };
        if (found === id && typeof version === "string") newest[id] = version;
      } catch (error) { console.error(`Couldn't look up ${id}`, error); }
    }));
    app.saveLocalStorage(KEY, { at: Date.now(), newest });
  } finally { looking = false; }
}
