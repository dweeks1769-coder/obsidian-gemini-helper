import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { carry, fit, pictureName } from "../sendPicture";
import { boxWords, plain } from "../snapshot";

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

describe("taking a picture to his Claude chat", () => {
  beforeAll(() => { vi.stubGlobal("window", globalThis); });
  afterAll(() => { vi.unstubAllGlobals(); });
  it("opens Claude only after the copy is done", async () => {
    const order: string[] = [];
    const went = await carry(async () => { await Promise.resolve(); order.push("copied"); }, () => { order.push("opened"); });
    expect(went).toBe(true);
    expect(order).toEqual(["copied", "opened"]);
  });
  it("stays put when the phone says no, or never answers", async () => {
    let opened = 0;
    const open = () => { opened++; };
    expect(await carry(() => Promise.reject(new Error("no")), open)).toBe(false);
    expect(await carry(() => new Promise(() => { /* never */ }), open, 10)).toBe(false);
    expect(opened).toBe(0);
  });
});

describe("snapshots", () => {
  it("never shows a key or a password", () => {
    const key = `gsk_${"a1B2".repeat(12)}`;
    expect(boxWords("password", "hunter2")).toMatch(/^•+$/);
    expect(boxWords("text", key)).toMatch(/^•+$/);
    expect(boxWords("text", "The Roadmap")).toBe("The Roadmap");
    expect(boxWords("password", "")).toBe("");
  });
  it("leaves out letters that would spoil the picture", () => {
    expect(plain("a\u0000b\u000bc\n✅")).toBe("abc\n✅");
  });
});
