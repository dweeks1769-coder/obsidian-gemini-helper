// RPG Engine: reads Gemini's words while her sound is still held, and catches ones that are not allowed.
// Genre-neutral: the words come from the caller, never from here. Times are seconds on the AudioContext clock.

import type { LiveCutKind } from "./live-cut";

/** After this many slips in a row the app stops asking her to redo it and leaves it to the player. */
export const MAX_STRIKES = 3;
/** A harmless word to test with, until a game supplies its own list. */
export const DEFAULT_STOP_WORDS = "banana";

export interface LiveSlip {
  word: string;
  sentence: string;
  strike: number;
  /** Seconds left before that part of her voice would have played. Zero or less means some was already heard. */
  spare: number;
  /** When the sentence with the word in it is due to play, estimated from the sound around it. */
  sentenceAt: number;
  /** No earlier sentence came before it in this reply. */
  opensReply: boolean;
  /** How the stop sounded. Filled in once her sound has been cut. */
  cut?: LiveCutKind;
  /** "redo": she was told to say it again. "stopped": out of strikes, the player decides. */
  outcome: "redo" | "stopped";
}

/** Commas or new lines separate words; a phrase may contain spaces. */
export function parseStopWords(value: string): string[] {
  const words = value.split(/[,\n]/).map(word => normalize(word).trim().replace(/\s+/g, " ")).filter(Boolean);
  return [...new Set(words)].slice(0, 200);
}

function normalize(text: string) { return text.replace(/[\u2018\u2019]/g, "'").toLowerCase(); }

function pattern(word: string) {
  const body = word.split(/[\s-]+/).filter(Boolean).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s-]+");
  // No lookbehind: older iPhones cannot run it. Simple plurals and possessives count as the same word.
  return new RegExp(`(^|[^\\p{L}\\p{N}])(${body}(?:'?s|es)?)(?![\\p{L}\\p{N}])`, "u");
}

export class LiveWordCheck {
  private readonly rules: { word: string; pattern: RegExp }[];
  private text = "";
  private chunks: { from: number; soundAt: number }[] = [];
  private strikes = 0;

  constructor(words: readonly string[] = []) { this.rules = words.map(word => ({ word, pattern: pattern(word) })); }

  get enabled() { return this.rules.length > 0; }

  /** Adds her next words. `soundAt` is when the sound that came with them is due to play. */
  add(value: string, soundAt: number, now: number): LiveSlip | null {
    if (!this.enabled || !value) return null;
    this.chunks.push({ from: this.text.length, soundAt });
    this.text += value;
    return this.check(now, false);
  }

  /** No more words are coming, so a word at the very end is complete. A clean reply clears the strikes. */
  end(now: number): LiveSlip | null {
    if (!this.text) return null;
    const slip = this.check(now, true);
    if (!slip) { this.strikes = 0; this.reset(); }
    return slip;
  }

  /** The player spoke, or chose to try again: what she was saying no longer counts. */
  forgive() { this.strikes = 0; this.reset(); }

  private reset() { this.text = ""; this.chunks = []; }

  /** Assumes an even speaking rate inside one piece of text. */
  private timeOf(position: number) {
    let index = 0;
    while (index + 1 < this.chunks.length && this.chunks[index + 1].from <= position) index++;
    const chunk = this.chunks[index], next = this.chunks[index + 1];
    return next ? chunk.soundAt + (next.soundAt - chunk.soundAt) * (position - chunk.from) / (next.from - chunk.from) : chunk.soundAt;
  }

  private check(now: number, final: boolean): LiveSlip | null {
    const text = normalize(this.text);
    let found: { word: string; from: number; to: number } | null = null;
    for (const rule of this.rules) {
      const match = rule.pattern.exec(text);
      if (!match) continue;
      const from = match.index + match[1].length, to = from + match[2].length;
      // Words can arrive in pieces ("cap" + "tain"), so wait to see what follows one at the very end.
      if (!final && to === text.length) continue;
      if (!found || from < found.from) found = { word: rule.word, from, to };
    }
    if (!found) return null;
    const { word, from, to } = found;
    let soundAt = this.chunks[0].soundAt;
    for (const chunk of this.chunks) if (chunk.from <= from) soundAt = chunk.soundAt;
    const before = this.text.slice(0, from), after = this.text.slice(to);
    const start = Math.max(...[".", "!", "?", "\n"].map(mark => before.lastIndexOf(mark))) + 1;
    const stop = after.search(/[.!?\n]/);
    const sentence = this.text.slice(start, stop < 0 ? undefined : to + stop + 1).trim();
    const first = start + this.text.slice(start).search(/\S/), opensReply = !this.text.slice(0, start).trim();
    const sentenceAt = opensReply ? this.chunks[0].soundAt : this.timeOf(first);
    this.strikes++;
    this.reset();
    return { word, sentence, strike: this.strikes, spare: soundAt - now, sentenceAt, opensReply, outcome: this.strikes < MAX_STRIKES ? "redo" : "stopped" };
  }
}

/** What she is told after a slip. She is asked not to mention it, so the story carries on. */
export function redoInstruction(slip: Pick<LiveSlip, "word" | "sentence">) {
  return `[Referee, not the player] Your voice was cut off at this sentence because it used "${slip.word}", which is not allowed here: "${slip.sentence}" `
    + "Say that sentence again without that word or another word for the same thing, then carry on from there. Do not mention the referee, the cut or the word.";
}

const CUT_NOTES: Record<LiveCutKind, string> = {
  unheard: " She had not started, so nothing was cut.",
  pause: " She stopped at a pause before that sentence.",
  restart: " She was already in that sentence, so you may hear it start twice.",
};

export function formatLiveSlip(slip: LiveSlip) {
  const time = `${Math.abs(slip.spare).toFixed(2)}s`;
  return `Slip ${slip.strike} of ${MAX_STRIKES}: "${slip.word}" ${slip.spare > 0 ? `CAUGHT ${time} before you'd hear it` : `LATE by ${time}, you may have heard it`}. `
    + (slip.outcome === "redo" ? "She was told to redo it." : "She is stopped. Tap Redo, or just talk.")
    + (slip.cut ? CUT_NOTES[slip.cut] : "");
}
