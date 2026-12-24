import { describe, expect, it } from "vitest";
import { canStamp, nextNoteNumber, noteStamp } from "../noteStamp";
import { BREAK_MS, wasAway } from "../homeReturn";

describe("note stamp", () => {
  it("counts on from the highest stamped note", () => {
    expect(nextNoteNumber([])).toBe(1);
    expect(nextNoteNumber(["Roadmap", "NOTE 9 - Monday", "NOTE 12 - Tuesday", "MY NOTE 40 - no"])).toBe(13);
  });
  it("writes the number, day, date and time", () => {
    expect(noteStamp(3, new Date(2026, 11, 24, 14, 35))).toBe("# NOTE 3 - Thursday, December 24, 2026, 2:35 PM\n\n");
  });
  it("leaves templates and other files alone", () => {
    expect(canStamp("Untitled.md")).toBe(true);
    expect(canStamp("Claude/Untitled.md")).toBe(true);
    expect(canStamp("Templates/Untitled.md")).toBe(false);
    expect(canStamp("Untitled.canvas")).toBe(false);
  });
});

describe("home after a break", () => {
  it("only counts a real break", () => {
    expect(wasAway(null, 1e9)).toBe(false);
    expect(wasAway(1000, 1000 + BREAK_MS - 1)).toBe(false);
    expect(wasAway(1000, 1000 + BREAK_MS)).toBe(true);
  });
});
