import { describe, expect, it } from "vitest";
import { dueForLook, FRESH_MS, parseLook } from "../lookNow";

describe("a picture when he says look", () => {
  const asked = "2026-12-30T17:41:05Z", then = Date.parse(asked);
  const moment = { asked, done: null as unknown, now: then + 40_000, visible: true };

  it("reads when Claude asked", () => {
    expect(parseLook(`Engine: 0.1.137\nLook: ${asked}\nYellow: a, b`)).toBe(asked);
    expect(parseLook(`Look: ${asked}\r\n`)).toBe(asked);
    expect(parseLook("Look: now")).toBe("");
    expect(parseLook("")).toBe("");
  });

  it("takes one picture for each ask", () => {
    expect(dueForLook(moment)).toBe(true);
    expect(dueForLook({ ...moment, done: asked })).toBe(false);
    expect(dueForLook({ ...moment, done: "2026-12-30T17:00:00Z" })).toBe(true);
  });

  it("never takes one late, out of sight, or without an ask", () => {
    expect(dueForLook({ ...moment, now: then + FRESH_MS + 1 })).toBe(false);
    expect(dueForLook({ ...moment, now: then - 10 * 60_000 })).toBe(false);
    expect(dueForLook({ ...moment, visible: false })).toBe(false);
    expect(dueForLook({ ...moment, asked: "" })).toBe(false);
  });
});
