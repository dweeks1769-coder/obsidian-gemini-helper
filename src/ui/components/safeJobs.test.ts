import { describe, expect, it } from "vitest";
import { parseJobs } from "../applyListCore";
import { goodMoment, isSafe, needsNoTap, QUIET_MS } from "../safeJobs";

const job = (extra: object) => parseJobs(`\`\`\`apply-list\n${JSON.stringify([{ id: "a", title: "A", ...extra }])}\n\`\`\``)[0];

describe("safe jobs", () => {
  it("lets only the read-only commands run without a tap", () => {
    expect(isSafe(job({ commands: ["fallout:map-phone"] }), "fallout")).toBe(true);
    expect(isSafe(job({ commands: ["fallout:map-phone", "fallout:name-front-page"] }), "fallout")).toBe(false);
    expect(isSafe(job({ commands: ["other:map-phone"] }), "fallout")).toBe(false);
    expect(isSafe(job({ commands: ["fallout:map-phone"], settings: { showLineNumber: true } }), "fallout")).toBe(false);
    expect(isSafe(job({ commands: ["fallout:map-phone"], frontPage: "X Dashboard" }), "fallout")).toBe(false);
    expect(isSafe(job({ commands: ["fallout:map-phone"], safe: true, settings: { a: 1 } }), "fallout")).toBe(false);
    expect(isSafe(job({}), "fallout")).toBe(false);
  });

  it("needs no tap once he said yes, and still waits for one without it", () => {
    const change = { settings: { showLineNumber: true } };
    expect(needsNoTap(job({ ...change, yes: "Yes, do it." }), "fallout")).toBe(true);
    expect(needsNoTap(job({ commands: ["fallout:name-front-page"], frontPage: "X", yes: "Yes." }), "fallout")).toBe(true);
    expect(needsNoTap(job({ commands: ["fallout:map-phone"] }), "fallout")).toBe(true);
    // No yes, an empty one, or anything that isn't his words, waits.
    for (const extra of [{}, { yes: "" }, { yes: "  " }, { yes: true }, { yes: 1 }]) expect(needsNoTap(job({ ...change, ...extra }), "fallout")).toBe(false);
  });

  it("waits for the front page, quiet hands and no call", () => {
    const good = { now: QUIET_MS, lastTouch: 0, visible: true, atHome: true, onCall: false };
    expect(goodMoment(good)).toBe(true);
    for (const bad of [{ lastTouch: 1 }, { visible: false }, { atHome: false }, { onCall: true }]) expect(goodMoment({ ...good, ...bad })).toBe(false);
  });
});
