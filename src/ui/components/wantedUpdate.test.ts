import { describe, expect, it } from "vitest";
import { linkTarget, roadmapVersion } from "../roadmapVersion";
import { versionState } from "../versionLine";
import { dueForWanted, parseEngine, QUIET_MS, RETRY_MS } from "../wantedUpdate";

describe("updates by themselves", () => {
  it("reads the version Claude has ready", () => {
    expect(parseEngine("# APPLY LIST\n\nEngine: 0.1.55\n\nWords")).toBe("0.1.55");
    expect(parseEngine("Engine: soon")).toBe("");
    expect(parseEngine("")).toBe("");
  });

  it("only goes for a newer one, with quiet hands and nothing open", () => {
    const good = { wanted: "0.1.56", current: "0.1.55", now: RETRY_MS, lastTry: 0, lastTouch: RETRY_MS - QUIET_MS, visible: true, busy: false };
    expect(dueForWanted(good)).toBe(true);
    for (const bad of [{ wanted: "0.1.55" }, { wanted: "" }, { wanted: "0.1.9" }, { lastTry: 1 }, { lastTouch: RETRY_MS }, { visible: false }, { busy: true }]) {
      expect(dueForWanted({ ...good, ...bad })).toBe(false);
    }
  });

  it("finds the Roadmap's version", () => {
    expect(roadmapVersion("# THE ROADMAP - VERSION 11.1 - DECEMBER 29, 2026\n\nVERSION 9")).toBe("11.1");
    expect(roadmapVersion("# Roadmap\n\nVERSION 9")).toBe("");
    expect(linkTarget("[[Claude/For Darren/The Roadmap|THE ROADMAP]]")).toBe("Claude/For Darren/The Roadmap");
  });

  it("says up to date or needs an update", () => {
    expect(versionState("0.1.90", "0.1.90")).toEqual({ good: true, words: "☐ Up to date" });
    expect(versionState("0.1.90", "0.1.90", true)).toEqual({ good: true, words: "✅ Up to date" });
    expect(versionState("0.1.89", "0.1.90", true).good).toBe(false);
    expect(versionState("0.1.89", "0.1.90")).toEqual({ good: false, words: "NEEDS UPDATE to 0.1.90" });
    expect(versionState("0.1.91", "0.1.90").good).toBe(true);
    expect(versionState("0.1.90", "").good).toBe(true);
  });
});
