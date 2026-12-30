import { describe, expect, it, vi } from "vitest";
import { parseFlags } from "../versionLine";

vi.mock("obsidian", () => ({ requestUrl: vi.fn(), normalizePath: (path: string) => path, Notice: class { /* nothing to show in a test */ }, TFile: class { /* no files in a test */ }, Menu: class { /* nothing to show in a test */ }, Modal: class { /* nothing to show in a test */ } }));

describe("colored lines on the front page", () => {
  it("reads what it needs and what for", () => {
    expect(parseFlags("Engine: 0.1.124\r\nRed: Needs your yes, the Rule Book\r\nRed: NEEDS TESTING, 7 things, one at a time\nRed: nothing here\n", "Red")).toEqual([
      "NEEDS YOUR YES: the Rule Book", "NEEDS TESTING: 7 things, one at a time",
    ]);
    expect(parseFlags("Yellow: needs your yes, the Rule Book\nRed: a, b", "Yellow")).toEqual(["NEEDS YOUR YES: the Rule Book"]);
    expect(parseFlags("", "Red")).toEqual([]);
    expect(parseFlags("Red: a, b\nBlue: New, the touch pad is in\n", "Blue")).toEqual(["NEW: the touch pad is in"]);
  });
});
