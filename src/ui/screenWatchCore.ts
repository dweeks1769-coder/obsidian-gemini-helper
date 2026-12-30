/** A new screen has to hold still this long, so one he only passes through never gets a picture. */
export const REST_MS = 1000;
/** Room for the last picture to go out before the next one is taken. */
export const GAP_MS = 5000;

/** Claude turns this on and off with a line in the note that syncs by itself. */
export const wantsScreens = (note: string): boolean => /^Screens:[ \t]*on[ \t]*\r?$/m.test(note);

export interface ScreenMoment { /** What's open now. */ screen: string; /** What the last picture showed. */ taken: string; /** When this screen came up. */ since: number; lastTaken: number; now: number; visible: boolean }

/** One picture for each new screen, once it's settled, and only while Obsidian is on his phone. */
export const dueForScreen = ({ screen, taken, since, lastTaken, now, visible }: ScreenMoment): boolean =>
  visible && !!screen && screen !== taken && now - since >= REST_MS && now - lastTaken >= GAP_MS;
