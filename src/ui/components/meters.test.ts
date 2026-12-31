import { describe, expect, it } from "vitest";
import { filled, going, lists, moving, projectPercent, readJobs, rows, status, summary, working } from "../metersCore";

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
  it("puts the jobs that don't touch in the bundle, and the one that does on the single track", () => {
    const shown = (note: string) => going(readJobs(note)).map(({ label, jobs }) => [label, ...jobs.map(({ name }) => name)]);
    expect(shown("")).toEqual([]);
    expect(shown("Now: 3 of 4 hold, A\nNow: 0 of 4 yes, B")).toEqual([["", "A"]]);
    expect(shown("Now: 3 of 4 hold, A\nNow: 1 of 4, C")).toEqual([["2 Single", "C"]]);
    expect(shown("Now: 1 of 4, A\nNow: 1 of 4, B\nNow: 0 of 4, C")).toEqual([["1 Bundle", "A"], ["1 Bundle", "B"], ["1 Bundle", "C"]]);
    expect(shown("Single: B\nNow: 1 of 4, A\nNow: 1 of 4, B\nNow: 0 of 4, C\nNow: 0 of 4, D\nNow: 0 of 4, E")).toEqual([["1 Bundle", "A"], ["1 Bundle", "C"], ["1 Bundle", "D"], ["2 Single", "B"]]);
    expect(going(readJobs("Now: 1 of 4, A\nNow: 3 of 4, B")).map(({ jobs }) => summary(jobs).right)).toEqual(["25%", "75%"]);
  });
  it("turns a bar red by itself after seven minutes, and keeps it on the bars", () => {
    const start = Date.parse("2026-12-31T14:28:01Z"), note = "Moved: 2026-12-31T14:28:01Z, A, with a comma\nMoved: 2026-12-31T14:28:01Z, C\nNow: 0 of 4, A, with a comma\nNow: 0 of 4, B\nNow: 0 of 4 hold, C";
    const waits = (minutes: number) => readJobs(note, start + minutes * 60_000).map(({ wait }) => wait);
    expect(waits(6.9)).toEqual([undefined, undefined, "hold"]);
    expect(waits(7.1)).toEqual(["needs attention", undefined, "hold"]);
    expect(going(readJobs(note, start + 8 * 60_000)).map(({ jobs }) => jobs[0].name)).toEqual(["A, with a comma", "B"]);
  });
  it("always shows the bundle and the single track on the table", () => {
    const shown = (note: string) => rows(readJobs(note)).map(({ label, jobs }) => [label, ...jobs.map(({ name }) => name)]);
    expect(shown("Now: 1 of 4 hold, A")).toEqual([["1 Bundle"], ["2 Single"]]);
    expect(shown("Now: 1 of 4, A")).toEqual([["1 Bundle"], ["2 Single", "A"]]);
    expect(shown("Single: B\nNow: 1 of 4, A\nNow: 1 of 4, B")).toEqual([["1 Bundle", "A"], ["2 Single", "B"]]);
  });
  it("gives the bundle, the single track and Darren a list each", () => {
    const shown = (note: string) => lists(readJobs(note)).map(({ label, jobs }) => [label, ...jobs.map(({ name }) => name)]);
    expect(shown("Single: B\nNow: 1 of 4, A\nNow: 1 of 4, B\nNow: 0 of 4 hold, C\nNow: 3 of 4 hold, D\nNow: 2 of 4 yes, E\nNow: 0 of 4 needs attention, F\nNow: 4 of 4, G")).toEqual([["1 Bundle", "A", "C", "G"], ["2 Single", "B"], ["Your QE", "D", "E", "F"]]);
    expect(shown("Now: 1 of 4, A\nNow: 0 of 4 yes, B")).toEqual([["1 Bundle"], ["2 Single", "A"], ["Your QE", "B"]]);
  });
  it("reads the whole project's number off the Roadmap", () => {
    expect(projectPercent("**BIG PICTURE: about 20%** (3 of the 13 main jobs)\n\n**SMALL AND MEDIUM JOBS: about 60%** (12 of 20)")).toBe("20%");
    expect(projectPercent("# THE ROADMAP")).toBe("");
  });
});
