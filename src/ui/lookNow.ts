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
/** Time to read the banner and start scrolling before the first picture goes out alone (Darren, Dec 30, 2026). */
export const START_MS = 10_000;
/** How long to hold on from here. A stray nudge in the first 10 seconds never cuts them short. */
export const holdFor = (sinceStart: number): number => Math.max(STILL_MS, START_MS - sinceStart);
/** Enough for a long page, and few enough to send on a weak signal. */
export const MOST = 8;

/** About a screenful since the last picture, with a little left over so nothing falls between two of them. */
export const movedOn = (from: number, to: number, height: number): boolean => height > 0 && Math.abs(to - from) >= height * 0.8;

/** Held still this long while scrolling, and what's on the screen gets its own picture. */
export const PAUSE_MS = 700;
/** A smaller move than this shows nothing new. */
const NUDGE = 24;

/** Where the page really is. A phone lets it bounce past both ends for a moment. */
export const placeOf = (top: number, height: number, full: number): number => Math.min(Math.max(top, 0), Math.max(full - height, 0));

export interface LookScroll { last: number; place: number; height: number; full: number; paused: boolean; taken: number }

/** One more picture: each screenful, at a pause, and at the bottom, so the end of the page never gets missed (Darren, Dec 30, 2026). The last one is kept for the bottom. */
export function dueWhileScrolling({ last, place, height, full, paused, taken }: LookScroll): boolean {
  const bottom = full - height - place <= 2;
  if (height <= 0 || taken >= (bottom ? MOST : MOST - 1)) return false;
  return movedOn(last, place, height) || ((bottom || paused) && Math.abs(place - last) >= NUDGE);
}

/** True when the picture in the middle shows nothing the ones before and after it don't, so short pauses never use up the pictures. */
export const isExtra = (before: number, middle: number, after: number, height: number): boolean =>
  (middle - before) * (after - middle) >= 0 && !movedOn(before, after, height);
