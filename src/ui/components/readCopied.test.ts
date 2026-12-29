import { describe, expect, it, vi } from "vitest";
import { readCopied, withLimit } from "../settings/readCopied";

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

  it("gives up when the phone never answers", async () => {
    vi.stubGlobal("window", globalThis);
    expect(await withLimit(new Promise<string>(() => { /* never */ }), 5)).toBeUndefined();
    expect(await withLimit(Promise.resolve("key"), 1000)).toBe("key");
    vi.unstubAllGlobals();
  });
});
