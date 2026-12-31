import { describe, expect, it } from "vitest";
import { DOORS } from "src/core/companions";
import { askSteward, hear, HEAR_URL, heardSomething, linesForCall, pieces, queueFrom, TALK_WAITS, wantsClaude, wav } from "src/core/stewardTalk";

const [groq, openRouter] = DOORS;
const sound = (level: number, samples = 16_000) => [new Int16Array(samples).fill(level).buffer];

describe("talking to the Steward", () => {
  it("makes a plain sound file", () => {
    const bytes = wav(sound(1000, 8)), view = new DataView(bytes.buffer);
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("RIFF");
    expect(new TextDecoder().decode(bytes.slice(8, 16))).toBe("WAVEfmt ");
    expect([bytes.length, view.getUint32(4, true), view.getUint32(24, true), view.getUint32(40, true), view.getInt16(44, true)]).toEqual([60, 52, 16_000, 16, 1000]);
  });

  it("never sends silence, and says why when it can't hear", async () => {
    let sent = 0;
    const send = (status: number, text: string) => () => { sent++; return Promise.resolve({ status, text }); };
    expect(heardSomething(sound(20))).toBe(false);
    expect(await hear(sound(20), "key", "b", send(200, "{}"))).toEqual({ why: "I didn't hear anything." });
    expect(await hear(sound(2000), "", "b", send(200, "{}"))).toEqual({ why: "There's no Groq key saved yet." });
    expect(sent).toBe(0);
    expect(await hear(sound(2000), "key", "b", send(200, JSON.stringify({ text: " Hi there. " })))).toEqual({ said: "Hi there." });
    expect("why" in await hear(sound(2000), "key", "b", send(429, ""))).toBe(true);
    expect("why" in await hear(sound(2000), "key", "b", () => Promise.reject(new Error("no signal")))).toBe(true);
  });

  it("sends the sound to Groq, whole", async () => {
    let form = "", where = "";
    await hear(sound(2000), "key", "edge", (url, _, body) => { where = url; form = new TextDecoder("latin1").decode(body); return Promise.resolve({ status: 200, text: "{}" }); });
    expect(where).toBe(HEAR_URL);
    expect(form.startsWith("--edge\r\n")).toBe(true);
    expect(form.endsWith("\r\n--edge--\r\n")).toBe(true);
    expect(form).toContain("whisper-large-v3-turbo");
    expect(form).toContain('filename="talk.wav"');
  });

  it("shuts off when he wants Claude, and not when he only asks about him", () => {
    for (const yes of ["I want to talk to Claude.", "Okay, let me talk to Claude", "Switch to Claude", "Switch me back to Claude", "I wanna speak with Claude", "I want to go back to Claude"]) expect(wantsClaude(yes)).toBe(true);
    for (const no of ["What is Claude doing?", "Did Claude finish it?", "I want to know what Claude did", ""]) expect(wantsClaude(no)).toBe(false);
  });

  it("asks Gemma three times, then Qwen", async () => {
    const run = async (statuses: number[]) => {
      const seen: string[] = [], waited: number[] = [];
      const post = (_: string, __: Record<string, string>, body: string) => {
        seen.push((JSON.parse(body) as { model: string }).model);
        return Promise.resolve({ status: statuses.shift() ?? 200, text: JSON.stringify({ choices: [{ message: { content: "Hello." } }] }) });
      };
      const { answer } = await askSteward(groq, openRouter, () => "key", [], post, ms => { waited.push(ms); return Promise.resolve(); });
      return { seen: seen.length, last: seen[seen.length - 1], door: answer?.door, waited };
    };
    expect(await run([])).toEqual({ seen: 1, last: "gemma-4-31b-it", door: "Gemma", waited: [] });
    expect(await run([503, 503, 503])).toEqual({ seen: 4, last: "qwen/qwen3.8-27b", door: "Qwen", waited: TALK_WAITS });
  });

  it("gives her the queue, the talk so far, and never a key", () => {
    const queue = queueFrom("# LIST\nEngine: 0.1.171\nCheat: x\nNow: 1 of 4, The door\n- remove: thing");
    expect(queue).toBe("Engine: 0.1.171\nNow: 1 of 4, The door");
    const talk = Array.from({ length: 30 }, (_, i) => ({ role: "user" as const, content: `${i} gsk_${"a".repeat(40)}` }));
    const lines = linesForCall(queue, talk, "RPG Engine 0.1.171");
    expect(lines).toHaveLength(13);
    expect(lines[0].content).toContain("The door");
    expect(lines[lines.length - 1].content).toBe("29 (a key, hidden)");
  });

  it("reads her words in pieces, with nothing lost", () => {
    expect(pieces("**Yes.** It's in 0.1.169 now.")).toEqual(["Yes. It's in 0.1.169 now."]);
    const long = Array.from({ length: 6 }, (_, i) => `Sentence number ${i} goes on for a good while so it adds up.`).join(" ");
    expect(pieces(long).length > 1).toBe(true);
    expect(pieces(long).join(" ")).toBe(long);
    expect(pieces("")).toEqual([]);
  });
});
