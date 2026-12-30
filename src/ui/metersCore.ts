export interface Job { name: string; step: number; steps: number }

/** Every job going on, from lines such as "Now: 2 of 4, The progress bar" in Claude's note. The first one is the job on the bar, and the rest are the queue. */
export function readJobs(note: string): Job[] {
  return Array.from(note.matchAll(/^Now:[ \t]*(\d+) of (\d+),[ \t]*(\S.*)$/gm), ([, step, steps, name]) => ({ name: name.trim(), step: Math.min(Number(step), Number(steps)), steps: Number(steps) }))
    .filter(({ steps }) => steps > 0);
}

export const filled = ({ step, steps }: Job): number => Math.round(step / steps * 100);

/** What the bar says: the job at the top of the list, and which step it's on. */
export function summary([first]: Job[]): { left: string; right: string } {
  if (!first) return { left: "", right: "" };
  return { left: first.name, right: first.step === first.steps ? "done" : `${first.step} of ${first.steps}` };
}

/** How far the whole project is, from the Roadmap's own line: "**BIG PICTURE: about 20%** (3 of the 13 main jobs)". */
export function projectPercent(note: string): string {
  const percent = /BIG PICTURE:[^\n%]*?(\d+)%/i.exec(note)?.[1];
  return percent ? `${percent}%` : "";
}
