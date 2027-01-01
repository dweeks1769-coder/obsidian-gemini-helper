import { requestUrl, type App, type Plugin } from "obsidian";

/** Where this plugin is published. These are plain download links, so GitHub's hourly limit on lookups doesn't apply. */
const RELEASES = "https://github.com/dweeks1769-coder/obsidian-gemini-helper/releases";

/** The new vault's engine. The newest release here is always the old vault's, so it never looks there. Its updates come from the "Put in" line in Claude's note. */
const NEW_VAULT = "rpg-engine";

const numbers = (version: string) => /^\d+\.\d+\.\d+$/.test(version) ? version.split(".").map(Number) : undefined;

/** True only when both are plain versions like 0.1.26 and the first is the newer one. */
export function isNewer(candidate: string, current: string): boolean {
  const a = numbers(candidate), b = numbers(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export interface Files { "main.js": string; "styles.css": string; "manifest.json": string }

/** Downloads one version, or the newest when none is named. Downloads everything and checks it before anything is written, so a dropped connection can't leave half a plugin. */
export async function download(get: (url: string) => Promise<string>, id: string, current: string, now: number, exact = ""): Promise<{ version: string; files?: Files }> {
  // The time on the end asks for a fresh copy instead of one the phone remembers.
  const manifest = await get(`${RELEASES}/${exact ? `download/${exact}` : "latest/download"}/manifest.json?t=${now}`);
  const { id: foundId, version } = JSON.parse(manifest) as { id?: unknown; version?: unknown };
  if (foundId !== id || typeof version !== "string" || !numbers(version) || (exact && version !== exact)) throw new Error("The update on GitHub doesn't look right.");
  if (!isNewer(version, current)) return { version: current };
  const main = await get(`${RELEASES}/download/${version}/main.js`);
  const styles = await get(`${RELEASES}/download/${version}/styles.css`);
  if (main.length < 100_000 || styles.length < 1000) throw new Error("The update didn't download all the way.");
  return { version, files: { "main.js": main, "styles.css": styles, "manifest.json": manifest } };
}

interface Plugins { loadManifests?: () => Promise<void>; disablePlugin?: (id: string) => Promise<void>; enablePlugin?: (id: string) => Promise<void> }

let running = false;

/** How far the last update got. It lives on the phone, so it outlasts a freeze or a restart. */
export const STEP_KEY = "rpg-engine-update-step";
export function stepLine(from: string, step: string, now: Date): string {
  return `${step}. It was on ${from}. ${now.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" })}`;
}

/** Waits for a good moment. The download can take a while, so a screen that was clear at the start may not be by the end. */
export async function untilClear(clear: () => boolean, wait: () => Promise<void>): Promise<void> {
  while (!clear()) await wait();
}

/** Gets the newest version of this plugin and restarts it, once `clear` says nothing would be lost. Returns what happened, in plain words. */
export async function updateSelf(plugin: Plugin, clear: () => boolean = () => true, exact = ""): Promise<string> {
  const { app, manifest } = plugin;
  const { plugins } = app as App & { plugins?: Plugins };
  if (manifest.id === NEW_VAULT && !exact) return `This vault's engine is ${manifest.version}. New ones put themselves in.`;
  if (running) return "Already looking for an update.";
  running = true;
  const step = (words: string) => { app.saveLocalStorage(STEP_KEY, stepLine(manifest.version, words, new Date())); };
  try {
    step("Downloading");
    const { version, files } = await download(async url => (await requestUrl({ url })).text, manifest.id, manifest.version, Date.now(), exact);
    if (!files) { app.saveLocalStorage(STEP_KEY, null); return `You have the newest version, ${version}.`; }
    step(`Got ${version}, waiting for a clear screen`);
    await untilClear(clear, () => new Promise(resolve => { window.setTimeout(resolve, 1000); }));
    step(`Putting ${version} in place`);
    const folder = manifest.dir ?? `${app.vault.configDir}/plugins/${manifest.id}`;
    // The manifest goes last: until it's there, Obsidian still sees the old version and the update runs again.
    for (const name of ["main.js", "styles.css", "manifest.json"] as const) await app.vault.adapter.write(`${folder}/${name}`, files[name]);
    if (!plugins?.disablePlugin || !plugins.enablePlugin) return `Version ${version} is ready. Close Obsidian and open it again.`;
    await plugins.loadManifests?.();
    step(`Restarting into ${version}`);
    await plugins.disablePlugin(manifest.id);
    await plugins.enablePlugin(manifest.id);
    return `Updated to ${version}.`;
  } finally {
    running = false;
  }
}
