/** One question Claude put on the workbench. `pick` and `why` are Claude's own choice and the reason for it. */
export interface Question { id: string; ask: string; options: string[]; pick: string; why: string; typed: boolean }

/** One tap or one typed answer, as it stands in the answers file. */
export interface Answer { id: string; ask: string; words: string; typed: boolean; when: string }

export const MAX_TYPED = 300;
const MIN_OPTIONS = 2, MAX_OPTIONS = 5;

/**
 * Reads one question. Plain lines, so Claude can write it by hand:
 *   id: art-style
 *   ask: Which look do you like best?
 *   - Gritty
 *   - Comic book
 *   pick: Gritty
 *   why: It's closest to Fallout.
 *   typed: yes
 * Gives back undefined for anything unfinished, since a note can be half synced.
 */
export function parseQuestion(source: string): Question | undefined {
  const fields = new Map<string, string>();
  const options: string[] = [];
  for (const line of source.split("\n").map(text => text.trim())) {
    const option = /^[-*][ \t]+(.+)$/.exec(line)?.[1].trim();
    if (option) { options.push(option); continue; }
    const field = /^(id|ask|pick|why|typed):[ \t]*(.*)$/i.exec(line);
    if (field) fields.set(field[1].toLowerCase(), field[2].trim());
  }
  const id = fields.get("id") ?? "", ask = fields.get("ask") ?? "";
  const typed = /^yes$/i.test(fields.get("typed") ?? "");
  if (!/^[\w-]+$/.test(id) || !ask || new Set(options).size !== options.length) return undefined;
  if (options.length > MAX_OPTIONS || (options.length < MIN_OPTIONS && !(typed && !options.length))) return undefined;
  const pick = options.find(option => option.toLowerCase() === (fields.get("pick") ?? "").toLowerCase()) ?? "";
  return { id, ask, options, pick, why: fields.get("why") ?? "", typed };
}

/** Keeps an answer on one line, with nothing in it that could be taken for the end of the answer. */
export const tidy = (words: string) => words.replace(/\*/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_TYPED).trim();

const HEAD = "# WORKBENCH ANSWERS\n\nYour answers, written down by the engine. The last line for a question is the one that counts. Claude reads this and never edits it.\n";

/** Adds one answer at the end. Older ones stay, so a changed mind can be seen. */
export function addAnswer(file: string, { id, ask, words, typed, when }: Answer): string {
  const before = file.trim() ? file.trimEnd() : HEAD.trimEnd();
  const gap = /\n- \[[\w-]+\][^\n]*$/.test(before) ? "\n" : "\n\n";
  return `${before}${gap}- [${id}] ${tidy(ask)} **${tidy(words)}** (${typed ? "typed, " : ""}${when})\n`;
}

/** The answer that counts for each question. Lines that don't look right are skipped. */
export function readAnswers(file: string): Map<string, Answer> {
  const answers = new Map<string, Answer>();
  for (const line of file.split("\n")) {
    const found = /^- \[([\w-]+)\] (.*?) ?\*\*([^*]+)\*\* \((typed, )?([^()]+)\)\s*$/.exec(line);
    if (found) answers.set(found[1], { id: found[1], ask: found[2], words: found[3], typed: !!found[4], when: found[5] });
  }
  return answers;
}
