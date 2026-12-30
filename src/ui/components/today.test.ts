import { describe, expect, it } from "vitest";
import { readToday } from "../todayCore";

describe("today's list", () => {
  it("reads the day and each line under it", () => {
    expect(readToday("Engine: 0.1.101\r\nToday: Tuesday, Dec 29\r\n- done: The table\r\n- now: The Today box\r\n- next: Tweaker vault\r\nVaults: Fallout")).toEqual({
      day: "Tuesday, Dec 29",
      items: [{ name: "The table", mark: "done" }, { name: "The Today box", mark: "now" }, { name: "Tweaker vault", mark: "next" }],
    });
  });

  it("stays empty without a list, and leaves other lines alone", () => {
    expect(readToday("Now: 2 of 4, A job\n- done: not today's").items).toEqual([]);
    expect(readToday("Today: Tuesday, Dec 29\n\n- done: after a gap").items).toEqual([]);
    expect(readToday("Today: Tuesday, Dec 29\n- next: Last line").items).toHaveLength(1);
  });
});
