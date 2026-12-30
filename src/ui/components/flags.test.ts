import { describe, expect, it, vi } from "vitest";
import { endingKeys, flashes, parseFlags } from "../versionLine";

vi.mock("obsidian", () => ({ requestUrl: vi.fn(), normalizePath: (path: string) => path, Notice: class { /* nothing to show in a test */ }, TFile: class { /* no files in a test */ }, Menu: class { /* nothing to show in a test */ }, Modal: class { /* nothing to show in a test */ } }));

describe("keys that run out", () => {
  it("speaks up two weeks ahead", () => {
    const note = "Ends: 2027-03-22, the GitHub key\nEnds: soon, nothing";
    expect(endingKeys(note, new Date(2027, 2, 1).getTime())).toEqual([]);
    expect(endingKeys(note, new Date(2027, 2, 10).getTime())).toEqual(["KEY RUNS OUT: the GitHub key, Mar 22"]);
    expect(endingKeys(note, new Date(2027, 3, 10).getTime())).toHaveLength(1);
  });
});

describe("colored lines on the front page", () => {
  it("flashes the fresh chat line and nothing else", () => {
    const lines = parseFlags('Yellow: FRESH CHAT, this chat is getting long. Say "make a waypoint", then start a new chat\nYellow: PICK, the symbols', "Yellow");
    expect(lines.map(flashes)).toEqual([true, false]);
  });
  it("reads what it needs and what for", () => {
    expect(parseFlags("Engine: 0.1.124\r\nRed: Needs your yes, the Rule Book\r\nRed: NEEDS TESTING, 7 things, one at a time\nRed: nothing here\n", "Red")).toEqual([
      "NEEDS YOUR YES: the Rule Book", "NEEDS TESTING: 7 things, one at a time",
    ]);
    expect(parseFlags("Yellow: needs your yes, the Rule Book\nRed: a, b", "Yellow")).toEqual(["NEEDS YOUR YES: the Rule Book"]);
    expect(parseFlags("", "Red")).toEqual([]);
    expect(parseFlags("Red: a, b\nGreen: Applied, the touch pad\n", "Green")).toEqual(["APPLIED: the touch pad"]);
  });
});
