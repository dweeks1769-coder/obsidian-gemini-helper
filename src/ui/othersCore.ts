import { isNewer } from "./selfUpdate";

export interface Watched { id: string; repo: string }
export interface Installed { id: string; name: string; version: string }

/** Which outside plugins to keep an eye on, from lines such as "Watch: air-sync takezoh/obsidian-air-sync" in Claude's note. */
export function parseWatch(note: string): Watched[] {
  return Array.from(note.matchAll(/^Watch:[ \t]*([a-z0-9-]+)[ \t]+([\w.-]+\/[\w.-]+)[ \t]*$/gim), ([, id, repo]) => ({ id, repo }));
}

/** "Air Sync 0.2.3" for each one with a newer version out. */
export function behindList(installed: Installed[], newest: Record<string, string>): string[] {
  return installed.filter(({ id, version }) => isNewer(newest[id] ?? "", version)).map(({ id, name }) => `${name} ${newest[id]}`);
}
