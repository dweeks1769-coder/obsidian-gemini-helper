import { answered, askDoor, explain, type Answer, type Door, type Line, type Miss, type Post } from "./companions";
import { withName } from "./gemmaNames";
import { askEach, hideKeys, stewardDoors } from "./steward";

/**
 * Talking to the Steward out loud. He talks, Groq's Whisper writes it down, she answers, and the phone reads it to him.
 * She only listens and answers. Nothing here can change a note.
 * No Obsidian imports here, so every rule can be tested without a phone or a key.
 */
export const HEAR_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const HEAR_MODEL = "whisper-large-v3-turbo";
const RATE = 16_000;
/** The microphone shuts by itself after this long, so it's never left on. */
export const LONGEST_TALK_MS = 90_000;
/** He's waiting out loud, so the two extra tries for Gemma come sooner than they do for a job slip. */
export const TALK_WAITS = [1500, 4000];
/** How much of the talk she's reminded of each time. */
const REMEMBERED = 12;
const LONGEST_QUEUE = 6000;

/** Whisper makes words up when there's only silence, so a quiet recording is never sent. The recorder gives 16-bit sound. */
export function heardSomething(frames: ArrayBuffer[]): boolean {
  let loud = 0, count = 0;
  for (const frame of frames) for (const sample of new Int16Array(frame)) {
    count++;
    if (Math.abs(sample) > 500) loud++;
  }
  return count >= RATE / 4 && loud / count > 0.01;
}

/** The recording as a plain WAV file. */
export function wav(frames: ArrayBuffer[]): Uint8Array {
  const size = frames.reduce((sum, frame) => sum + frame.byteLength, 0);
  const bytes = new Uint8Array(44 + size), view = new DataView(bytes.buffer);
  const word = (at: number, text: string) => { for (let i = 0; i < text.length; i++) bytes[at + i] = text.charCodeAt(i); };
  word(0, "RIFF"); view.setUint32(4, 36 + size, true); word(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  word(36, "data"); view.setUint32(40, size, true);
  let at = 44;
  for (const frame of frames) { bytes.set(new Uint8Array(frame), at); at += frame.byteLength; }
  return bytes;
}

/** The form a sound file gets sent in. */
export function hearForm(sound: Uint8Array, boundary: string): Uint8Array {
  const field = (name: string, value: string) => `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`;
  const start = new TextEncoder().encode(`${field("model", HEAR_MODEL)}${field("language", "en")}${field("prompt", "Darren, Claude, the Steward, Gemma, Qwen, Obsidian, QE, Workshop, Tweaker, Governor.")}--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="talk.wav"\r\nContent-Type: audio/wav\r\n\r\n`);
  const end = new TextEncoder().encode(`\r\n--${boundary}--\r\n`);
  const form = new Uint8Array(start.length + sound.length + end.length);
  form.set(start); form.set(sound, start.length); form.set(end, start.length + sound.length);
  return form;
}

export type SendSound = (url: string, headers: Record<string, string>, body: ArrayBuffer) => Promise<{ status: number; text: string }>;

/** What he said, or why it couldn't be heard. */
export async function hear(frames: ArrayBuffer[], key: string, boundary: string, send: SendSound): Promise<{ said: string } | { why: string }> {
  if (!key.trim()) return { why: "There's no Groq key saved yet." };
  if (!heardSomething(frames)) return { why: "I didn't hear anything." };
  try {
    const { status, text } = await send(HEAR_URL, { "Authorization": `Bearer ${key.trim()}`, "Content-Type": `multipart/form-data; boundary=${boundary}` }, hearForm(wav(frames), boundary).buffer as ArrayBuffer);
    if (status !== 200) return { why: `Groq couldn't write that down: ${explain(status)}.` };
    const { text: said } = JSON.parse(text) as { text?: unknown };
    return typeof said === "string" && said.trim() ? { said: said.trim() } : { why: "I didn't hear anything." };
  } catch {
    return { why: "The phone couldn't reach Groq." };
  }
}

/** "and then I say I want to talk to Claude, and then the other one shuts off" (Darren, Dec 30, 2026). A question about Claude doesn't count. */
export const wantsClaude = (said: string): boolean => /\b(?:want to|wanna|let me|switch(?: me)?(?: back)? to|go back to)\s*(?:go back to |talk(?:ing)? (?:to|with) |speak (?:to|with) )?(?:claude|cloud)\b/i.test(said);

const RULES = `You are the Steward. You're talking out loud with Darren, on his iPhone. You check the work of Claude, another AI that builds his game engine. Darren decides everything.

How you talk: short and plain, one to three sentences, unless he asks for more. No lists, no symbols, no headings, because a voice reads your words to him. What he says is written down by a machine, so a word may be wrong. If it changes the meaning, ask him.

What's true about you: right now you can only listen and answer. You can't change, move or delete anything, you can't see his screen, and you can't pass a message to Claude yet. Never say you did something. If he wants something changed, say that Claude has to do it.

Never guess. You know what he tells you and what's in the queue below. If the answer isn't there, say you don't know.`;

/** The queue on his Dashboard, and nothing else in that note. */
export const queueFrom = (note: string): string => note.split(/\r?\n/).filter(line => /^(?:Engine|Now):/.test(line)).join("\n").slice(0, LONGEST_QUEUE);

export function linesForCall(queue: string, talk: Line[], phone: string): Line[] {
  const about = `${RULES}\n\nON THE PHONE RIGHT NOW: ${phone}\n\nTHE QUEUE, called the QE. "3 of 4 hold" means it's built and Darren still has to try it. "yes" means it waits for his yes. No word after the numbers means Claude is on it now:\n${queue || "It couldn't be read."}`;
  return [{ role: "system", content: hideKeys(about) }, ...talk.slice(-REMEMBERED).map(({ role, content }) => ({ role, content: hideKeys(content) }))];
}

/** Gemma with her long thinking off, so he isn't left waiting. Then Qwen. */
export function talkDoors(groq: Door, openRouter: Door): Door[] {
  return stewardDoors(groq, openRouter, "steward").map((door, place) => place === 0 ? { ...door, extra: { reasoning_effort: "minimal", max_tokens: 600 } } : door);
}

export const askSteward = (groq: Door, openRouter: Door, keyFor: (secretId: string) => string, lines: Line[], post: Post, wait: (ms: number) => Promise<void>): Promise<{ answer?: Answer; misses: Miss[] }> =>
  askEach(talkDoors(groq, openRouter).map(door => () => askDoor(door, keyFor(door.secretId), withName(lines, door.models[0]), post)), TALK_WAITS, wait);

/** Her words with nothing in them a voice would trip on, a sentence or two at a time. An iPhone can stop partway through a long piece. */
export function pieces(text: string): string[] {
  const plain = text.replace(/[*_#`>|~]+/g, " ").replace(/\s+/g, " ").trim(), out: string[] = [];
  for (const sentence of plain.match(/[^.!?]+(?:[.!?]+(?!\S)|[.!?]+(?=\S)|$)/g) ?? []) {
    const last = out[out.length - 1] as string | undefined;
    // A dot inside a number, such as 0.1.169, isn't the end of a sentence.
    if (last !== undefined && (!/[.!?]$/.test(last) || /[.!?]$/.test(last) && !sentence.startsWith(" ") || last.length + sentence.length < 160)) out[out.length - 1] = last + sentence;
    else out.push(sentence.trim());
  }
  return out;
}
