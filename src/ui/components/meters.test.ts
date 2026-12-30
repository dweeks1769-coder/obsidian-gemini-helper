import { describe, expect, it } from "vitest";
import { readNow, readRoadmap } from "../metersCore";

describe("progress meters", () => {
  it("reads the job in hand, and shows nothing without one", () => {
    expect(readNow("Engine: 0.1.87\nNow: 2 of 5, The progress meter\nVaults: Fallout")).toEqual({ id: "now", label: "The progress meter", percent: 40, note: "step 2 of 5" });
    expect(readNow("Now: 5 of 5, Done")?.note).toBe("done");
    expect(readNow("Now: 9 of 5, Too far")?.percent).toBe(100);
    for (const odd of ["", "Now: soon", "Now: 1 of 0, Nothing"]) expect(readNow(odd)).toBeUndefined();
  });
  it("reads both of the Roadmap's numbers", () => {
    const note = "# THE ROADMAP\n\n**BIG PICTURE: about 20%** (3 of the 13 main jobs)\n\n**SMALL AND MEDIUM JOBS: about 60%** (12 of 20)\n";
    expect(readRoadmap(note).map(({ id, percent }) => [id, percent])).toEqual([["big", 20], ["small", 60]]);
    expect(readRoadmap("# THE ROADMAP")).toEqual([]);
  });
});
