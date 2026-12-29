import type { Plugin } from "obsidian";
import type { Toggle } from "./noteStamp";

const OFF_KEY = "rpg-engine-auto-sync-off";
const MINUTE = 60_000;
/** While Obsidian stays open. Fast on purpose while the engine is being built. Slow it down once things settle. */
export const EVERY_MS = MINUTE / 2;
/** After coming back from another app. A quick hop away and back doesn't count. */
export const RETURN_MS = MINUTE / 2;
/** Hands have to be off the keyboard this long, so a sync never lands in the middle of a sentence. */
export const QUIET_MS = 10_000;

export interface SyncMoment { now: number; lastSync: number; lastTyped: number; returned: boolean; visible: boolean; onCall: boolean }

export function dueForSync({ now, lastSync, lastTyped, returned, visible, onCall }: SyncMoment): boolean {
  if (!visible || onCall || now - lastTyped < QUIET_MS) return false;
  return now - lastSync >= (returned ? RETURN_MS : EVERY_MS);
}

/** Syncs notes by itself while Obsidian is open. Easy Git still does the work, and never runs two at once. */
export function registerAutoSync(plugin: Plugin, sync: () => boolean): Toggle {
  const { app } = plugin;
  const isOn = () => app.loadLocalStorage(OFF_KEY) !== "1";
  const doc = app.workspace.containerEl.ownerDocument;
  // Easy Git syncs once by itself as Obsidian opens.
  let lastSync = Date.now();
  let lastTyped = 0;
  let returned = false;
  const look = () => {
    const now = Date.now();
    const visible = doc.visibilityState === "visible";
    const onCall = !!doc.querySelector(".gemini-helper-live-controls, .gemini-helper-live-dialog");
    if (!isOn() || !dueForSync({ now, lastSync, lastTyped, returned, visible, onCall })) return;
    lastSync = now;
    returned = false;
    if (!sync()) console.error("Couldn't find Easy Git's sync command");
  };
  plugin.registerDomEvent(doc, "input", () => { lastTyped = Date.now(); }, true);
  plugin.registerDomEvent(doc, "visibilitychange", () => { if (doc.visibilityState === "visible") returned = true; });
  // Looking every 15 seconds also gives the phone a moment to get its connection back after a return.
  plugin.registerInterval(window.setInterval(look, 15_000));
  return { isOn, toggle: () => { app.saveLocalStorage(OFF_KEY, isOn() ? "1" : null); } };
}
