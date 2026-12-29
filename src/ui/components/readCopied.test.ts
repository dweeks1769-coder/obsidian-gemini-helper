import { describe, expect, it } from "vitest";
import { readCopied } from "../settings/readCopied";

describe("reading what was copied", () => {
  it("moves on when one way is refused, missing or empty", async () => {
    const { text, tried } = await readCopied([
      ["a", () => Promise.reject(new TypeError("secret words"))],
      ["b", () => undefined],
      ["c", () => Promise.resolve(" ")],
      ["d", () => Promise.resolve(" key ")],
    ]);
    expect(text).toBe("key");
    expect(tried).toEqual(["a: TypeError", "b: not there", "c: empty"]);
  });

  it("comes back empty when nothing works", async () => {
    expect((await readCopied([["a", () => { throw new Error("no"); }]])).text).toBe("");
  });
});
