import { describe, expect, it, vi } from "vitest";
import { fetchPutIn, parsePutIn } from "../putInCore";

const sha = "a".repeat(64);
const watch = [{ id: "good", repo: "someone/good" }];

describe("outside updates Claude has checked", () => {
  it("only takes plugins on the Watch list, with a whole fingerprint", () => {
    expect(parsePutIn(`Put in: good 1.2.3 ${sha}\r\nPut in: other 1.0.0 ${sha}\nPut in: good 1.2.4 abc\n`, watch)).toEqual([{ id: "good", version: "1.2.3", sha, repo: "someone/good" }]);
  });
  it("never hands over a file that isn't the one that was checked", async () => {
    const item = { id: "good", version: "1.2.3", sha, repo: "someone/good" };
    const get = (version: string) => vi.fn((url: string) => Promise.resolve({ text: url.endsWith("json") ? JSON.stringify({ id: "good", version }) : url, bytes: new ArrayBuffer(1) }));
    const parts = await fetchPutIn(item, get("1.2.3"), () => Promise.resolve(sha));
    expect(parts["main.js"]).toBe("https://github.com/someone/good/releases/download/1.2.3/main.js");
    await expect(fetchPutIn(item, get("1.2.3"), () => Promise.resolve("b"))).rejects.toThrow("isn't the one");
    await expect(fetchPutIn(item, get("9.9.9"), () => Promise.resolve(sha))).rejects.toThrow("different plugin");
  });
});
