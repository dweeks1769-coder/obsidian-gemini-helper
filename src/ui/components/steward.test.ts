import { describe, expect, it } from "vitest";
import { answered, costsNothing, DOORS, readAnswer } from "src/core/companions";
import { answeredIds, askDecision, askFor, dueForSteward, GAP_MS, GEMMA_WAITS, gapAfter, hideKeys, linesFor, linesForTalk, LONGEST, mayRead, MOST_A_DAY, askLookup, pageFor, readDecision, readLookup, readPage, readRules, readSheet, readSearch, readSlips, stewardDoors, talks, writeAnswer } from "src/core/steward";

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

  it("asks Gemma first, then Qwen, and GPT-OSS alone when Claude compares them", () => {
    const [groq, openRouter] = DOORS;
    expect(stewardDoors(groq, openRouter, "steward").map(door => door.name)).toEqual(["Gemma", "Qwen"]);
    expect(stewardDoors(groq, openRouter, "backup").map(door => door.name)).toEqual(["GPT-OSS"]);
    expect(stewardDoors(groq, openRouter, "steward").map(door => door.models)).toEqual([["gemma-4-31b-it"], ["qwen/qwen3.8-27b"]]);
  });

  it("asks Nemotron alone, for free, with OpenRouter's own key", () => {
    const [groq, openRouter] = DOORS;
    const doors = stewardDoors(groq, openRouter, "nemotron");
    expect(doors.map(door => door.name)).toEqual(["Nemotron"]);
    expect(doors[0].secretId).toBe(openRouter.secretId);
    expect(doors[0].models.every(model => costsNothing(doors[0], model))).toBe(true);
    expect(readSlips("````slip\nid: n1\nwho: nemotron\nA job.\n````\n")[0].who).toBe("nemotron");
  });

  it("sends each tester to its own company, and only that one", async () => {
    const [groq, openRouter] = DOORS;
    const seen: string[] = [];
    const post = (url: string, _: Record<string, string>, body: string) => {
      seen.push(`${new URL(url).hostname} ${String((JSON.parse(body) as { model: string }).model)}`);
      return Promise.resolve({ status: 200, text: JSON.stringify({ choices: [{ message: { content: "VERDICT: GOOD" } }] }) });
    };
    for (const who of ["glm", "helium", "gemma"] as const) expect((await askFor(who, groq, openRouter, () => "key", [], post, () => Promise.resolve())).answer?.text).toBe("VERDICT: GOOD");
    expect(seen).toEqual(["openrouter.ai z-ai/glm-5.3:free", "generativelanguage.googleapis.com gemini-helium", "generativelanguage.googleapis.com gemma-4-31b-it"]);
    expect(gapAfter("helium")).toBeLessThan(gapAfter("backup"));
  });

  it("asks Gemma two more times when Google's busy, and only then Qwen", async () => {
    const [groq, openRouter] = DOORS;
    const run = async (who: "steward" | "gemma", statuses: number[]) => {
      const seen: string[] = [], waited: number[] = [];
      const post = (_: string, __: Record<string, string>, body: string) => {
        seen.push((JSON.parse(body) as { model: string }).model.split("-")[0]);
        return Promise.resolve({ status: statuses.shift() ?? 200, text: JSON.stringify({ choices: [{ message: { content: "VERDICT: GOOD" } }] }) });
      };
      const { answer, misses } = await askFor(who, groq, openRouter, () => "key", [], post, ms => { waited.push(ms); return Promise.resolve(); });
      return { seen, waited, door: answer?.door, misses: misses.length };
    };
    expect(await run("steward", [])).toEqual({ seen: ["gemma"], waited: [], door: "Gemma", misses: 0 });
    expect(await run("steward", [503, 429])).toEqual({ seen: ["gemma", "gemma", "gemma"], waited: GEMMA_WAITS, door: "Gemma", misses: 2 });
    expect(await run("steward", [503, 503, 503])).toEqual({ seen: ["gemma", "gemma", "gemma", "qwen/qwen3.8"], waited: GEMMA_WAITS, door: "Qwen", misses: 3 });
    expect(await run("steward", [401])).toEqual({ seen: ["gemma", "qwen/qwen3.8"], waited: [], door: "Qwen", misses: 1 });
    expect((await run("gemma", [503])).seen).toEqual(["gemma"]);
  });

  it("leaves Gemma's thinking out of her answer", () => {
    const reply = (content: string) => JSON.stringify({ choices: [{ message: { content } }] });
    expect(readAnswer(reply("<thought>VERDICT: GOOD?\nNo.</thought>VERDICT: WRONG"))).toBe("VERDICT: WRONG");
    expect(readAnswer(reply("<thought>cut off"))).toBe("");
    expect(readAnswer(reply("<think>a</think>VERDICT: GOOD"))).toBe("VERDICT: GOOD");
    expect(readSlips("````slip\nid: m1\nwho: gemma\nA job.\n````\n")[0].who).toBe("gemma");
  });

  it("lets each Gemma play a character, with the sheet and never the checking rules", () => {
    const [groq, openRouter] = DOORS;
    const play = note + "\n````sheet\nYou are June.\n````\n\n````slip\nid: j1\nwho: talk26\nPLAYER: Hi.\n````\n";
    const slip = readSlips(play).find(({ id }) => id === "j1")!;
    expect(slip.who).toBe("talk26");
    expect(readSheet(note)).toBe("");
    expect(linesForTalk(readSheet(play), slip)).toEqual([{ role: "system", content: "You are June." }, { role: "user", content: "PLAYER: Hi." }]);
    expect(stewardDoors(groq, openRouter, "talk26")[0].models).toEqual(["gemma-4-26b-a4b-it"]);
    expect(stewardDoors(groq, openRouter, "talk31")[0].models).toEqual(["gemma-4-31b-it"]);
    expect([talks("talk26"), talks("talk31"), talks("gemma"), talks("steward")]).toEqual([true, true, false, false]);
  });

  it("reads the judging model's picks, and never makes one up", async () => {
    const picks = JSON.stringify({ answers: { verdict: { type: "choice", choice: "UNPROVEN", confidence: 0.81 }, rule: { type: "choice", choice: "other", confidence: 0.6 } } });
    expect(readDecision(picks)).toContain("VERDICT: NOT PROVEN (81% sure)\nRULE: none (60% sure)");
    for (const bad of ["", "{}", JSON.stringify({ answers: { verdict: { choice: "GOOD", confidence: 1 } } })]) expect(readDecision(bad)).toBe("");
    expect(answered(await askDecision("key", [], () => Promise.resolve({ status: 429, text: "" })))).toBe(false);
    expect(answered(await askDecision("", [], () => Promise.resolve({ status: 200, text: picks })))).toBe(false);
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

  it("sends the co-pilot's slips only to B-Gemma, by name, with her own page", async () => {
    const [groq, openRouter] = DOORS;
    const sent: string[] = [];
    const post = (_: string, __: Record<string, string>, body: string) => { sent.push(body); return Promise.resolve({ status: 503, text: "" }); };
    const { answer, misses } = await askFor("copilot", groq, openRouter, () => "key", [{ role: "system", content: "You ride along." }], post, () => Promise.resolve());
    expect([answer, misses.length, sent.length]).toEqual([undefined, 3, 3]);
    expect(sent.every(body => body.includes("gemma-4-31b-it") && body.includes("Your name is B-Gemma"))).toBe(true);
    const page = "````rules\nR\n````\n\n````copilot\nC\n````\n\n````librarian\nL\n````\n\n````sheet\nS\n````\n";
    expect((["steward", "copilot", "flashlite", "intellect", "talk26"] as const).map(who => readPage(page, pageFor(who)))).toEqual(["R", "C", "L", "L", "S"]);
    expect(readSlips("````slip\nid: x\nwho: copilot\nA job.\n````\n")[0].who).toBe("copilot");
  });

  it("lets Flash-Lite search, and writes down the pages it used", async () => {
    let sent = "";
    const text = JSON.stringify({ candidates: [{ content: { parts: [{ text: "thinking", thought: true }, { text: "It is 5." }] }, groundingMetadata: { webSearchQueries: ["a"], groundingChunks: [{ web: { uri: "https://x.test", title: "X" } }] } }] });
    const post = (url: string, _: Record<string, string>, body: string) => { sent = url + body; return Promise.resolve({ status: 200, text }); };
    const got = await askLookup("key", [{ role: "system", content: "Look it up." }, { role: "user", content: "What is it?" }], post);
    expect(answered(got) && got.text).toBe("It is 5.\n\nSEARCHES: 1\nPAGES: \n- X: https://x.test");
    expect(sent).toContain("gemini-2.5-flash-lite:generateContent");
    expect(sent).toContain('"google_search":{}');
    expect(["", "nope", "null", "{}", '{"candidates":[]}'].map(readLookup)).toEqual(["", "", "", "", ""]);
  });

  it("has the librarian search first, then read, with Intellect-4 behind her", async () => {
    const [groq, openRouter] = DOORS;
    const page = JSON.stringify({ query: "q", mode: "pro", results: [{ title: "T", url: "https://x.test", snippet: "It is 5.", published_at: "2026-12-01" }, { title: "no address" }] });
    const words = JSON.stringify({ choices: [{ message: { content: "ANSWER: 5" } }] });
    const run = async (search: number, kilo: number) => {
      const sent: { url: string; headers: Record<string, string>; body: string }[] = [];
      const post = (url: string, headers: Record<string, string>, body: string) => {
        sent.push({ url, headers, body });
        return Promise.resolve(url.includes("keenable") ? { status: search, text: page } : { status: url.includes("kilo") ? kilo : 200, text: words });
      };
      return { sent, ...await askFor("librarian", groq, openRouter, id => id ? "secret" : "", [{ role: "system", content: "Look it up." }, { role: "user", content: "THE QUESTION: What is it?" }], post, () => Promise.resolve()) };
    };
    const good = await run(200, 200);
    expect(good.sent.map(one => new URL(one.url).hostname)).toEqual(["api.keenable.ai", "ai-gateway.kilo.ai"]);
    expect(good.sent[0].body).toContain('"query":"What is it?"');
    expect(good.sent.every(one => !("Authorization" in one.headers))).toBe(true);
    expect(good.sent[1].body).toContain("PAGE https://x.test (2026-12-01): T. It is 5.");
    expect(good.answer?.text).toBe("ANSWER: 5\n\nREAD BY: nvidia/nemotron-3.5-super-vl:free\nPAGES: \n- https://x.test");
    const backup = await run(200, 503);
    expect([backup.answer?.door, backup.misses.map(miss => miss.door)]).toEqual(["Intellect-4", ["Nemotron on Kilo"]]);
    const noSearch = await run(500, 200);
    expect([noSearch.answer, noSearch.sent.length, noSearch.misses[0].door]).toEqual([undefined, 1, "Keenable"]);
    expect(["", "nope", "null", "{}"].map(readSearch)).toEqual([undefined, undefined, undefined, undefined]);
    expect(stewardDoors(groq, openRouter, "librarian").every(door => door.models.every(model => costsNothing(door, model)))).toBe(true);
    expect(costsNothing({ url: "https://ai-gateway.kilo.ai/api/v1/chat/completions" }, "nvidia/nemotron")).toBe(false);
    expect(readSlips("````slip\nid: x\nwho: librarian\nTHE QUESTION: Hm?\n````\n")[0].who).toBe("librarian");
    expect(pageFor("librarian")).toBe("librarian");
  });

  it("only uses the free Intellect-4", () => {
    const [groq, openRouter] = DOORS;
    const [door] = stewardDoors(groq, openRouter, "intellect");
    expect(door.models.every(model => costsNothing(door, model) && model.endsWith(":free"))).toBe(true);
  });
});
