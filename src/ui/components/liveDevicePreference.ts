import type { App } from "obsidian";
import { parseLiveHold } from "src/core/live/live-hold";
import { parseLiveSound, type LiveSound } from "src/core/live/live-sound";
import { DEFAULT_STOP_WORDS } from "src/core/live/live-word-check";

export type LiveDeviceKind = "input" | "output";

const LIVE_DEVICE_KEYS: Record<LiveDeviceKind, string> = {
  input: "gemini-helper-live-input-device",
  output: "gemini-helper-live-output-device",
};

/** Selected audio device per vault; an empty string means the system default. */
export function getLiveDevicePreference(app: App, kind: LiveDeviceKind): string {
  const saved: unknown = app.loadLocalStorage(LIVE_DEVICE_KEYS[kind]);
  return typeof saved === "string" ? saved : "";
}

export function setLiveDevicePreference(app: App, kind: LiveDeviceKind, deviceId: string): void {
  app.saveLocalStorage(LIVE_DEVICE_KEYS[kind], deviceId);
}

/** Names these were saved under before the engine got its neutral name. Read only, so nothing already set is lost. */
const OLD_HOLD_KEY = "fallout-live-hold-seconds";
const OLD_STOP_WORDS_KEY = "fallout-live-stop-words";
const LIVE_HOLD_KEY = "rpg-engine-live-hold-seconds";

/** Voice hold per vault, kept between calls. */
export function getLiveHoldPreference(app: App): number {
  return parseLiveHold(app.loadLocalStorage(LIVE_HOLD_KEY) ?? app.loadLocalStorage(OLD_HOLD_KEY));
}

export function setLiveHoldPreference(app: App, seconds: number): void {
  app.saveLocalStorage(LIVE_HOLD_KEY, String(seconds));
  app.saveLocalStorage(OLD_HOLD_KEY, null);
}

const LIVE_SOUND_KEY = "rpg-engine-live-sound";

/** How the microphone runs during a call, kept between calls. */
export function getLiveSoundPreference(app: App): LiveSound {
  return parseLiveSound(app.loadLocalStorage(LIVE_SOUND_KEY));
}

export function setLiveSoundPreference(app: App, sound: LiveSound): void {
  app.saveLocalStorage(LIVE_SOUND_KEY, sound);
}

const LIVE_STOP_WORDS_KEY = "rpg-engine-live-stop-words";

/** Words she may not say, as typed. An emptied box stays empty, which turns the check off. */
export function getLiveStopWordsPreference(app: App): string {
  const saved: unknown = app.loadLocalStorage(LIVE_STOP_WORDS_KEY) ?? app.loadLocalStorage(OLD_STOP_WORDS_KEY);
  return typeof saved === "string" ? saved : DEFAULT_STOP_WORDS;
}

export function setLiveStopWordsPreference(app: App, words: string): void {
  app.saveLocalStorage(LIVE_STOP_WORDS_KEY, words);
  app.saveLocalStorage(OLD_STOP_WORDS_KEY, null);
}
