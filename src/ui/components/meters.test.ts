import { describe, expect, it } from "vitest";
import { filled, projectPercent, readJobs, summary } from "../metersCore";

const lines = (count: number) => Array.from({ length: count }, (_, i) => `Now: ${i % 3} of 2, Job ${i}`).join("\n");

describe("the progress bar", () => {
  it("makes one piece for each job, however many there are", () => {
    for (const count of [0, 1, 6, 12]) expect(readJobs(`Engine: 0.1.89\n${lines(count)}\nVaults: Fallout`)).toHaveLength(count);
    expect(readJobs("Now: 9 of 5, Too far")[0]).toEqual({ name: "Too far", step: 5, steps: 5 });
    for (const odd of ["", "Now: soon", "Now: 1 of 0, Nothing", "Now: 1 of 2,"]) expect(readJobs(odd)).toEqual([]);
  });
  it("fills each piece by its own steps, and sums them all up", () => {
    const jobs = readJobs("Now: 4 of 4, A\nNow: 1 of 4, B\nNow: 0 of 3, C");
    expect(jobs.map(filled)).toEqual([100, 25, 0]);
    expect(summary(jobs)).toEqual({ left: "3 jobs, 1 done", right: "42%" });
    expect(summary(jobs.slice(1, 2))).toEqual({ left: "B", right: "25%" });
  });
  it("reads the whole project's number off the Roadmap", () => {
    expect(projectPercent("**BIG PICTURE: about 20%** (3 of the 13 main jobs)\n\n**SMALL AND MEDIUM JOBS: about 60%** (12 of 20)")).toBe("20%");
    expect(projectPercent("# THE ROADMAP")).toBe("");
  });
});
