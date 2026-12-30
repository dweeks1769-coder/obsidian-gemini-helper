import type { Watched } from "./othersCore";

/** One outside update Claude has checked, tied by its fingerprint to the exact file that was checked. */
export interface PutIn { id: string; version: string; sha: string; repo: string }
export interface Get { (url: string): Promise<{ text: string; bytes: ArrayBuffer }> }
export const FILES = ["main.js", "styles.css", "manifest.json"] as const;
export type Parts = Record<typeof FILES[number], string>;

/** From lines such as "Put in: settings-assistant 0.23.0 <fingerprint>" in Claude's note. Only plugins on the Watch list count. */
export function parsePutIn(note: string, watch: Watched[]): PutIn[] {
  return Array.from(note.matchAll(/^Put in:[ \t]*([a-z0-9-]+)[ \t]+(\d+\.\d+\.\d+)[ \t]+([0-9a-f]{64})[ \t]*\r?$/gm)).flatMap(([, id, version, sha]) => {
    const repo = watch.find(one => one.id === id)?.repo;
    return repo ? [{ id, version, sha, repo }] : [];
  });
}

/** Gets every file and checks it before anything is written. A file that isn't the one Claude checked never goes in. */
export async function fetchPutIn({ id, version, sha, repo }: PutIn, get: Get, fingerprint: (bytes: ArrayBuffer) => Promise<string>): Promise<Parts> {
  const from = `https://github.com/${repo}/releases/download/${version}`;
  const manifest = (await get(`${from}/manifest.json`)).text;
  const found = JSON.parse(manifest) as { id?: unknown; version?: unknown };
  if (found.id !== id || found.version !== version) throw new Error("GitHub sent a different plugin or version.");
  const main = await get(`${from}/main.js`);
  if (await fingerprint(main.bytes) !== sha) throw new Error("The file isn't the one Claude checked, so it didn't go in.");
  return { "main.js": main.text, "styles.css": (await get(`${from}/styles.css`)).text, "manifest.json": manifest };
}
