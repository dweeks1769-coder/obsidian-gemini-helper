import { describe, expect, it } from "vitest";
import type { App } from "obsidian";
import { getLiveDevicePreference, getLiveHoldPreference, getLiveSoundPreference, getLiveStopWordsPreference, setLiveDevicePreference, setLiveSoundPreference, setLiveStopWordsPreference } from "./liveDevicePreference";

function makeApp(initial: Record<string, unknown> = {}) {
  const storedValues = new Map<string, unknown>(Object.entries(initial));
  const app = {
    loadLocalStorage: (key: string) => storedValues.get(key),
    saveLocalStorage: (key: string, value: unknown) => storedValues.set(key, value),
  } as unknown as App;
  return { app, storedValues };
}

describe("the engine's neutral name", () => {
  it("keeps the voice hold and word list saved under the old name", () => {
    const { app } = makeApp({ "fallout-live-hold-seconds": "1.5", "fallout-live-stop-words": "banana, box" });
    expect(getLiveHoldPreference(app)).toBe(1.5);
    expect(getLiveStopWordsPreference(app)).toBe("banana, box");
    setLiveStopWordsPreference(app, "");
    expect(getLiveStopWordsPreference(app)).toBe("");
  });
});

describe("live device preference", () => {
  it("defaults missing or malformed values to the system default", () => {
    expect(getLiveDevicePreference(makeApp().app, "input")).toBe("");
    expect(getLiveDevicePreference(makeApp({ "gemini-helper-live-output-device": 42 }).app, "output")).toBe("");
  });

  it("stores input and output selections under separate keys", () => {
    const { app, storedValues } = makeApp({ "gemini-helper-live-input-device": "usb-mic" });
    expect(getLiveDevicePreference(app, "input")).toBe("usb-mic");
    expect(getLiveDevicePreference(app, "output")).toBe("");

    setLiveDevicePreference(app, "output", "headphones");
    expect(storedValues.get("gemini-helper-live-output-device")).toBe("headphones");
    expect(getLiveDevicePreference(app, "input")).toBe("usb-mic");

    setLiveDevicePreference(app, "input", "");
    expect(getLiveDevicePreference(app, "input")).toBe("");
  });
});

describe("live voice sound", () => {
  it("starts as standard, keeps a choice, and ignores a damaged one", () => {
    const { app } = makeApp();
    expect(getLiveSoundPreference(app)).toBe("standard");
    setLiveSoundPreference(app, "mic-closed");
    expect(getLiveSoundPreference(app)).toBe("mic-closed");
    expect(getLiveSoundPreference(makeApp({ "rpg-engine-live-sound": "louder" }).app)).toBe("standard");
  });
});
