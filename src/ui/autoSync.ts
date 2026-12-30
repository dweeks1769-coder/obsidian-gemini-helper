import type { Plugin } from "obsidian";
import { makeListener } from "./bell";
import type { Toggle } from "./noteStamp";

const OFF_KEY = "rpg-engine-auto-sync-off";
const MINUTE = 60_000;
/** While Obsidian stays open. Fast on purpose while the engine is being built. Slow it down once things settle. */
export const EVERY_MS = MINUTE / 2;
/** After coming back from another app. A quick hop away and back doesn't count. */
export const RETURN_MS = MINUTE / 2;
/** Hands have to be off the keyboard this long, so a sync never lands in the middle of a sentence. */
export const QUIET_MS = 10_000;

/** Room for a sync that's already going to finish, since Easy Git never runs two at once. */
export const RING_MS = 8000;

export interface SyncMoment { /** Claude rang the bell: something new is ready. */ rung?: boolean; now: number; lastSync: number; lastTyped: number; returned: boolean; visible: boolean; onCall: boolean }

export function dueForSync({ now, lastSync, lastTyped, returned, visible, onCall, rung }: SyncMoment): boolean {
  if (!visible || onCall || now - lastTyped < QUIET_MS) return false;
  if (rung && now - lastSync >= RING_MS) return true;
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
  let rung = false;
  /** When he came back from another app. The phone needs a moment to get its connection back. */
  let back = 0;
  const listen = makeListener();
  const look = () => {
    const now = Date.now();
    const visible = doc.visibilityState === "visible";
    const onCall = !!doc.querySelector(".gemini-helper-live-controls, .gemini-helper-live-dialog");
    if (!isOn() || !dueForSync({ now, lastSync, lastTyped, returned, visible, onCall, rung })) return;
    lastSync = now;
    returned = false;
    rung = false;
    if (!sync()) console.error("Couldn't find Easy Git's sync command");
  };
  plugin.registerDomEvent(doc, "input", () => { lastTyped = Date.now(); }, true);
  plugin.registerDomEvent(doc, "visibilitychange", () => { if (doc.visibilityState === "visible") { returned = true; back = Date.now(); } });
  // The bell: Claude rings it after a save, so what's new comes in right then instead of on the next turn (Darren, Dec 30, 2026).
  plugin.registerInterval(window.setInterval(() => {
    if (!isOn() || doc.visibilityState !== "visible" || Date.now() - back < 5000) return;
    // A miss is already counted inside, so there's nothing to say about it here.
    void listen(Date.now()).then(rang => {
      if (rang) rung = true;
      look();
    });
  }, 1000));
  return { isOn, toggle: () => { app.saveLocalStorage(OFF_KEY, isOn() ? "1" : null); } };
}
