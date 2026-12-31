import { askPage, questionFor, waitAfter } from "./bell";
import { isNewer } from "./selfUpdate";

/**
 * The Tweaker's door. Claude's test builds come straight in from the engine's public page, and nothing goes back out
 * ("While the Steward gets built, Claude works out a one-way way to send builds into the Tweaker Vault." "Do it." Darren, Dec 30, 2026, 5:11 PM).
 * Each build has a branch named after its version, so asking which branches are there says what's ready. No key is used.
 */
export const DOOR_QUESTION = questionFor("tweaker-build/");

/** The newest build at the door, or nothing. */
export function parseDoor(answer: string): string {
  return Array.from(answer.matchAll(/[0-9a-f]{40} refs\/heads\/tweaker-build\/(\d+\.\d+\.\d+)(?=\s|$)/g), ([, version]) => version)
    .reduce((newest, version) => !newest || isNewer(version, newest) ? version : newest, "");
}

/** Looks at the door. Call it often: it only asks when it's time, and always says the newest build it has heard of. */
export function makeDoor(hear: () => Promise<string> = () => askPage(DOOR_QUESTION)): (now: number) => Promise<string> {
  let ready = "", misses = 0, next = 0, asking = false;
  return async now => {
    if (asking || now < next) return ready;
    asking = true;
    let answer = "";
    try { answer = await hear(); } catch { /* no signal, or GitHub said not now */ } finally { asking = false; }
    misses = answer ? 0 : misses + 1;
    next = now + waitAfter(misses);
    if (answer) ready = parseDoor(answer);
    return ready;
  };
}
