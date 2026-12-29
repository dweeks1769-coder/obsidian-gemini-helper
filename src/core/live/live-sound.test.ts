import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { formatLiveSound, LIVE_SOUND_CHOICES, parseLiveSound, setLiveAudioSession } from "./live-sound";

afterEach(() => vi.unstubAllGlobals());

test("anything but an offered choice means the call works as it always has", () => {
  for (const value of [undefined, null, "", "loud", 2, {}]) assert.equal(parseLiveSound(value), "standard");
  for (const choice of LIVE_SOUND_CHOICES) assert.equal(parseLiveSound(choice.value), choice.value);
});

test("the call screen says which choice is on and what the phone reports", () => {
  assert.equal(formatLiveSound("standard"), "Voice sound: Standard");
  assert.equal(formatLiveSound("standard", { open: true, echoCancelling: true }), "Voice sound: Standard · mic open, phone says echo cancelling is on");
  assert.equal(formatLiveSound("earbuds", { open: true, echoCancelling: true }), "Voice sound: Earbuds, echo cancelling off · mic open, phone says echo cancelling is on");
  assert.equal(formatLiveSound("standard", { open: true }), "Voice sound: Standard · mic open");
  assert.equal(formatLiveSound("mic-closed", { open: false }), "Voice sound: Mic closes while she talks · mic closed");
});

test("a phone without the audio session setting, or one that refuses it, is left alone", () => {
  vi.stubGlobal("navigator", {});
  setLiveAudioSession("playback");
  vi.stubGlobal("navigator", { audioSession: { set type(_value: string) { throw new Error("no"); } } });
  setLiveAudioSession("playback");
  const audioSession = { type: "auto" };
  vi.stubGlobal("navigator", { audioSession });
  setLiveAudioSession("playback");
  assert.equal(audioSession.type, "playback");
});
