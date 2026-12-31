import { describe, expect, it } from "vitest";
import { filled, going, moving, projectPercent, readJobs, status, summary, working } from "../metersCore";

const lines = (count: number) => Array.from({ length: count }, (_, i) => `Now: ${i % 3} of 2, Job ${i}`).join("\n");

describe("the progress bar", () => {
  it("says when a job waits for his yes, not just on hold", () => {
    const [job] = readJobs("Now: 2 of 4 yes, Update 0.1.134");
    expect(job.wait).toBe("yes");
    expect(status(job)).toBe("? Needs your yes");
    expect(working([job])).toBeUndefined();
  });
  it("reads every job, however many there are", () => {
    for (const count of [0, 1, 6, 12]) expect(readJobs(`Engine: 0.1.89\n${lines(count)}\nVaults: Fallout`)).toHaveLength(count);
    expect(readJobs("Now: 9 of 5, Too far")[0]).toEqual({ name: "Too far", step: 5, steps: 5 });
    for (const odd of ["", "Now: soon", "Now: 1 of 0, Nothing", "Now: 1 of 2,"]) expect(readJobs(odd)).toEqual([]);
  });
  it("fills each piece by its own steps, and sums them all up", () => {
    const jobs = readJobs("Now: 4 of 4, A\nNow: 1 of 4, B\nNow: 0 of 3, C");
    expect(jobs.map(filled)).toEqual([100, 25, 0]);
    expect(summary(jobs)).toEqual({ left: "3 jobs going", right: "42%" });
    expect(summary(jobs.slice(1, 2))).toEqual({ left: "B", right: "25%" });
  });
  it("says what's moving and what's waiting", () => {
    const jobs = readJobs("Now: 1 of 4, A\nNow: 3 of 4 needs attention, B\nNow: 2 of 4 hold, C\nNow: 4 of 4 needs attention, D");
    expect(jobs.map(status)).toEqual(["🛠️ In progress", "🛑 Needs attention", "🛠️ On hold", "✅ Completed"]);
    expect(jobs.map(({ name }) => name)).toEqual(["A", "B", "C", "D"]);
    expect(summary(jobs).left).toBe("2 going, 2 waiting");
  });
  it("shows a wrench on what's built and needs him, and a hammer and wrench on Claude's own", () => {
    const jobs = readJobs("Now: 3 of 4 hold, A\nNow: 0 of 4 hold, B\nNow: 1 of 4, C\nNow: 3 of 4 yes, D\nNow: 3 of 4 needs attention, E");
    expect(jobs.map(job => status(job).split(" ")[0])).toEqual(["🔧", "🛠️", "🛠️", "?", "🛑"]);
    expect(jobs.map(moving)).toEqual([false, false, true, false, false]);
  });
  it("picks out the one being worked on right now", () => {
    expect(working(readJobs("Now: 4 of 4, A\nNow: 1 of 4 hold, B\nNow: 2 of 4, C\nNow: 1 of 4, D"))?.name).toBe("C");
    expect(working(readJobs("Now: 1 of 4 hold, A\nNow: 4 of 4, B"))).toBeUndefined();
  });
  it("flashes only what's moving", () => {
    expect(readJobs("Now: 1 of 4, A\nNow: 0 of 4, B\nNow: 1 of 4 hold, C\nNow: 2 of 4 yes, D\nNow: 2 of 4 needs attention, E\nNow: 4 of 4, F").map(moving)).toEqual([true, true, false, false, false, false]);
  });
  it("has one bar for one job, and up to three when more are moving", () => {
    for (const [count, bars] of [[0, 0], [1, 1], [2, 2], [3, 2], [5, 3], [31, 3]]) expect(going(readJobs(lines(count)))).toHaveLength(bars);
    expect(going(readJobs("Now: 3 of 4 hold, A\nNow: 0 of 4 yes, B\nNow: 1 of 4, C\nNow: 2 of 4, D")).map(({ name }) => name)).toEqual(["C", "D"]);
    expect(going(readJobs("Now: 3 of 4 hold, A\nNow: 1 of 4, C"))).toHaveLength(1);
    expect(going(readJobs("Now: 3 of 4 hold, A\nNow: 0 of 4 yes, B")).map(({ name }) => name)).toEqual(["A"]);
  });
  it("reads the whole project's number off the Roadmap", () => {
    expect(projectPercent("**BIG PICTURE: about 20%** (3 of the 13 main jobs)\n\n**SMALL AND MEDIUM JOBS: about 60%** (12 of 20)")).toBe("20%");
    expect(projectPercent("# THE ROADMAP")).toBe("");
  });
});
