import { normalizePath, requestUrl, type Plugin } from "obsidian";

/** Dutch, from our own GitHub, pinned to one save of it so he can't change underneath us. */
const DUTCH = {
  url: "https://raw.githubusercontent.com/dweeks1769-coder/obsidian-gemini-helper/9d39826fe283b32552dfa03a247b965705e2b234/assets/people/dutch.glb",
  file: "dutch.glb",
  sha256: "3f209c7a247cb7491bb4037133016f028b0159bbd7d81fc4a5b1abd73821b4e1",
};

export async function fingerprint(bytes: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

/** Dutch's file. It downloads once, the first time a room needs him, and then stays on the phone. */
export async function dutchFile({ app, manifest }: Plugin): Promise<ArrayBuffer> {
  const { adapter } = app.vault;
  const folder = normalizePath(`${manifest.dir ?? `${app.vault.configDir}/plugins/${manifest.id}`}/people`);
  const path = `${folder}/${DUTCH.file}`;
  if (await adapter.exists(path)) {
    const saved = await adapter.readBinary(path);
    if (await fingerprint(saved) === DUTCH.sha256) return saved;
  }
  const bytes = (await requestUrl({ url: DUTCH.url })).arrayBuffer;
  if (await fingerprint(bytes) !== DUTCH.sha256) throw new Error("Dutch's file didn't arrive whole.");
  if (!await adapter.exists(folder)) await adapter.mkdir(folder);
  await adapter.writeBinary(path, bytes);
  return bytes;
}
