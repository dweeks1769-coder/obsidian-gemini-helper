import type { App, Plugin } from "obsidian";
import { askPage } from "./bell";
import { CAMERA_QUESTION, makeCameraListener, parseAsk, type CameraState } from "./cameraCore";

const LAST_KEY = "rpg-engine-camera-last";
/** A sync that's already going makes a second one do nothing, so the picture gets sent once more after this. */
const AGAIN_MS = 4000;
/** When another picture is being taken, how often and how many times to try again. */
const BUSY_MS = 1000, TRIES = 15;

let state: CameraState = "ready", last: number | undefined;
const watchers = new Set<() => void>();

/** What the Camera lane shows right now. */
export const cameraNow = (): { state: CameraState; last: number | undefined } => ({ state, last });
/** Draws the lane again the moment something changes. Gives back the way to stop. */
export function watchCamera(draw: () => void): () => void {
  watchers.add(draw);
  return () => { watchers.delete(draw); };
}
/** Every picture of his screen says here how it went, whoever asked for it. */
export function cameraIs(app: App, next: CameraState): void {
  state = next;
  if (next === "ready") {
    last = Date.now();
    app.saveLocalStorage(LAST_KEY, String(last));
  }
  for (const draw of watchers) draw();
}

/** The Camera lane: Claude asks, and one picture of the screen goes out right away, with no banner. */
export function registerCamera(plugin: Plugin, take: () => Promise<boolean>, sync: () => boolean): void {
  const { app } = plugin;
  const saved = Number(app.loadLocalStorage(LAST_KEY));
  if (saved > 0) last = saved;
  const doc = app.workspace.containerEl.ownerDocument;
  const heard = makeCameraListener(async () => parseAsk(await askPage(CAMERA_QUESTION)));
  const timers = new Set<number>();
  const later = (go: () => void, wait: number) => {
    const timer = window.setTimeout(() => { timers.delete(timer); go(); }, wait);
    timers.add(timer);
  };
  plugin.register(() => { for (const timer of timers) window.clearTimeout(timer); });
  const shoot = (tries: number) => {
    if (doc.visibilityState !== "visible") return;
    void take().then(took => {
      if (took) later(sync, AGAIN_MS);
      else if (tries > 1) later(() => { shoot(tries - 1); }, BUSY_MS);
    });
  };
  app.workspace.onLayoutReady(() => {
    plugin.registerInterval(window.setInterval(() => {
      if (doc.visibilityState !== "visible") return;
      void heard(Date.now()).then(asked => { if (asked) shoot(TRIES); });
    }, 500));
  });
}
