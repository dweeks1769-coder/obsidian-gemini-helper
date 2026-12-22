import type { App } from "obsidian";
import { parseLiveHold } from "src/core/live/live-hold";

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

const LIVE_HOLD_KEY = "fallout-live-hold-seconds";

/** Voice hold per vault, kept between calls. */
export function getLiveHoldPreference(app: App): number {
  return parseLiveHold(app.loadLocalStorage(LIVE_HOLD_KEY));
}

export function setLiveHoldPreference(app: App, seconds: number): void {
  app.saveLocalStorage(LIVE_HOLD_KEY, String(seconds));
}
