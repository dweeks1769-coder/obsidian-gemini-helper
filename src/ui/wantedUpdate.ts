import { Notice, type Plugin } from "obsidian";
import { isNewer, updateSelf } from "./selfUpdate";

/** Between tries, so a phone with no signal doesn't keep asking. */
export const RETRY_MS = 3 * 60_000;
/** Hands off the screen this long first, since an update restarts the engine. */
export const QUIET_MS = 5_000;

/** The version Claude has ready, from a line such as "Engine: 0.1.55" in the note that syncs by itself. */
export function parseEngine(note: string): string {
  return /^Engine:[ \t]*(\d+\.\d+\.\d+)[ \t]*$/m.exec(note)?.[1] ?? "";
}

export interface UpdateMoment { wanted: string; current: string; now: number; lastTry: number; lastTouch: number; visible: boolean; busy: boolean }

export function dueForWanted({ wanted, current, now, lastTry, lastTouch, visible, busy }: UpdateMoment): boolean {
  return isNewer(wanted, current) && visible && !busy && now - lastTouch >= QUIET_MS && now - lastTry >= RETRY_MS;
}

/** Gets a new version as soon as Claude's note says one is ready, so nobody has to tap for it. */
export function registerWantedUpdate(plugin: Plugin, documents: () => Set<Document>): (version: string) => void {
  const { app, manifest } = plugin;
  const doc = app.workspace.containerEl.ownerDocument;
  let wanted = "";
  let lastTry = 0;
  let lastTouch = Date.now();
  for (const type of ["pointerdown", "touchmove", "input"] as const) plugin.registerDomEvent(doc, type, () => { lastTouch = Date.now(); }, true);
  plugin.registerInterval(window.setInterval(() => {
    // A voice call or anything open on top would be lost in the restart.
    const busy = Array.from(documents()).some(page => page.querySelector(".gemini-helper-live-controls, .gemini-helper-live-dialog, .gemini-helper-live-actions, .modal-container"))
      // Settings is a page of its own on his phone, and a restart shuts it in the middle of what he's doing.
      || Array.from(documents()).some(page => Array.from(page.querySelectorAll<HTMLElement>(".vertical-tab-content .setting-item")).some(row => row.clientHeight > 0));
    const now = Date.now();
    if (!dueForWanted({ wanted, current: manifest.version, now, lastTry, lastTouch, visible: doc.visibilityState === "visible", busy })) return;
    lastTry = now;
    updateSelf(plugin).then(message => { new Notice(message, 10_000); }, (error: unknown) => { console.error("Couldn't get the new version", error); });
  }, 2000));
  return version => { wanted = version; };
}
