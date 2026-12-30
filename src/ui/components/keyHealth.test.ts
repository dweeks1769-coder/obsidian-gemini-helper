import { describe, expect, it } from "vitest";
import { judge, keyLine, readBook } from "src/core/keyHealth";

const key = `gsk_${"a".repeat(40)}WXYZ`;
const when = "Dec 29, 4:05 PM";

describe("the check mark on a key", () => {
  it("shows only the end of the key", () => {
    expect(keyLine("")).toContain("Empty");
    expect(keyLine(key)).toContain("WXYZ");
    expect(keyLine(key)).toContain("Not tested yet");
    expect(keyLine(key)).not.toContain("aaaaa");
    expect(JSON.stringify(judge(key, 200, "", when))).not.toContain("aaaaa");
  });
  it("says works, needs a new key, or couldn't tell", () => {
    expect(keyLine(key, judge(key, 200, "", when))).toBe(`✅ A key is in here. It ends in WXYZ. It works (checked ${when}).`);
    expect(keyLine(key, judge(key, 401, "no", when))).toMatch(/^❌.*needs a new key/);
    for (const status of [403, 429, 500, undefined]) expect(keyLine(key, judge(key, status, "it's busy", when))).toMatch(/^⚠️.*it's busy/);
  });
  it("never puts an old key's mark on a new key", () => {
    expect(keyLine(`${key.slice(0, -4)}NEW1`, judge(key, 401, "no", when))).toContain("Not tested yet");
  });
  it("skips anything odd that was saved", () => {
    expect(readBook(null)).toEqual({});
    expect(readBook({ a: null, b: { tail: 4 }, c: judge(key, 200, "", when) })).toEqual({ c: judge(key, 200, "", when) });
  });
});
