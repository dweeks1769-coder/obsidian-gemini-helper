import { describe, expect, it } from "vitest";
import { dueForScreen, GAP_MS, REST_MS, wantsScreens } from "../screenWatchCore";

describe("a picture of each new screen", () => {
  const moment = { screen: "b", taken: "a", since: 100_000, lastTaken: 0, now: 100_000 + REST_MS, visible: true };
  it("is on only when the note says so", () => {
    expect(wantsScreens("Engine: 0.1.156\nScreens: on\r\nYellow: a, b")).toBe(true);
    expect(wantsScreens("Screens: off")).toBe(false);
    expect(wantsScreens("")).toBe(false);
  });
  it("takes one for each new screen, once it holds still", () => {
    expect(dueForScreen(moment)).toBe(true);
    expect(dueForScreen({ ...moment, now: moment.now - 1 })).toBe(false);
    expect(dueForScreen({ ...moment, taken: "b" })).toBe(false);
  });
  it("leaves room for the last one, and never takes one out of sight", () => {
    expect(dueForScreen({ ...moment, lastTaken: moment.now - GAP_MS + 1 })).toBe(false);
    expect(dueForScreen({ ...moment, visible: false })).toBe(false);
  });
});
