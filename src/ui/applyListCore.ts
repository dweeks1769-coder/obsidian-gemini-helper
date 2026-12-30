import { parseRequest, type Request } from "./engineSettingsCore";
import { parseMoves, type Move } from "./tidyFilesCore";

/** One thing Claude has ready, waiting for a yes. */
export interface Job { id: string; title: string; pros: string[]; cons: string[]; pick: string; request: Request; frontPage: string; moves: Move[]; /** What he said when he said yes, so it needs no tap (Darren, Dec 30, 2026). */ yes: string }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const strings = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** Reads the list out of Claude's note. One bad entry stops the whole list, so nothing half right ever runs. */
export function parseJobs(note: string): Job[] {
  const block = /```apply-list\s*\n([\s\S]*?)\n```/.exec(note)?.[1];
  if (!block) return [];
  let data: unknown;
  try {
    data = JSON.parse(block);
  } catch {
    throw new Error("Claude wrote the list wrong, so nothing can be applied.");
  }
  if (!Array.isArray(data)) throw new Error("Claude wrote the list wrong, so nothing can be applied.");
  const seen = new Set<string>();
  return data.map(item => {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.title !== "string" || !item.id || seen.has(item.id)) {
      throw new Error("Claude wrote the list wrong, so nothing can be applied.");
    }
    seen.add(item.id);
    const { settings = {}, commands = [], reasons = {} } = item;
    return {
      id: item.id, title: item.title, pros: strings(item.pros), cons: strings(item.cons), pick: typeof item.pick === "string" ? item.pick : "",
      request: parseRequest(JSON.stringify({ settings, commands, reasons })),
      // A new name for the front page. It only happens when the job also runs the command for it.
      frontPage: typeof item.frontPage === "string" ? item.frontPage : "",
      // Files to put in Archive or Junk.
      moves: parseMoves(item.moves),
      yes: typeof item.yes === "string" ? item.yes.trim() : "",
    };
  });
}

/** The words between the put away button and Undo. They come from the vault, so the engine stays neutral. */
export function parseBuffer(note: string): string {
  return /^Buffer:[ \t]*(\S.*)$/m.exec(note)?.[1].trim() ?? "";
}

export function waiting(jobs: Job[], done: unknown): Job[] {
  const finished = new Set(strings(done));
  return jobs.filter(({ id }) => !finished.has(id));
}

/** Keeps the finished list from growing forever: only the ones still in the note matter. */
export function markDone(done: unknown, id: string, jobs: Job[]): string[] {
  const current = new Set(jobs.map(job => job.id));
  return [...new Set([...strings(done), id])].filter(item => current.has(item));
}

/** A link to the Roadmap, whatever folder it's in. */
export const ROADMAP = /\[\[[^\]\n]*roadmap[^\]\n]*\]\]/i;

/** Whether the list goes with this part of the front page: the first one holding the Roadmap link, or the top without one. */
export function belongsHere(text: string, from: number, to: number): boolean {
  const lines = text.split("\n");
  const spot = ROADMAP.test(text) ? lines.findIndex(line => ROADMAP.test(line)) : lines.findIndex(line => line.trim());
  return spot >= from && spot <= to;
}
