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

export type CameraState = "ready" | "working" | "noTake" | "noSend";
/** What the lane says: Ready, or what went wrong with the last picture ("I want it to say fails to take or fails to send." "Yep. Yep." Darren, Dec 31, 2026). */
export const cameraSays = (state: CameraState): string => state === "noTake" ? "Failed to take" : state === "noSend" ? "Failed to send" : "Ready";
export const cameraFailed = (state: CameraState): boolean => state === "noTake" || state === "noSend";
export const cameraLight = (state: CameraState): string => ({ ready: "🟢", working: "🟢" } as Partial<Record<CameraState, string>>)[state] ?? "🔴";
/** Which half went wrong: the picture never got made, or it was made and didn't go out. */
export const whatFailed = (pictures: Promise<unknown>[]): Promise<CameraState> => Promise.all(pictures).then(() => "noSend", () => "noTake");
export const RETRY_MS = 1500;
/** "If a picture fails, the Camera tries again by itself, and only turns red if the second try fails too." ("Yeah. Yes." Darren, Dec 31, 2026) */
export async function twice(go: () => Promise<CameraState>, wait = () => new Promise<void>(done => { window.setTimeout(done, RETRY_MS); })): Promise<CameraState> {
  const first = await go();
  if (!cameraFailed(first)) return first;
  await wait();
  return go();
}
/** "20 seconds ago" for the last picture, or nothing when there hasn't been one. */
export const cameraWhen = (at: number | undefined, now = Date.now()): string => ago(at, now).replace("updated", "last picture");
