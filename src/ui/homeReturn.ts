import type { Plugin } from "obsidian";
import type { Toggle } from "./noteStamp";

const ON_KEY = "rpg-engine-home-after-break";
/** Long enough to copy something from another app and come back to the same note. */
export const BREAK_MS = 5 * 60_000;

export function wasAway(leftAt: number | null, now: number): boolean {
  return leftAt !== null && now - leftAt >= BREAK_MS;
}

/** Opens the front page when Obsidian comes back after a break, unless a voice call is up. */
export function registerHomeReturn(plugin: Plugin, goHome: () => void): Toggle {
  const { app } = plugin;
  const isOn = () => app.loadLocalStorage(ON_KEY) === "1";
  const doc = app.workspace.containerEl.ownerDocument;
  let leftAt: number | null = null;
  plugin.registerDomEvent(doc, "visibilitychange", () => {
    if (doc.visibilityState === "hidden") { leftAt = Date.now(); return; }
    const away = wasAway(leftAt, Date.now());
    leftAt = null;
    if (away && isOn() && !doc.querySelector(".gemini-helper-live-controls, .gemini-helper-live-dialog")) goHome();
  });
  return { isOn, toggle: () => { app.saveLocalStorage(ON_KEY, isOn() ? null : "1"); } };
}
