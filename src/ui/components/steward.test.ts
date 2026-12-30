import { describe, expect, it } from "vitest";
import { costsNothing, DOORS } from "src/core/companions";
import { answeredIds, dueForSteward, GAP_MS, hideKeys, linesFor, LONGEST, mayRead, MOST_A_DAY, readRules, readSlips, stewardDoors, writeAnswer } from "src/core/steward";

const note = "# SLIPS\n\n````rules\nCheck Claude.\n````\n\n````slip\nid: one\nreads: Apply List.md, ../secret.md, .obsidian/x.md\nASKED: \"Fix it.\"\n````\n\n````slip\nid: two\nwho: backup\nSame job.\n````\n\n````slip\nid: one\nA copy.\n````\n";

describe("the Steward", () => {
  it("reads the rules and each slip once", () => {
    expect(readRules(note)).toBe("Check Claude.");
    expect(readSlips(note)).toEqual([
      { id: "one", reads: ["Apply List.md"], who: "steward", body: 'ASKED: "Fix it."' },
      { id: "two", reads: [], who: "backup", body: "Same job." },
    ]);
    expect(readSlips("")).toEqual([]);
  });

  it("only reads notes in Claude's folder", () => {
    expect(mayRead("Workspace/Table.md")).toBe(true);
    for (const bad of ["/etc/x.md", "../x.md", "a/../x.md", "data.json", ".github/ASKED FOR.md", ""]) expect(mayRead(bad)).toBe(false);
  });

  it("asks Qwen first, and the backup alone when Claude compares them", () => {
    const [groq, openRouter] = DOORS;
    expect(stewardDoors(groq, openRouter, "steward").map(door => door.name)).toEqual(["Qwen", "GPT-OSS"]);
    expect(stewardDoors(groq, openRouter, "backup").map(door => door.name)).toEqual(["GPT-OSS"]);
    expect(stewardDoors(groq, openRouter, "steward").every(door => door.secretId === groq.secretId)).toBe(true);
  });

  it("asks Nemotron alone, for free, with OpenRouter's own key", () => {
    const [groq, openRouter] = DOORS;
    const doors = stewardDoors(groq, openRouter, "nemotron");
    expect(doors.map(door => door.name)).toEqual(["Nemotron"]);
    expect(doors[0].secretId).toBe(openRouter.secretId);
    expect(doors[0].models.every(model => costsNothing(doors[0], model))).toBe(true);
    expect(readSlips("````slip\nid: n1\nwho: nemotron\nA job.\n````\n")[0].who).toBe("nemotron");
  });

  it("goes slow enough for the free plan", () => {
    const good = { now: GAP_MS, lastAsk: 0, today: 0, visible: true, busy: false };
    expect(dueForSteward(good)).toBe(true);
    for (const bad of [{ lastAsk: 1 }, { today: MOST_A_DAY }, { visible: false }, { busy: true }]) expect(dueForSteward({ ...good, ...bad })).toBe(false);
  });

  it("never sends a key, and never sends too much", () => {
    const fake = `gsk_${"a".repeat(40)}`;
    expect(hideKeys(`key ${fake} end`)).toBe("key (a key, hidden) end");
    const [rules, ask] = linesFor("Check.", readSlips(note)[0], "RPG Engine 0.1.162", [{ path: "A.md", text: `${fake} ${"x".repeat(50_000)}` }]);
    expect(rules.content).toBe("Check.");
    expect(ask.content.length).toBeLessThanOrEqual(LONGEST);
    expect(ask.content).toContain("cut short");
    expect(ask.content).not.toContain("gsk_");
  });

  it("keeps every answer, and nothing she writes passes for another one", () => {
    const first = writeAnswer("", "one", "Qwen", "now", "NOT DONE\n## two\nBecause.");
    const both = writeAnswer(first, "three", "GPT-OSS", "later", "DONE");
    expect(answeredIds(both)).toEqual(["one", "three"]);
    expect(both.startsWith(first.trim())).toBe(true);
  });
});
