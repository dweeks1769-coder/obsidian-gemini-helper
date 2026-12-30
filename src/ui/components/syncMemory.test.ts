import { describe, expect, it } from "vitest";
import { mendFolder, quietBanners } from "../syncMemory";
import { examine, goodRun, readSuspects, type FileRecord, type Mapping, type SyncRun } from "../syncMemoryCore";

const sha = (letter: string) => letter.repeat(40);
const file = (letter: string, mtime = 1_000_000): FileRecord => ({ sha: sha(letter), size: 5, mtime });
const run = (extra: Partial<SyncRun> = {}): SyncRun => ({ timestamp: 9_000_000, durationMs: 1000, destinationId: "d", ok: true, conflicts: 0, filesTouched: 0, changedPaths: [], ...extra });
const folder = (extra: Partial<Mapping> = {}, files: Record<string, FileRecord> = { "a.md": file("a") }): Mapping =>
  ({ id: "m", direction: "both", destinations: [{ id: "d", lastSyncState: { files } }], ...extra });
const seen = { "a.md": { sha: sha("b"), seen: 8_000_000 } };

describe("Easy Git's memory", () => {
  it("only remembers a mismatch the first time, then corrects it after another clean sync", () => {
    const first = examine({ "a.md": file("a") }, { "a.md": file("b") }, run(), {}, 9_001_000);
    expect(first).toEqual({ fixes: {}, suspects: { "a.md": { sha: sha("b"), seen: 9_001_000 } } });
    const second = examine({ "a.md": file("a") }, { "a.md": file("b") }, run({ timestamp: 9_600_000 }), first.suspects, 9_601_000);
    expect(second).toEqual({ fixes: { "a.md": file("b") }, suspects: {} });
  });

  it("leaves a note alone when it was edited, changed again, or touched by that sync", () => {
    const old = { "a.md": file("a") };
    expect(examine(old, { "a.md": file("b", 8_999_500) }, run(), seen, 9_001_000).fixes).toEqual({});
    expect(examine(old, { "a.md": file("c") }, run(), seen, 9_001_000)).toEqual({ fixes: {}, suspects: { "a.md": { sha: sha("c"), seen: 9_001_000 } } });
    expect(examine(old, { "a.md": file("b") }, run({ changedPaths: ["x.md → a.md"], filesTouched: 1 }), seen, 9_001_000).fixes).toEqual({});
    expect(examine(old, { "a.md": { sha: sha("b"), size: 5 } }, run(), seen, 9_001_000).fixes).toEqual({});
  });

  it("never adds or drops a note, and ignores ones that already match", () => {
    expect(examine({ "a.md": file("a"), "gone.md": file("a") }, { "a.md": file("a"), "new.md": file("b") }, run(), {}, 9_001_000)).toEqual({ fixes: {}, suspects: {} });
  });

  it("trusts only a clean two way sync to one place", () => {
    expect(goodRun(folder(), [run()])).toBeTruthy();
    for (const bad of [{ ok: false }, { conflicts: 1 }, { filesTouched: 3 }, { changedPaths: undefined }, { timestamp: Number.NaN }]) expect(goodRun(folder(), [run(bad), run()])).toBeUndefined();
    expect(goodRun(folder({ direction: "pull" }), [run()])).toBeUndefined();
    expect(goodRun(folder({ paused: true }), [run()])).toBeUndefined();
    expect(goodRun(folder({ destinations: [{ id: "d", lastSyncState: { files: {} }, encryption: {} }] }), [run()])).toBeUndefined();
    expect(goodRun(folder({ destinations: [{ id: "d", lastSyncState: { files: {} } }, { id: "e" }] }), [run()])).toBeUndefined();
    expect(goodRun(folder(), "junk")).toBeUndefined();
    expect(readSuspects({ a: 1, b: { sha: "x", seen: 1 } })).toEqual({});
  });

  const git = (log: SyncRun[], during = () => { /* nothing happens */ }) => {
    let saves = 0;
    const settings = { mappings: [folder()], syncLog: log, get auth(): never { throw new Error("read the sign-in"); } };
    return {
      settings, saves: () => saves, isSyncing: () => false,
      scanLocalShas: () => { during(); return Promise.resolve({ "a.md": file("b") }); },
      saveSettings: () => { saves += 1; return Promise.resolve(); },
    };
  };

  it("saves through Easy Git once, only when something was corrected, and never reads the sign-in", async () => {
    const easy = git([run()]);
    let stored: unknown = { m: seen };
    const mend = () => mendFolder(easy, easy.settings.mappings[0], () => stored, value => { stored = value; });
    expect(await mend()).toBe(1);
    expect(easy.settings.mappings[0].destinations[0].lastSyncState?.files["a.md"]).toEqual(file("b"));
    expect(stored).toEqual({ m: {} });
    expect(await mend()).toBe(0);
    expect(easy.saves()).toBe(1);
  });

  it("backs off when another sync finishes while it is looking", async () => {
    const log = [run()];
    const easy = git(log, () => { log.unshift(run({ timestamp: 9_500_000 })); });
    expect(await mendFolder(easy, easy.settings.mappings[0], () => ({ m: seen }), () => { throw new Error("stored"); })).toBe(0);
    expect(easy.saves()).toBe(0);
  });

  it("turns the banners down to errors only, once, and never in the middle of a sync", async () => {
    let saves = 0, syncing = true;
    const settings: { mappings: Mapping[]; showNotifications: boolean; notificationLevel?: string } = { mappings: [folder()], showNotifications: true };
    const easy = { settings, isSyncing: () => syncing, saveSettings: () => { saves++; return Promise.resolve(); } };
    expect(await quietBanners(easy)).toBe(false);
    expect(settings.notificationLevel).toBeUndefined();
    syncing = false;
    expect(await quietBanners(easy)).toBe(true);
    expect(settings.notificationLevel).toBe("errors");
    settings.notificationLevel = "off";
    expect(await quietBanners(easy)).toBe(true);
    expect([settings.notificationLevel, saves]).toEqual(["off", 1]);
  });
});
