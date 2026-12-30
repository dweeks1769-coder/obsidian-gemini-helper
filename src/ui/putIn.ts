import { normalizePath, requestUrl, type App } from "obsidian";
import { claudeFolder } from "./phoneMap";
import { FILES, fetchPutIn, type Parts, type PutIn } from "./putInCore";
import { untilClear } from "./selfUpdate";

const RETRY_MS = 3 * 60_000;
const TRIES = 3;
const tried = new Map<string, { at: number; count: number }>();
let running = false;

interface Plugins {
  manifests?: Record<string, { name: string; version: string; dir?: string } | undefined>;
  enabledPlugins?: Set<string>;
  loadManifests?: () => Promise<void>;
  disablePlugin?: (id: string) => Promise<unknown>;
  enablePlugin?: (id: string) => Promise<unknown>;
}

const fingerprint = async (bytes: ArrayBuffer) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), byte => byte.toString(16).padStart(2, "0")).join("");

/** Claude reads this, so nobody has to say how it went. */
async function report(app: App, line: string): Promise<void> {
  const path = normalizePath(`${claudeFolder(app)}/Workspace/Plugin Updates.md`);
  const { adapter } = app.vault;
  const before = await adapter.exists(path) ? await adapter.read(path) : "# PLUGIN UPDATES\n";
  await adapter.write(path, `${before.trimEnd()}\n\n- ${new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}: ${line}\n`);
}

/**
 * Puts in an outside plugin's update that Claude has checked, and starts it again (Darren, Dec 30, 2026: "take care of that").
 * Its settings are never touched. If the new version won't start, the old one goes right back.
 */
export async function putInUpdates(app: App, list: PutIn[], clear: () => boolean, say: (words: string) => void): Promise<void> {
  const { plugins } = app as App & { plugins?: Plugins };
  if (running || !plugins?.loadManifests || !plugins.disablePlugin || !plugins.enablePlugin) return;
  const now = Date.now();
  const item = list.find(({ id, version }) => {
    const here = plugins.manifests?.[id], last = tried.get(`${id} ${version}`);
    return !!here && here.version !== version && (!last || last.count < TRIES && now - last.at >= RETRY_MS);
  });
  const here = item && plugins.manifests?.[item.id];
  if (!item || !here) return;
  running = true;
  const key = `${item.id} ${item.version}`;
  tried.set(key, { at: now, count: (tried.get(key)?.count ?? 0) + 1 });
  const { adapter } = app.vault;
  const folder = here.dir ?? `${app.vault.configDir}/plugins/${item.id}`, was = here.version, on = !!plugins.enabledPlugins?.has(item.id);
  const write = async (parts: Partial<Parts>) => { for (const name of FILES) if (parts[name] !== undefined) await adapter.write(`${folder}/${name}`, parts[name]); };
  const restart = async () => {
    await plugins.loadManifests?.();
    if (!on) return;
    await plugins.disablePlugin?.(item.id);
    if (await plugins.enablePlugin?.(item.id) === false) throw new Error("It wouldn't start.");
  };
  try {
    const fresh = await fetchPutIn(item, async url => {
      const { text, arrayBuffer } = await requestUrl({ url });
      return { text, bytes: arrayBuffer };
    }, fingerprint);
    await untilClear(clear, () => new Promise(resolve => { window.setTimeout(resolve, 1000); }));
    const old: Partial<Parts> = {};
    for (const name of FILES) if (await adapter.exists(`${folder}/${name}`)) old[name] = await adapter.read(`${folder}/${name}`);
    try {
      await write(fresh);
      await restart();
    } catch (error) {
      await write(old);
      await restart();
      throw error;
    }
    say(`${here.name} is updated to ${item.version}.`);
    await report(app, `✅ ${here.name} went from ${was} to ${plugins.manifests?.[item.id]?.version ?? item.version}, and it's ${plugins.enabledPlugins?.has(item.id) ? "on" : "off"}.`);
  } catch (error) {
    await report(app, `⚠️ ${here.name} ${item.version} didn't go in. ${error instanceof Error ? error.message : String(error)} It's still on ${plugins.manifests?.[item.id]?.version ?? was}.`);
  } finally { running = false; }
}
