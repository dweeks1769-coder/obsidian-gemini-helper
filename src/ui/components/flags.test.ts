import { describe, expect, it, vi } from "vitest";
import { endingKeys, parseFlags } from "../versionLine";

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
  it("has a line of its own for his yes", () => {
    expect(parseFlags("Purple: needs your yes, update 0.1.134\nYellow: a, b", "Purple")).toEqual(["NEEDS YOUR YES: update 0.1.134"]);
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
