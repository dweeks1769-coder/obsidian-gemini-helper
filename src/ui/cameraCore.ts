import { makeListener, questionFor } from "./bell";
import { ago } from "./metersCore";

/** Claude asks for a picture on a branch of its own, so an ask never waits behind a save, a sync or a build
 * ("A Camera lane goes right above Rolling Save. Its only job is taking pictures of Darren's screen, and it never waits behind other work." "Yes" Darren, Dec 31, 2026). */
export const CAMERA_QUESTION = questionFor("camera-ask");
/** How often to listen, while Obsidian is on his screen. */
export const ASK_MS = 3000;
/** Away longer than this, and an ask from back then is over, so coming back never takes a surprise picture. */
export const AWAY_MS = 30_000;

export function parseAsk(answer: string): string {
  return /([0-9a-f]{40}) refs\/heads\/camera-ask(?=\s|$)/.exec(answer)?.[1] ?? "";
}

/** Listens for an ask. Call it often, only while Obsidian is on his screen. It says true once for each new ask. */
export function makeCameraListener(hear: () => Promise<string>): (now: number) => Promise<boolean> {
  let listen = makeListener(hear, ASK_MS), last: number | undefined;
  return now => {
    if (last !== undefined && now - last > AWAY_MS) listen = makeListener(hear, ASK_MS);
    last = now;
    return listen(now);
  };
}

export type CameraState = "ready" | "working" | "stopped";
export const LIGHTS: Record<CameraState, string> = { ready: "🟢", working: "🟢", stopped: "🔴" };
/** How long it says Done after a picture. */
export const DONE_MS = 60_000;
/** What the lane says: Done for a minute after a picture went, and Ready the rest of the time ("Camera shows Ready or Done to its right, and Rolling Save says Continuous." "Yes" Darren, Dec 31, 2026). The old "stopped" stays for a picture that failed. */
export function cameraSays(state: CameraState, last: number | undefined, now = Date.now()): string {
  if (state === "stopped") return "stopped";
  return state === "ready" && last !== undefined && now - last < DONE_MS ? "Done" : "Ready";
}
/** "20 seconds ago" for the last picture, or nothing when there hasn't been one. */
export const cameraWhen = (at: number | undefined, now = Date.now()): string => ago(at, now).replace("updated", "last picture");
