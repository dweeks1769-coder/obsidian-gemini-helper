import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findHomePath, findSyncCommands } from "./homeButton";
import { BOTTOM, DEFAULT_SPOT, isDrag, opensUp, pointToSpot, readSpot, spotToPixels, stackHeight, TOP, topEdge } from "./homeButtonPosition";
import { dueForUpdate } from "./autoUpdate";
import { tapCounter } from "./tapCounter";
import { needsLock, needsRelease, registerHomeLock } from "./homeLock";

describe("findHomePath", () => {
  it("finds the vault's dashboard outside any folder", () => {
    expect(findHomePath(["Claude/For Darren/The Roadmap.md", "Notes.md", "Game Dashboard.md"])).toBe("Game Dashboard.md");
  });
  it("prefers a note called Home", () => {
    expect(findHomePath(["Game Dashboard.md", "Home.md"])).toBe("Home.md");
  });
  it("ignores dashboards inside folders and names that only contain the word", () => {
    expect(findHomePath(["Old/Game Dashboard.md", "Dashboard ideas.md", "Homework.md"])).toBeUndefined();
  });
});

describe("home page lock", () => {
  const home = "Game Dashboard.md";
  it("locks the home page only while it can be typed in", () => {
    expect(needsLock({ file: home, mode: "source" }, home, false)).toBe(true);
    expect(needsLock({ file: home, mode: "preview" }, home, false)).toBe(false);
    expect(needsLock({ file: home, mode: "source" }, home, true)).toBe(false);
    expect(needsLock({ file: "Notes to Claude.md", mode: "source" }, home, false)).toBe(false);
    expect(needsLock({ mode: "source" }, undefined, false)).toBe(false);
  });

  it("locks at startup, locks again after a double tap, and lets go only when asked", async () => {
    const makeLeaf = (file: string) => {
      let state = { type: "markdown", state: { file, mode: "source" } };
      const locked = new Set<string>();
      const classList = {
        toggle: (name: string, on: boolean) => { if (on) locked.add(name); else locked.delete(name); },
        remove: (name: string) => { locked.delete(name); },
      };
      return {
        locked,
        view: { containerEl: { classList, ownerDocument: { activeElement: null }, contains: () => false } },
        getViewState: () => state,
        setViewState: (next: typeof state) => { state = next; return Promise.resolve(); },
        edit: () => { state = { ...state, state: { ...state.state, mode: "source" } }; },
      };
    };
    const dashboard = makeLeaf(home), notes = makeLeaf("Notes.md");
    const events: Record<string, () => void> = {};
    let active = home;
    const app = {
      vault: { getMarkdownFiles: () => [{ path: home }, { path: "Notes.md" }] },
      workspace: {
        getActiveFile: () => ({ path: active }),
        getLeavesOfType: () => [dashboard, notes],
        onLayoutReady: (fn: () => void) => { fn(); },
        on: (name: string, fn: () => void) => { events[name] = fn; },
      },
    };
    const plugin = { app, addCommand: vi.fn(), registerEvent: vi.fn(), register: vi.fn() };
    const lock = registerHomeLock(plugin as unknown as Parameters<typeof registerHomeLock>[0]);
    const settle = () => new Promise<void>(resolve => { setTimeout(resolve, 0); });
    await settle();
    expect(dashboard.getViewState().state).toEqual({ file: home, mode: "preview" });
    expect(dashboard.locked.size).toBe(1);
    expect(notes.getViewState().state.mode).toBe("source");
    expect(notes.locked.size).toBe(0);

    dashboard.edit();
    events["layout-change"]();
    await settle();
    expect(dashboard.getViewState().state.mode).toBe("preview");

    lock.toggle();
    dashboard.edit();
    events["layout-change"]();
    await settle();
    expect(dashboard.getViewState().state.mode).toBe("source");
    expect(dashboard.locked.size).toBe(0);

    active = "Notes.md";
    events["file-open"]();
    await settle();
    expect(lock.isUnlocked()).toBe(false);
    expect(dashboard.getViewState().state.mode).toBe("preview");
  });
});

