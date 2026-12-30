import type { Plugin } from "obsidian";
import type { Job } from "./applyListCore";
import type { Toggle } from "./noteStamp";

const OFF_KEY = "rpg-engine-safe-jobs-off";
const TRIED_KEY = "rpg-engine-safe-jobs-tried";
/** Commands that only read the phone and write a note for Claude. Anything else waits for his yes, or for a tap. */
const READ_ONLY = ["map-phone"];
/** Reading the phone flips through settings, so hands have to be off the screen this long first. */
export const QUIET_MS = 20_000;

export function isSafe({ request, frontPage, moves }: Pick<Job, "request" | "frontPage" | "moves">, pluginId: string): boolean {
  return !frontPage && !moves.length && !Object.keys(request.settings).length && request.commands.length > 0
    && request.commands.every(id => READ_ONLY.some(command => id === `${pluginId}:${command}`));
}

/** Runs with no tap: a job that only reads the phone, or one he already said yes to. "You're supposed to all apply this." (Darren, Dec 30, 2026) */
export function needsNoTap(job: Pick<Job, "request" | "frontPage" | "moves" | "yes">, pluginId: string): boolean {
  return job.yes !== "" || isSafe(job, pluginId);
}

export interface SafeMoment { now: number; lastTouch: number; visible: boolean; atHome: boolean; onCall: boolean }

export function goodMoment({ now, lastTouch, visible, atHome, onCall }: SafeMoment): boolean {
  return visible && atHome && !onCall && now - lastTouch >= QUIET_MS;
}

interface Tools { waiting: () => Job[]; atHome: () => boolean; run: (jobs: Job[]) => Promise<void> }

/** Runs Claude's read-only jobs, and the ones he said yes to, by itself, while the front page is up and nobody is touching the phone. */
export function registerSafeJobs(plugin: Plugin, { waiting, atHome, run }: Tools): Toggle {
  const { app } = plugin;
  const isOn = () => app.loadLocalStorage(OFF_KEY) !== "1";
  const doc = app.workspace.containerEl.ownerDocument;
  let lastTouch = Date.now();
  const touched = () => { lastTouch = Date.now(); };
  for (const type of ["pointerdown", "touchmove", "input", "visibilitychange"] as const) plugin.registerDomEvent(doc, type, touched, true);
  const look = () => {
    if (!isOn()) return;
    const raw: unknown = app.loadLocalStorage(TRIED_KEY);
    const tried = Array.isArray(raw) ? raw as unknown[] : [];
    // One try each. A job that fails stays on the front page with its button.
    const jobs = waiting().filter(job => needsNoTap(job, plugin.manifest.id) && !tried.includes(job.id));
    if (!jobs.length) return;
    const onCall = !!doc.querySelector(".gemini-helper-live-controls, .gemini-helper-live-dialog, .modal-container");
    if (!goodMoment({ now: Date.now(), lastTouch, visible: doc.visibilityState === "visible", atHome: atHome(), onCall })) return;
    app.saveLocalStorage(TRIED_KEY, [...tried, ...jobs.map(job => job.id)].slice(-50));
    void run(jobs);
  };
  plugin.registerInterval(window.setInterval(look, 5000));
  return { isOn, toggle: () => { app.saveLocalStorage(OFF_KEY, isOn() ? "1" : null); } };
}
