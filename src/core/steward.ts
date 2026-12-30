import type { Door, Line } from "./companions";

/**
 * The Steward, the second AI. Claude writes job slips in a note, she checks them, and her answers go in another note.
 * She only reads and answers. Nothing here can change or delete a note, a rule or the queue (Darren, Dec 30, 2026).
 * No Obsidian imports here, so every rule can be tested without a phone or a key.
 */
/** Who a slip is for. "steward" is the real order: Qwen, then the backup. */
export type Who = "steward" | "backup" | "nemotron";
export interface Slip { id: string; /** Notes to show her the way they are on the phone right now. */ reads: string[]; /** Only this one answers, to compare them. */ who: Who; body: string }

/** Groq's free plan takes about 8,000 tokens a minute, and her answer counts too. */
export const GAP_MS = 65_000;
/** The free plan has 100 a day. The rest are left for talking to her. */
export const MOST_A_DAY = 60;
export const MOST_TRIES = 3;
/** About 4,500 tokens for everything she's shown. */
export const LONGEST = 16_000;

const QWEN = "qwen/qwen3.8-27b", BACKUP = "openai/gpt-oss-120b", NEMOTRON = "nvidia/nemotron-3.5-super-vl:free";

/** Her doors, in order. Each model gets its own, since they take different settings. */
export function stewardDoors(groq: Door, openRouter: Door, who: Who): Door[] {
  const qwen: Door = { ...groq, name: "Qwen", models: [QWEN], extra: { reasoning_effort: "low", reasoning_format: "hidden", max_tokens: 3000 } };
  const gpt: Door = { ...groq, name: "GPT-OSS", models: [BACKUP], extra: { reasoning_effort: "medium", include_reasoning: false, max_tokens: 3000 } };
  const nemotron: Door = { ...openRouter, name: "Nemotron", models: [NEMOTRON], extra: { reasoning: { exclude: true }, max_tokens: 3000 } };
  if (who === "nemotron") return [nemotron];
  return who === "backup" ? [gpt] : [qwen, gpt];
}

const blocks = (note: string, kind: string) => Array.from(note.matchAll(new RegExp(`^\`\`\`\`${kind}[ \\t]*\\r?\\n([\\s\\S]*?)^\`\`\`\`[ \\t]*\\r?$`, "gm")), ([, inside]) => inside.replace(/\r/g, "").trim());

export const readRules = (note: string): string => blocks(note, "rules")[0] ?? "";

/** Only notes in Claude's folder. */
export const mayRead = (path: string): boolean => /^[^/\\:][^\\:]*\.md$/.test(path) && !path.split("/").some(part => part.startsWith("."));

export function readSlips(note: string): Slip[] {
  const slips: Slip[] = [];
  for (const block of blocks(note, "slip")) {
    const id = /^id:[ \t]*([a-z0-9-]+)[ \t]*$/m.exec(block)?.[1];
    if (!id || slips.some(slip => slip.id === id)) continue;
    const reads = (/^reads:[ \t]*(.+)$/m.exec(block)?.[1] ?? "").split(",").map(path => path.trim()).filter(mayRead);
    const body = block.replace(/^(?:id|reads|who):.*\n?/gm, "").trim();
    const who = (/^who:[ \t]*(backup|nemotron)[ \t]*$/m.exec(block)?.[1] ?? "steward") as Who;
    if (body) slips.push({ id, reads, who, body });
  }
  return slips;
}

export const answeredIds = (note: string): string[] => Array.from(note.matchAll(/^## ([a-z0-9-]+)[ \t]*\r?$/gm), ([, id]) => id);

export interface StewardMoment { now: number; lastAsk: number; today: number; visible: boolean; busy: boolean }
export const dueForSteward = ({ now, lastAsk, today, visible, busy }: StewardMoment): boolean =>
  visible && !busy && today < MOST_A_DAY && Math.abs(now - lastAsk) >= GAP_MS;

/** A key never leaves the phone, even if one got pasted in a note by mistake. */
export const hideKeys = (text: string): string => text.replace(/\b(?:gsk_|sk-|AIza|gh[a-z]_|github_pat_)[\w-]{16,}/g, "(a key, hidden)");

/** What she's sent: the rules, what's really on the phone, and the slip. When it's too long, the notes get cut and she's told. */
export function linesFor(rules: string, slip: Slip, phone: string, notes: { path: string; text: string }[]): Line[] {
  const ask = `ON THE PHONE RIGHT NOW: ${phone}\n\nTHE JOB SLIP\n${slip.body}`;
  const each = Math.max(0, Math.floor((LONGEST - rules.length - ask.length) / Math.max(notes.length, 1)) - 200);
  const shown = notes.map(({ path, text }) => `\n\nTHE NOTE "${path}", AS IT IS ON THE PHONE${text.length > each ? " (cut short, so don't guess at the rest)" : ""}\n${text.slice(0, each)}`);
  return [{ role: "system", content: hideKeys(rules) }, { role: "user", content: hideKeys(ask + shown.join("")).slice(0, LONGEST) }];
}

/** Her words are set off from the page, so nothing she writes can pass for another answer. */
export function writeAnswer(note: string, id: string, who: string, when: string, words: string): string {
  const start = note.trim() || "# STEWARD ANSWERS\n\nThe Steward's answers, written down by the engine. Claude reads this and never edits it.";
  return `${start}\n\n## ${id}\n${who}, ${when}\n\n${words.trim().split(/\r?\n/).map(line => `> ${line}`.trimEnd()).join("\n")}\n`;
}
