import { describe, expect, it } from "vitest";
import { belongsHere, markDone, parseBuffer, parseJobs, waiting } from "../applyListCore";

const note = (data: unknown) => `# APPLY LIST\n\nWords.\n\n\`\`\`apply-list\n${JSON.stringify(data, null, 2)}\n\`\`\`\n`;
const job = (id: string, extra = {}) => ({ id, title: `Job ${id}`, commands: ["fallout:map-phone"], ...extra });

describe("apply list", () => {
  it("reads every job in order", () => {
    const jobs = parseJobs(note([job("a", { settings: { showLineNumber: false }, pros: ["fast"], cons: ["none"], pick: "do it" }), job("b")]));
    expect(jobs.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(jobs[0]).toMatchObject({ frontPage: "", pros: ["fast"], cons: ["none"], pick: "do it", request: { settings: { showLineNumber: false }, commands: ["fallout:map-phone"] } });
  });

  it("runs nothing when any part of the list is wrong", () => {
    expect(() => parseJobs("```apply-list\n[oops\n```")).toThrow("wrong");
    expect(() => parseJobs(note([job("a"), { title: "no id" }]))).toThrow("wrong");
    expect(() => parseJobs(note([job("a"), job("a")]))).toThrow("wrong");
    expect(() => parseJobs(note([job("a", { settings: { x: { y: 1 } } })]))).toThrow("aren't written right");
  });

  it("has nothing waiting without a list", () => {
    expect(parseJobs("# APPLY LIST\n\nNothing.")).toEqual([]);
    expect(parseJobs(note([]))).toEqual([]);
  });

  it("drops a finished job, and forgets ones no longer listed", () => {
    const jobs = parseJobs(note([job("a"), job("b")]));
    const done = markDone(["old", 5], "a", jobs);
    expect(done).toEqual(["a"]);
    expect(waiting(jobs, done).map(({ id }) => id)).toEqual(["b"]);
    expect(waiting(jobs, null)).toHaveLength(2);
  });

  it("takes the words above Undo from the note, or none", () => {
    expect(parseBuffer("# APPLY LIST\n\nBuffer: Hello there \n\n```apply-list\n[]\n```")).toBe("Hello there");
    expect(parseBuffer("Buffer:\n\n```apply-list\n[]\n```")).toBe("");
    expect(parseBuffer("No words.")).toBe("");
  });

  it("goes right under the Roadmap link, or on top without one", () => {
    const page = "Welcome\n\n[[Claude/For Darren/The Roadmap|THE ROADMAP]]\n\n[OPEN CLAUDE](claude://)";
    expect([0, 2, 4].map(line => belongsHere(page, line, line))).toEqual([false, true, false]);
    expect([0, 2].map(line => belongsHere("Welcome\n\nNotes", line, line))).toEqual([true, false]);
  });
});
