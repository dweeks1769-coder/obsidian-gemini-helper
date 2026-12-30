import { describe, expect, it } from "vitest";
import { ALL_SETS, buttonName, findSet, isPicture } from "../buttonSymbols";

describe("the button sets", () => {
  it("starts on the Shaded steel", () => {
    expect(findSet(null).id).toBe("shaded");
    expect(findSet("a set that's gone").id).toBe("shaded");
    expect(findSet("round").name).toBe("Round, metal rim");
  });
  it("has something for every button in every set", () => {
    for (const { pictures } of ALL_SETS) expect(Object.values(pictures).filter(Boolean)).toHaveLength(7);
    expect(new Set(ALL_SETS.map(({ id }) => id)).size).toBe(ALL_SETS.length);
    expect(isPicture(ALL_SETS[0].pictures.House)).toBe(true);
  });
  it("knows the buttons by his names", () => {
    expect(buttonName("Gear, Settings")).toBe("Gear");
    expect(buttonName("Menu")).toBeUndefined();
  });
});
