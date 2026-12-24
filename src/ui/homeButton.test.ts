import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findHomePath } from "./homeButton";
import { DEFAULT_SPOT, isDrag, pointToSpot, readSpot, spotToPixels, stackHeight } from "./homeButtonPosition";
import { tapCounter } from "./tapCounter";

describe("findHomePath", () => {
  it("finds the vault's dashboard outside any folder", () => {
    expect(findHomePath(["Claude/For Darren/The Roadmap.md", "Notes.md", "Fallout Dashboard.md"])).toBe("Fallout Dashboard.md");
  });
  it("prefers a note called Home", () => {
    expect(findHomePath(["Fallout Dashboard.md", "Home.md"])).toBe("Home.md");
  });
  it("ignores dashboards inside folders and names that only contain the word", () => {
    expect(findHomePath(["Old/Fallout Dashboard.md", "Dashboard ideas.md", "Homework.md"])).toBeUndefined();
  });
});

describe("home button position", () => {
  it("stays fully on screen in every corner, even when the keyboard shrinks the screen", () => {
    const tall = stackHeight(6);
    for (const height of [852, 420]) for (const x of [0, 1]) for (const y of [0, 1]) {
      const { left, top } = spotToPixels({ x, y }, 393, height, tall);
      expect(left).toBeGreaterThanOrEqual(6);
      expect(left + 44).toBeLessThanOrEqual(393 - 6);
      expect(top).toBeGreaterThanOrEqual(50);
      expect(top + tall).toBeLessThanOrEqual(height - 6);
    }
  });
  it("lands with the house where it was dropped", () => {
    expect(stackHeight(3)).toBe(148);
    expect(spotToPixels(pointToSpot(200, 400, 393, 852), 393, 852, 148)).toEqual({ left: 178, top: 378 });
  });
  it("ignores a damaged saved spot", () => {
    for (const bad of [null, "x", {}, { x: 2, y: 0 }, { x: NaN, y: 0.5 }]) expect(readSpot(bad)).toEqual(DEFAULT_SPOT);
    expect(readSpot({ x: 0.2, y: 0.9 })).toEqual({ x: 0.2, y: 0.9 });
  });
  it("counts a wobbly tap as a tap", () => {
    expect(isDrag(3, 4)).toBe(false);
    expect(isDrag(0, 20)).toBe(true);
  });
});

describe("tapCounter", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const setup = () => {
    const once = vi.fn(), twice = vi.fn();
    const tap = tapCounter(once, twice, {
      set: (fn, ms) => setTimeout(fn, ms) as unknown as number,
      clear: id => clearTimeout(id),
    });
    return { once, twice, tap };
  };
  it("runs the first action after one tap", () => {
    const { once, twice, tap } = setup();
    tap();
    vi.advanceTimersByTime(300);
    expect([once.mock.calls.length, twice.mock.calls.length]).toEqual([1, 0]);
  });
  it("runs only the second action after two quick taps", () => {
    const { once, twice, tap } = setup();
    tap();
    vi.advanceTimersByTime(150);
    tap();
    vi.advanceTimersByTime(1000);
    expect([once.mock.calls.length, twice.mock.calls.length]).toEqual([0, 1]);
  });
  it("treats two slow taps as two single taps", () => {
    const { once, twice, tap } = setup();
    tap();
    vi.advanceTimersByTime(400);
    tap();
    vi.advanceTimersByTime(400);
    expect([once.mock.calls.length, twice.mock.calls.length]).toEqual([2, 0]);
  });
});