describe("notes opened from the home page", () => {
  const home = "Game Dashboard.md";
  it("hands back only other notes left in Reading view, unless that's how all notes open", () => {
    expect(needsRelease({ file: "Notes.md", mode: "preview" }, home, false)).toBe(true);
    expect(needsRelease({ file: "Notes.md", mode: "preview" }, home, true)).toBe(false);
    expect(needsRelease({ file: "Notes.md", mode: "source" }, home, false)).toBe(false);
    expect(needsRelease({ file: home, mode: "preview" }, home, false)).toBe(false);
  });

  const setup = (defaultViewMode: string) => {
    let state = { type: "markdown", state: { file: home, mode: "source" } };
    const leaf = {
      view: { containerEl: { classList: { toggle: vi.fn(), remove: vi.fn() }, ownerDocument: { activeElement: null }, contains: () => false } },
      getViewState: () => state,
      setViewState: (next: typeof state) => { state = next; return Promise.resolve(); },
    };
    const events: Record<string, () => void> = {};
    const app = {
      vault: { getMarkdownFiles: () => [{ path: home }, { path: "Notes.md" }], getConfig: () => defaultViewMode },
      workspace: {
        getActiveFile: () => ({ path: state.state.file }),
        getLeavesOfType: () => [leaf],
        onLayoutReady: (fn: () => void) => { fn(); },
        on: (name: string, fn: () => void) => { events[name] = fn; },
      },
    };
    const plugin = { app, addCommand: vi.fn(), registerEvent: vi.fn(), register: vi.fn() };
    registerHomeLock(plugin as unknown as Parameters<typeof registerHomeLock>[0]);
    const settle = () => new Promise<void>(resolve => { setTimeout(resolve, 0); });
    /** Obsidian keeps the tab's mode when a link opens in it. */
    const go = async (file: string, mode = state.state.mode) => {
      state = { ...state, state: { file, mode } };
      events["file-open"]();
      events["layout-change"]();
      await settle();
    };
    return { settle, go, mode: () => state.state.mode };
  };

  it("can be typed in, and the home page locks again on the way back", async () => {
    const { settle, go, mode } = setup("source");
    await settle();
    expect(mode()).toBe("preview");
    await go("Notes.md");
    expect(mode()).toBe("source");
    await go("Notes.md", "preview");
    expect(mode()).toBe("preview");
    await go(home);
    expect(mode()).toBe("preview");
    await go("Notes.md");
    expect(mode()).toBe("source");
  });

  it("stays in Reading view when that's how notes are set to open", async () => {
    const { settle, go, mode } = setup("preview");
    await settle();
    await go("Notes.md");
    expect(mode()).toBe("preview");
  });
});

describe("home button position", () => {
  it("stays fully on screen in every corner, even when the keyboard shrinks the screen", () => {
    for (const height of [852, 420]) for (const x of [0, 1]) for (const y of [0, 1]) {
      const { left, top } = spotToPixels({ x, y }, 393, height);
      expect(left).toBeGreaterThanOrEqual(6);
      expect(left + 54).toBeLessThanOrEqual(393 - 6);
      expect(top).toBeGreaterThanOrEqual(TOP);
      expect(top + 54).toBeLessThanOrEqual(height - 6);
    }
  });
  it("comes back out from behind the three dots and the bottom buttons", () => {
    for (const x of [0, 1]) {
      expect(spotToPixels({ x, y: 0 }, 430, 932).top).toBe(TOP);
      expect(spotToPixels({ x, y: 1 }, 430, 932).top + 54).toBe(932 - BOTTOM);
    }
  });
  it("goes all the way to the top only while Obsidian's buttons are away and nothing is popped up", () => {
    const page = (away: boolean, popup: boolean) => ({ body: { classList: { contains: (name: string) => away && name === "is-hidden-nav" } }, querySelector: () => popup ? {} : null }) as unknown as Document;
    const top = (away: boolean, popup: boolean) => spotToPixels({ x: 1, y: 0 }, 430, 932, topEdge(page(away, popup))).top;
    expect(top(true, false)).toBe(0);
    expect(top(false, false)).toBe(TOP);
    expect(top(true, true)).toBe(TOP);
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
