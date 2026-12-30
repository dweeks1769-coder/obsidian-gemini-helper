export type Mark = "done" | "now" | "next";
export interface Today { day: string; items: { name: string; mark: Mark }[] }
export type When = "Today" | "Tomorrow";

/** One day's list from Claude's note: "Today: Tuesday, Dec 29" and then a line for each thing, such as "- done: The table". Tomorrow's is the same, starting with "Tomorrow:". */
export function readToday(note: string, when: When = "Today"): Today {
  const [, day, lines] = new RegExp(`^${when}:[ \\t]*(\\S.*)\\n((?:- (?:done|now|next):.*(?:\\n|$))*)`, "m").exec(note.replace(/\r\n/g, "\n")) ?? [];
  if (!day) return { day: "", items: [] };
  const items = Array.from(lines.matchAll(/^- (done|now|next):[ \t]*(\S.*)$/gm), ([, mark, name]) => ({ name: name.trim(), mark: mark as Mark }));
  return { day: day.trim(), items };
}

/** Darren's own short how-to, a line for each step, such as "Cheat: To begin a conversation, say start here." in Claude's note. */
export const readCheats = (note: string): string[] => Array.from(note.matchAll(/^Cheat:[ \t]*(\S.*?)[ \t]*\r?$/gm), ([, line]) => line);

export const MARKS: Record<Mark, string> = { done: "✅", now: "🪛", next: "☐" };
