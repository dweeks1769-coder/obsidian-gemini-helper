import { normalizePath, Notice, type Plugin } from "obsidian";
import { claudeFolder } from "./phoneMap";
import { putInUpdates } from "./putIn";
import type { PutIn } from "./putInCore";
import { isNewer, STEP_KEY, updateSelf } from "./selfUpdate";
import { makeDoor } from "./tweakerDoor";
import { isTweaker } from "./vaultBoxes";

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

/** Tells Claude how far the last update got, once this version is up and running. */
function reportStep({ app, manifest }: Plugin): void {
  const step: unknown = app.loadLocalStorage(STEP_KEY);
  if (typeof step !== "string") return;
  app.saveLocalStorage(STEP_KEY, null);
  const path = normalizePath(`${claudeFolder(app)}/Workspace/Last Update.md`);
  app.vault.adapter.write(path, `# LAST UPDATE\n\n- The last thing it did: ${step}\n- Now running: ${manifest.version}\n`)
    .catch((error: unknown) => { console.error("Couldn't write how the update went", error); });
}

/** Gets a new version as soon as Claude's note says one is ready, so nobody has to tap for it. */
export function registerWantedUpdate(plugin: Plugin, documents: () => Set<Document>): (version: string, putIn: PutIn[]) => void {
  const { app, manifest } = plugin;
  const doc = app.workspace.containerEl.ownerDocument;
  let wanted = "";
  /** Outside updates Claude has checked. */
  let others: PutIn[] = [];
  app.workspace.onLayoutReady(() => { reportStep(plugin); });
  let lastTry = 0;
  let lastTouch = Date.now();
  for (const type of ["pointerdown", "touchmove", "input"] as const) plugin.registerDomEvent(doc, type, () => { lastTouch = Date.now(); }, true);
  // Only the Tweaker has a door. Every other vault waits for Claude's note.
  const door = isTweaker(app.vault.getName()) ? makeDoor() : undefined;
  let atDoor = "";
  let stopped = false;
  plugin.register(() => { stopped = true; });
  const isBusy = () =>
    // A voice call or anything open on top would be lost in the restart.
    Array.from(documents()).some(page => page.querySelector(".gemini-helper-live-controls, .gemini-helper-live-dialog, .gemini-helper-live-actions, .modal-container"))
      // Settings is a page of its own on his phone, and a restart shuts it in the middle of what he's doing.
      || Array.from(documents()).some(page => Array.from(page.querySelectorAll<HTMLElement>(".vertical-tab-content .setting-item")).some(row => row.clientHeight > 0));
  /** Asked again right before the restart, because he may have opened something while it was downloading. */
  const clear = () => {
    if (stopped) throw new Error("The engine was turned off before the update went in.");
    return doc.visibilityState === "visible" && Date.now() - lastTouch >= QUIET_MS && !isBusy();
  };
  plugin.registerInterval(window.setInterval(() => {
    const now = Date.now();
    if (door && doc.visibilityState === "visible") void door(now).then(version => { atDoor = version; });
    const fromDoor = !!atDoor && (!wanted || isNewer(atDoor, wanted));
    if (!dueForWanted({ wanted: fromDoor ? atDoor : wanted, current: manifest.version, now, lastTry, lastTouch, visible: doc.visibilityState === "visible", busy: isBusy() })) {
      // One restart at a time, and the engine goes first.
      if (others.length && !isNewer(wanted, manifest.version) && clear()) void putInUpdates(app, others, clear, words => { new Notice(words, 10_000); }).catch((error: unknown) => { console.error("Couldn't put an update in", error); });
      return;
    }
    lastTry = now;
    updateSelf(plugin, clear, fromDoor ? atDoor : "").then(message => { new Notice(message, 10_000); }, (error: unknown) => { console.error("Couldn't get the new version", error); });
  }, 2000));
  return (version, putIn) => { wanted = version; others = putIn; };
}
