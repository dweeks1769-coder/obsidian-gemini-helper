import type { App } from "obsidian";
import { findSet, type SymbolSet } from "./buttonSymbols";

/** Which set of symbols is on the buttons, on this phone. */
const SET_KEY = "rpg-engine-symbol-set";
const watchers = new Set<() => void>();

export const symbolSet = (app: App): SymbolSet => findSet(app.loadLocalStorage(SET_KEY));

/** Every house on every screen changes right then. */
export function pickSymbolSet(app: App, id: string): void {
  app.saveLocalStorage(SET_KEY, id);
  for (const watcher of watchers) watcher();
}

/** Calls back on every change, until the answer is called. */
export function watchSymbolSet(changed: () => void): () => void {
  watchers.add(changed);
  return () => { watchers.delete(changed); };
}
