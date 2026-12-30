import { describe, expect, it } from "vitest";
import { behindList, parseWatch } from "../othersCore";

describe("the outside plugins", () => {
  it("reads which ones to watch", () => {
    expect(parseWatch("Engine: 0.1.102\nWatch: air-sync takezoh/obsidian-air-sync\nWatch: broken\nWatch: easy-git saiki77/Easy-Git\n")).toEqual([
      { id: "air-sync", repo: "takezoh/obsidian-air-sync" }, { id: "easy-git", repo: "saiki77/Easy-Git" }]);
  });

  it("names only the ones with a newer version", () => {
    const installed = [{ id: "a", name: "Air Sync", version: "0.2.2" }, { id: "b", name: "BRAT", version: "2.2.0" }, { id: "c", name: "Never looked up", version: "1.0.0" }];
    expect(behindList(installed, { a: "0.2.10", b: "2.2.0" })).toEqual(["Air Sync 0.2.10"]);
    expect(behindList(installed, {})).toEqual([]);
  });
});
