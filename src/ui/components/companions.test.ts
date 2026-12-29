import { describe, expect, it, vi } from "vitest";
import { answered, askDoor, askInOrder, costsNothing, DOORS, explain, keyInBox, keyProblem, readAnswer, savedWords, type Reply } from "src/core/companions";

const lines = [{ role: "user" as const, content: "Hello" }];
const say = (content: unknown): Reply => ({ status: 200, text: JSON.stringify({ choices: [{ message: { content } }] }) });
const fail = (status: number): Reply => ({ status, text: "{}" });
const [groq, openRouter, muse] = DOORS;

describe("companion AIs", () => {
  it("never lists a model that costs money", () => {
    for (const door of DOORS) for (const model of door.models) expect(costsNothing(door, model)).toBe(true);
    expect(costsNothing(muse, "meta/muse-spark-open")).toBe(false);
  });

  it("refuses a paid model even if one gets added by mistake", async () => {
    const post = vi.fn();
    const result = await askDoor({ ...muse, models: ["meta/muse-spark-open"] }, "k", lines, post);
    expect(answered(result)).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it("asks nobody when there's no key", async () => {
    const post = vi.fn();
    expect(await askDoor(groq, "  ", lines, post)).toEqual({ door: "Groq", why: "there's no key for it yet" });
    expect(post).not.toHaveBeenCalled();
  });

  it("moves to the next model when one is used up, and stops at a bad key", async () => {
    const busy = vi.fn().mockResolvedValueOnce(fail(429)).mockResolvedValueOnce(say("Ready."));
    expect(await askDoor(groq, "k", lines, busy)).toEqual({ door: "Groq", model: groq.models[1], text: "Ready." });
    const bad = vi.fn().mockResolvedValue(fail(401));
    expect(await askDoor(openRouter, "k", lines, bad)).toEqual({ door: "OpenRouter", why: explain(401) });
    expect(bad).toHaveBeenCalledTimes(1);
  });

  it("goes to the next door with the same lines, and says who missed", async () => {
    const sent: string[] = [];
    const post = (url: string, _headers: Record<string, string>, body: string) => {
      sent.push(JSON.stringify((JSON.parse(body) as { messages: unknown }).messages));
      return Promise.resolve(url.includes("groq") ? fail(503) : say("Let's go."));
    };
    const { answer, misses } = await askInOrder(DOORS, () => "k", lines, post);
    expect(answer?.door).toBe("OpenRouter");
    expect(misses).toEqual([{ door: "Groq", why: explain(503) }]);
    expect(new Set(sent).size).toBe(1);
  });

  it("stays calm with no signal, and never repeats the key", async () => {
    const post = () => Promise.reject(new Error("failed with Bearer secret-key"));
    const { answer, misses } = await askInOrder(DOORS, () => "secret-key", lines, post);
    expect(answer).toBeUndefined();
    expect(misses).toHaveLength(DOORS.length);
    expect(JSON.stringify(misses)).not.toContain("secret-key");
  });

  it("reads only the spoken words", () => {
    expect(readAnswer(say("<think>hmm</think> Hello there. ").text)).toBe("Hello there.");
    expect(readAnswer(say("<think>never finished").text)).toBe("");
    for (const odd of ["not json", "null", "{}", say(null).text, JSON.stringify({ choices: [] })]) expect(readAnswer(odd)).toBe("");
  });

  it("catches a key in the wrong box or cut short", () => {
    const good = `gsk_${"a".repeat(40)}`;
    expect(keyProblem(` ${good} `, "gsk_")).toBeUndefined();
    expect(keyProblem("", "gsk_")).toBeUndefined();
    expect(keyProblem(good, "sk-or-")).toContain("sk-or-");
    expect(keyProblem("gsk_abc", "gsk_")).toContain("missing");
  });

  it("shows only the end of a key, and says when it's the same one", () => {
    const old = `gsk_${"a".repeat(40)}WXYZ`;
    const fresh = `gsk_${"b".repeat(40)}1234`;
    expect(keyInBox("")).toContain("Empty");
    expect(keyInBox(old)).toContain("WXYZ");
    expect(keyInBox(old)).not.toContain("aaaaa");
    expect(savedWords("Groq", old, ` ${old} `)).toContain("same");
    expect(savedWords("Groq", old, fresh)).toContain("old one is gone");
    expect(savedWords("Groq", "", fresh)).toBe("Groq key saved");
  });

  it("tells a bad key from being turned away", () => {
    expect(explain(401)).not.toBe(explain(403));
  });
});
