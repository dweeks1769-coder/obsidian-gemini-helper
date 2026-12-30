/** An ask older than this is over, so opening Obsidian later never takes a surprise picture. */
export const FRESH_MS = 3 * 60_000;
/** The phone's clock and Claude's may be a little apart. */
const EARLY_MS = 60_000;

/** When Claude asked for a picture of the screen, from a line such as "Look: 2026-12-30T17:41:05Z" in the note that syncs by itself. */
export function parseLook(note: string): string {
  return /^Look:[ \t]*(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)[ \t]*\r?$/m.exec(note)?.[1] ?? "";
}

export interface LookMoment { asked: string; done: unknown; now: number; visible: boolean }

/** One picture for each time he says "look", and only while Obsidian is on his screen. */
export function dueForLook({ asked, done, now, visible }: LookMoment): boolean {
  const age = now - Date.parse(asked);
  return visible && asked !== done && age <= FRESH_MS && age >= -EARLY_MS;
}

/** Once the page has been still this long, the pictures go out together. */
export const STILL_MS = 4000;
/** Enough for a long page, and few enough to send on a weak signal. */
export const MOST = 8;

/** About a screenful since the last picture, with a little left over so nothing falls between two of them. */
export const movedOn = (from: number, to: number, height: number): boolean => height > 0 && Math.abs(to - from) >= height * 0.8;
