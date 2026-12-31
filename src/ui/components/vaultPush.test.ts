import { describe, expect, it } from "vitest";
import { changedSince, COPIED_AT, freshMarks, KEPT, programs, pushTo } from "../vaultPushCore";
import type { PhoneFiles } from "../vaultSaveCore";

const bytes = (text: string) => new TextEncoder().encode(text);
const words = (data?: Uint8Array) => new TextDecoder().decode(data);

function phone() {
  const files = new Map<string, Uint8Array>([["D/Tweaker/a.md", bytes("old")], ["D/Tweaker/mine.md", bytes("only here")]]), folders = new Set(["D", "D/Tweaker"]);
  const fake: PhoneFiles = {
    exists: path => Promise.resolve(files.has(path) || folders.has(path)),
    mkdir: path => { if (!folders.has(path.slice(0, path.lastIndexOf("/")))) return Promise.reject(new Error("no folder")); folders.add(path); return Promise.resolve(); },
    writeBinary: (path, data) => { files.set(path, new Uint8Array(data)); return Promise.resolve(); },
    readBinary: path => Promise.resolve((files.get(path) ?? bytes("")).slice().buffer as ArrayBuffer),
    rename: () => Promise.reject(new Error("never")),
  };
  return { fake, files };
}
const from = (notes: Record<string, string>) => (path: string) => Promise.resolve(bytes(notes[path]).slice().buffer as ArrayBuffer);

describe("the Workshop updates the Tweaker, one way", () => {
  it("only takes what changed, and never the syncing", () => {
    expect(changedSince([{ path: "a.md", mtime: 5 }, { path: "b.md", mtime: 1 }, { path: "SA Files/c.md", mtime: 9 }, { path: "../x.md", mtime: 9 }], 5)).toEqual(["a.md"]);
    const all = programs(".obsidian", [".obsidian/plugins/fallout", ".obsidian/plugins/air-sync", ".obsidian/plugins/Easy-Git"]);
    expect(all).toEqual(["main.js", "manifest.json", "styles.css"].map(file => `.obsidian/plugins/fallout/${file}`));
    expect(freshMarks(null)).toEqual({ at: COPIED_AT, wrote: {} });
  });
  it("writes the new ones, keeps what it wrote over once, and leaves the rest", async () => {
    const { fake, files } = phone(), marks = freshMarks(null);
    expect(await pushTo(fake, "D/Tweaker", from({ "a.md": "new", "deep/in/b.md": "b" }), ["a.md", "deep/in/b.md"], [], marks, "day")).toEqual({ wrote: 2, kept: 1 });
    expect(words(files.get("D/Tweaker/a.md"))).toBe("new");
    expect(words(files.get("D/Tweaker/deep/in/b.md"))).toBe("b");
    expect(words(files.get(`D/Tweaker/${KEPT}/day/a.md`))).toBe("old");
    expect(words(files.get("D/Tweaker/mine.md"))).toBe("only here");
    // Its own earlier work doesn't pile up. Something changed in the Tweaker does get kept.
    expect(await pushTo(fake, "D/Tweaker", from({ "a.md": "newer" }), ["a.md"], [], marks, "two")).toEqual({ wrote: 1, kept: 0 });
    files.set("D/Tweaker/a.md", bytes("tweaked"));
    expect(await pushTo(fake, "D/Tweaker", from({ "a.md": "newest" }), ["a.md"], [], marks, "three")).toEqual({ wrote: 1, kept: 1 });
    expect(words(files.get(`D/Tweaker/${KEPT}/three/a.md`))).toBe("tweaked");
  });
  it("stops when the Tweaker isn't there, or a path points outside it", async () => {
    const { fake } = phone();
    await expect(pushTo(fake, "D/Nope", from({}), [], [], freshMarks(null), "d")).rejects.toThrow();
    await expect(pushTo(fake, "D/Tweaker", from({ "../a.md": "x" }), ["../a.md"], [], freshMarks(null), "d")).rejects.toThrow("outside");
  });
});
