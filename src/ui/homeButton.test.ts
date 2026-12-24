import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findHomePath, findSyncCommands } from "./homeButton";
import { DEFAULT_SPOT, isDrag, opensUp, pointToSpot, readSpot, spotToPixels, stackHeight } from "./homeButtonPosition";
import { dueForUpdate } from "./autoUpdate";
import { houseTaps, tapCounter } from "./tapCounter";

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
    for (const height of [852, 420]) for (const x of [0, 1]) for (const y of [0, 1]) {
      const { left, top } = spotToPixels({ x, y }, 393, height);
      expect(left).toBeGreaterThanOrEqual(6);
      expect(left + 54).toBeLessThanOrEqual(393 - 6);
      expect(top).toBeGreaterThanOrEqual(50);
      expect(top + 54).toBeLessThanOrEqual(height - 6);
    }
  });
  it("lands with the house where it was dropped", () => {
    expect(spotToPixels(pointToSpot(200, 400, 393, 852), 393, 852)).toEqual({ left: 173, top: 373 });
  });
  it("opens the shortcuts upward only when they don't fit below", () => {
    expect(stackHeight(4)).toBe(200);
    expect(opensUp(300, 852, 4)).toBe(false);
    expect(opensUp(790, 852, 4)).toBe(true);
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

describe("houseTaps", () => {
  const setup = () => {
    const toggle = vi.fn(), home = vi.fn();
    let time = 0;
    const tap = houseTaps(toggle, home, () => time);
    return { toggle, home, tapAt: (at: number) => { time = at; tap(); } };
  };
  it("shows the shortcuts on the first tap without waiting", () => {
    const { toggle, home, tapAt } = setup();
    tapAt(0);
    expect([toggle.mock.calls.length, home.mock.calls.length]).toEqual([1, 0]);
  });
  it("goes home on two quick taps", () => {
    const { home, tapAt } = setup();
    tapAt(0);
    tapAt(350);
    expect(home).toHaveBeenCalledTimes(1);
  });
  it("never goes home on slow taps, and a third quick tap starts over", () => {
    const { toggle, home, tapAt } = setup();
    tapAt(0);
    tapAt(600);
    expect(home).not.toHaveBeenCalled();
    tapAt(700);
    tapAt(800);
    expect([toggle.mock.calls.length, home.mock.calls.length]).toEqual([3, 1]);
  });
});

describe("findSyncCommands", () => {
  it("picks the update and sync commands, never the risky ones", () => {
    expect(findSyncCommands([
      { id: "b1", name: "BRAT: Only check for updates to beta plugins, but don't Update" },
      { id: "b2", name: "BRAT: Check for updates to all beta plugins and UPDATE" },
      { id: "g0", name: "Easy Git: Reset sync state" },
      { id: "g1", name: "Easy Git: Sync mapping" },
    ])).toEqual({ update: "b2", sync: "g1" });
    expect(findSyncCommands([])).toEqual({ update: undefined, sync: undefined });
  });
});

describe("dueForUpdate", () => {
  const hour = 3_600_000;
  it("looks the first time, then waits three hours", () => {
    expect(dueForUpdate(null, hour)).toBe(true);
    expect(dueForUpdate(hour, 2 * hour)).toBe(false);
    expect(dueForUpdate(hour, 4 * hour)).toBe(true);
  });
  it("looks when the clock jumped backward", () => {
    expect(dueForUpdate(9 * hour, hour)).toBe(true);
  });
});
