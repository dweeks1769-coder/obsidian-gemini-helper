import { describe, expect, it } from "vitest";
import { fit, pictureName } from "../sendPicture";

describe("sending a picture", () => {
  it("cuts a big picture down and leaves a small one alone", () => {
    expect(fit(1290, 2796, 1600)).toEqual({ width: 738, height: 1600 });
    expect(fit(300, 200, 1600)).toEqual({ width: 300, height: 200 });
  });
  it("names pictures by time, with no two alike", () => {
    const when = new Date(2026, 11, 29, 5, 6, 7);
    expect(pictureName(when, 0)).toBe("2026-12-29 050607.jpg");
    expect(pictureName(when, 1)).toBe("2026-12-29 050607 2.jpg");
  });
});
