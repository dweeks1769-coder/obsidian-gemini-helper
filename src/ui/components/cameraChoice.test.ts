import { describe, expect, it } from "vitest";
import { opensRight } from "../cameraChoice";

describe("where the camera's choices open", () => {
  it("opens to the left when the house is on the right side", () => { expect(opensRight(320, 158)).toBe(false); });
  it("opens to the right when the left side is too tight", () => {
    expect(opensRight(10, 158)).toBe(true);
    expect(opensRight(169, 158)).toBe(true);
    expect(opensRight(170, 158)).toBe(false);
  });
});
