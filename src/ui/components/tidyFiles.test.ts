import { describe, expect, it } from "vitest";
import { parseJobs } from "../applyListCore";
import { isSafe } from "../safeJobs";
import { blocked, moveAll, parseMoves, readMoves, type Files } from "../tidyFilesCore";

const vault = (...paths: string[]) => {
  const set = new Set(paths);
  const files: Files = { exists: path => set.has(path), keep: ["CLAUDE", "Game Dashboard.md"] };
  const move = (from: string, to: string) => {
    if (from === "bad.png") return Promise.reject(new Error("Broke."));
    set.delete(from); set.add(to);
    return Promise.resolve();
  };
  return { set, files, move };
};

describe("tidy files", () => {
  it("moves into Archive or Junk, and back out", async () => {
    const { set, files, move } = vault("a.png", "Old");
    await moveAll([{ from: "a.png", to: "Junk/a.png" }, { from: "Old", to: "Archive/Old" }], files, move);
    expect([...set]).toEqual(["Junk/a.png", "Archive/Old"]);
    await moveAll([{ from: "Junk/a.png", to: "a.png" }], files, move);
    expect(set.has("a.png")).toBe(true);
  });

  it("never touches Claude's folder, the front page, hidden files, or a file that's in the way", () => {
    const { files } = vault("a.png", "Junk/a.png", "CLAUDE/x.md", "Game Dashboard.md", ".obsidian/app.json");
    for (const [from, to] of [["CLAUDE/x.md", "Junk/x.md"], ["claude", "Junk/claude"], ["Game Dashboard.md", "Junk/g.md"], [".obsidian/app.json", "Junk/app.json"],
      ["a.png", "Junk/a.png"], ["a.png", "b.png"], ["a.png", "Junk/../b.png"], ["gone.png", "Junk/gone.png"], ["Junk/a.png", "CLAUDE/a.png"]]) {
      expect(blocked({ from, to }, files), `${from} to ${to}`).toBeTruthy();
    }
  });

  it("moves nothing if one can't go, and puts everything back if one fails", async () => {
    const { set, files, move } = vault("a.png", "bad.png");
    await expect(moveAll([{ from: "a.png", to: "Junk/a.png" }, { from: "gone.png", to: "Junk/g.png" }], files, move)).rejects.toThrow("Nothing was moved");
    await expect(moveAll([{ from: "a.png", to: "Junk/x" }, { from: "bad.png", to: "Junk/X" }], files, move)).rejects.toThrow("same place");
    await expect(moveAll([{ from: "a.png", to: "Junk/a.png" }, { from: "bad.png", to: "Junk/bad.png" }], files, move)).rejects.toThrow("put back");
    expect([...set].sort()).toEqual(["a.png", "bad.png"]);
  });

  it("always waits for a tap", () => {
    const note = (extra: object) => `\`\`\`apply-list\n${JSON.stringify([{ id: "a", title: "A", ...extra }])}\n\`\`\``;
    expect(isSafe(parseJobs(note({ commands: ["fallout:map-phone"], moves: { "a.png": "Junk/a.png" } }))[0], "fallout")).toBe(false);
    expect(() => parseJobs(note({ moves: ["a.png"] }))).toThrow("aren't written right");
    expect(() => parseMoves({ a: 1 })).toThrow("aren't written right");
    expect(readMoves([{ from: "a", to: "b" }, 5, null])).toEqual([{ from: "a", to: "b" }]);
  });
});
