/** The part of Obsidian's own phone file system this needs. It has no way to delete anything, on purpose. */
export interface PhoneFiles {
  exists(path: string): Promise<boolean>;
  mkdir(path: string): Promise<unknown>;
  writeBinary(path: string, data: ArrayBuffer): Promise<unknown>;
  readBinary(path: string): Promise<ArrayBuffer>;
  rename(from: string, to: string): Promise<unknown>;
}

/** Where the new vault goes: right beside this one, never in it. "full" is where the phone keeps the file named "probe" in this vault. */
export function besideThis(full: string, probe: string, name: string): string {
  const root = full.endsWith(`/${probe}`) ? full.slice(0, -probe.length - 1).replace(/\/+$/, "") : "";
  if (!root || !name || /[/\\]|^\./.test(name)) throw new Error("Couldn't tell where this vault is.");
  const place = root.slice(0, root.lastIndexOf("/") + 1) + name;
  if (place.toLowerCase() === root.toLowerCase()) throw new Error("That's the vault you're in.");
  return place;
}

/**
 * Saves the finished copy as a vault of its own. It's written under another name and only gets its real name once every file is there,
 * so half a copy never passes for a whole one. The vault he's in is never touched (Darren, Dec 30, 2026).
 */
export async function saveBeside(phone: PhoneFiles, place: string, name: string, files: Record<string, Uint8Array>, saved: (count: number) => void = () => { /* nobody's watching */ }): Promise<void> {
  if (await phone.exists(place)) throw new Error(`There's already a ${name} on this iPhone.`);
  const parts = `${place} (not finished)`;
  const paths = Object.keys(files);
  if (!paths.length || paths.some(path => !path.startsWith(`${name}/`) || path.split("/").includes(".."))) throw new Error("Something landed outside the copy's own folder.");
  const spot = (path: string) => parts + path.slice(name.length);
  const made = new Set<string>();
  const folder = async (path: string): Promise<void> => {
    if (made.has(path)) return;
    if (path !== parts) await folder(path.slice(0, path.lastIndexOf("/")));
    if (!await phone.exists(path)) await phone.mkdir(path);
    made.add(path);
  };
  let count = 0;
  for (const path of paths) {
    const to = spot(path);
    await folder(to.slice(0, to.lastIndexOf("/")));
    await phone.writeBinary(to, files[path].slice().buffer as ArrayBuffer);
    saved(++count);
  }
  for (const path of paths) if (!await phone.exists(spot(path))) throw new Error("Some files didn't get saved.");
  // The list of plugins that are on is what keeps the syncing out, so it's read back.
  const list = paths.find(path => path.endsWith("/community-plugins.json"));
  if (list) {
    const back = new Uint8Array(await phone.readBinary(spot(list)));
    if (back.length !== files[list].length || back.some((byte, at) => byte !== files[list][at])) throw new Error("Some files didn't get saved.");
  }
  if (await phone.exists(place)) throw new Error(`There's already a ${name} on this iPhone.`);
  await phone.rename(parts, place);
  if (!await phone.exists(place)) throw new Error("Some files didn't get saved.");
}
