export type Mark = "done" | "now" | "next";
export interface Today { day: string; items: { name: string; mark: Mark }[] }

/** Today's list from Claude's note: "Today: Tuesday, Dec 29" and then a line for each thing, such as "- done: The table". */
export function readToday(note: string): Today {
  const [, day, lines] = /^Today:[ \t]*(\S.*)\n((?:- (?:done|now|next):.*(?:\n|$))*)/m.exec(note.replace(/\r\n/g, "\n")) ?? [];
  if (!day) return { day: "", items: [] };
  const items = Array.from(lines.matchAll(/^- (done|now|next):[ \t]*(\S.*)$/gm), ([, mark, name]) => ({ name: name.trim(), mark: mark as Mark }));
  return { day: day.trim(), items };
}

export const MARKS: Record<Mark, string> = { done: "✅", now: "🔨", next: "☐" };
