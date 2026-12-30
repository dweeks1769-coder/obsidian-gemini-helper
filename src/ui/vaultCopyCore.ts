import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

/** The syncing that never goes in the copy. Either one could put the copy's old notes over the real ones. */
export const CUT = ["air-sync", "easy-git"];
const SYNCING = /air[-_ ]?sync|easy[-_ ]?git/i;
/** Folders that stay behind: git's own, the trash, and saved settings that could put the syncing back. */
const STAYS = new Set([".git", ".trash", "settings backups", "sa files"]);
const BRAT = "obsidian42-brat";
/** Blue, so it can't be mixed up with the orange of the real one. */
const ACCENT = "#2f7dff";

/** All the copy may do to the real vault. There's no way to write in here on purpose. */
export interface Reader {
  list(path: string): Promise<{ files: string[]; folders: string[] }>;
  readBinary(path: string): Promise<ArrayBuffer>;
  exists(path: string): Promise<boolean>;
}

type Settings = Record<string, unknown>;
const last = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const isCut = (id: unknown) => typeof id === "string" && CUT.includes(id.trim().toLowerCase());
const parse = (bytes: Uint8Array): unknown => JSON.parse(strFromU8(bytes).replace(/^\uFEFF/, ""));
const pack = (value: unknown) => strToU8(JSON.stringify(value, null, 2));

function settings(bytes: Uint8Array, what: string): Settings {
  const value = parse(bytes);
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`Couldn't read ${what}.`);
  return value as Settings;
}

function pluginsOn(bytes: Uint8Array): unknown[] {
  const value = parse(bytes);
  if (!Array.isArray(value)) throw new Error("Couldn't read the list of plugins that are on.");
  return value;
}

/** BRAT without the syncing plugins on any of its lists, and with its updates at startup off, so it can't bring them back. */
export function cutBrat(data: Settings): Settings {
  const lists = Object.entries(data).map(([key, value]) => [key, Array.isArray(value) ? value.filter(entry => !SYNCING.test(JSON.stringify(entry))) : value] as const);
  return { ...Object.fromEntries(lists), updateAtStartup: false };
}

/** Is this plugin folder one of the two? Its manifest decides, and its name does too. */
async function isSyncing(reader: Reader, folder: string): Promise<boolean> {
  if (isCut(last(folder))) return true;
  const manifest = `${folder}/manifest.json`;
  if (!await reader.exists(manifest)) return false;
  return isCut(settings(new Uint8Array(await reader.readBinary(manifest)), manifest).id);
}

/** Packs a copy of the vault. It only reads, and the two syncing plugins are never picked up at all. */
export async function packCopy(reader: Reader, configDir: string, name: string, copied: (count: number) => void = () => { /* nobody's watching */ }): Promise<{ zip: Uint8Array; count: number }> {
  const files: Record<string, Uint8Array> = {};
  const plugins = `${configDir}/plugins`;
  const seen = new Set<string>();
  let count = 0;
  const take = async (path: string) => {
    let bytes: Uint8Array;
    try { bytes = new Uint8Array(await reader.readBinary(path)); } catch (error) {
      // A sync can take a note away halfway through. Anything still there has to be readable.
      if (!await reader.exists(path)) return;
      throw error;
    }
    if (path === `${configDir}/community-plugins.json`) bytes = pack(pluginsOn(bytes).filter(id => !isCut(id)));
    if (path === `${plugins}/${BRAT}/data.json`) bytes = pack(cutBrat(settings(bytes, "BRAT's settings")));
    if (path === `${configDir}/appearance.json`) bytes = pack({ ...settings(bytes, "the look"), accentColor: ACCENT });
    files[`${name}/${path}`] = bytes;
    count++;
    copied(count);
  };
  const walk = async (folder: string) => {
    if (seen.has(folder)) return;
    seen.add(folder);
    const here = await reader.list(folder);
    for (const file of here.files) await take(file.replace(/^\/+/, ""));
    for (const raw of here.folders) {
      const inner = raw.replace(/^\/+/, "");
      if (STAYS.has(last(inner).toLowerCase())) continue;
      if (inner.startsWith(`${plugins}/`) && !inner.slice(plugins.length + 1).includes("/") && await isSyncing(reader, inner)) continue;
      await walk(inner);
    }
  };
  await walk("/");
  // The hidden folder doesn't always show up in the list.
  await walk(configDir);
  // Not squeezed: it's quicker, and it's only going from one folder on the phone to another.
  return { zip: zipSync(files, { level: 0 }), count };
}

/** Opens the finished copy again and makes sure neither one is in it. Throws when anything's off, so a bad copy never gets out. */
export function proveCopy(zip: Uint8Array, configDir: string, name: string, count: number): void {
  const config = `${name}/${configDir}`, plugins = `${config}/plugins/`;
  const names: string[] = [];
  const opened = unzipSync(zip, {
    filter: ({ name: path }) => {
      names.push(path);
      return path === `${config}/community-plugins.json` || path === `${plugins}${BRAT}/data.json` || (path.startsWith(plugins) && path.endsWith("/manifest.json"));
    },
  });
  if (!count || names.length !== count) throw new Error("Some files are missing from the copy.");
  if (!names.some(path => path.startsWith(`${config}/`))) throw new Error("The settings folder is missing from the copy.");
  if (names.some(path => !path.startsWith(`${name}/`))) throw new Error("Something landed outside the copy's own folder.");
  if (names.some(path => path.startsWith(plugins) && isCut(path.slice(plugins.length).split("/")[0]))) throw new Error("A syncing plugin got into the copy.");
  for (const [path, bytes] of Object.entries(opened)) {
    if (path.endsWith("/manifest.json") && isCut(settings(bytes, path).id)) throw new Error("A syncing plugin got into the copy.");
    if (path === `${config}/community-plugins.json` && pluginsOn(bytes).some(isCut)) throw new Error("A syncing plugin is still turned on in the copy.");
    if (path === `${plugins}${BRAT}/data.json`) {
      const brat = settings(bytes, "BRAT's settings");
      if (brat.updateAtStartup !== false || Object.values(brat).some(value => Array.isArray(value) && SYNCING.test(JSON.stringify(value)))) throw new Error("BRAT could still bring the syncing back.");
    }
  }
}
