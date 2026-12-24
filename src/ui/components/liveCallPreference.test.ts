import { describe, expect, it } from "vitest";
import { parseLiveCallPreference } from "./liveCallPreference";

const parse = (saved: unknown) => parseLiveCallPreference(saved, ["m1", "m2"], ["Kore", "Puck"]);

describe("live call preference", () => {
  it("remembers the switches and lists as they were left", () => {
    const choices = { model: "m2", voice: "Puck", thinkingLevel: "LOW", linkChat: true, includeContext: false, fileAccess: true, writeAccess: true, webSearch: "brave" };
    expect(parse(choices)).toEqual(choices);
  });
  it("drops a voice or model that no longer exists", () => {
    expect(parse({ model: "gone", voice: "gone" })).toMatchObject({ model: undefined, voice: undefined });
  });
  it("never turns writing on by itself", () => {
    for (const saved of [null, undefined, "yes", {}, { writeAccess: "true" }, { writeAccess: 1 }]) expect(parse(saved).writeAccess ?? false).toBe(false);
  });
});
