import { describe, expect, it } from "vitest";
import { rename, type Pages } from "../frontPageNameCore";

const OLD = JSON.stringify({ homepagePath: "Fallout Dashboard.md", openOnStartup: true });
function vault(notes: string[], setting: string | undefined, broken: { move?: boolean; write?: boolean } = {}) {
  const state = { notes: [...notes], setting };
  const pages: Pages = {
    list: () => [...state.notes],
    move: async (from, to) => {
      if (broken.move) throw new Error("no move");
      state.notes = state.notes.map(path => path === from ? to : path);
    },
    readSetting: async () => state.setting,
    writeSetting: async text => {
      if (broken.write && text !== setting) throw new Error("no write");
      state.setting = text;
    },
  };
  return { state, pages };
}

describe("naming the front page", () => {
  it("moves the note and the homepage setting together, and keeps the other settings", async () => {
    const { state, pages } = vault(["Fallout Dashboard.md", "CLAUDE/x.md"], OLD);
    await rename("Game Engine Dashboard", pages);
    expect(state.notes).toEqual(["Game Engine Dashboard.md", "CLAUDE/x.md"]);
    expect(JSON.parse(state.setting ?? "")).toEqual({ homepagePath: "Game Engine Dashboard.md", openOnStartup: true });
    await rename("Game Engine Dashboard", pages);
    expect(state.notes).toHaveLength(2);
  });

  it("takes a Workshop too, and the house still finds it", async () => {
    const { state, pages } = vault(["Game Engine Dashboard.md"], OLD);
    await rename("Game Workshop", pages);
    expect(state.notes).toEqual(["Game Workshop.md"]);
    expect(JSON.parse(state.setting ?? "")).toEqual({ homepagePath: "Game Workshop.md", openOnStartup: true });
  });

  it("works without the homepage plugin", async () => {
    const { state, pages } = vault(["Fallout Dashboard.md"], undefined);
    await rename("Game Engine Dashboard", pages);
    expect(state).toEqual({ notes: ["Game Engine Dashboard.md"], setting: undefined });
  });

  it("puts everything back when a step fails", async () => {
    const write = vault(["Fallout Dashboard.md"], OLD, { write: true });
    await expect(rename("Game Engine Dashboard", write.pages)).rejects.toThrow("put back");
    expect(write.state).toEqual({ notes: ["Fallout Dashboard.md"], setting: OLD });
    const move = vault(["Fallout Dashboard.md"], OLD, { move: true });
    await expect(rename("Game Engine Dashboard", move.pages)).rejects.toThrow("no move");
    expect(move.state).toEqual({ notes: ["Fallout Dashboard.md"], setting: OLD });
  });

  it("refuses a name that is taken, that the house can't find, or that isn't a plain name", async () => {
    const start = ["Fallout Dashboard.md"];
    await expect(rename("Game Engine Dashboard", vault([...start, "game engine dashboard.md"], OLD).pages)).rejects.toThrow("already");
    await expect(rename("Front Page", vault(start, OLD).pages)).rejects.toThrow("house button");
    await expect(rename("../Dashboard", vault(start, OLD).pages)).rejects.toThrow("won't work");
    await expect(rename("Game Engine Dashboard", vault(["Notes.md"], OLD).pages)).rejects.toThrow("Couldn't find");
  });
});
