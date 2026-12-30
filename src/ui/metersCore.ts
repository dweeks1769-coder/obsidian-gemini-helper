export interface Job { name: string; step: number; steps: number }

/** Every job going on, from lines such as "Now: 2 of 4, The progress bar" in Claude's note. The first three are on the bar, and the rest wait in the queue. */
export function readJobs(note: string): Job[] {
  return Array.from(note.matchAll(/^Now:[ \t]*(\d+) of (\d+),[ \t]*(\S.*)$/gm), ([, step, steps, name]) => ({ name: name.trim(), step: Math.min(Number(step), Number(steps)), steps: Number(steps) }))
    .filter(({ steps }) => steps > 0);
}

/** Three things at once is the limit he set, so the bar never has more sections than that (Darren, Dec 29, 2026). */
export const GOING = 3;
export const going = (jobs: Job[]): Job[] => jobs.slice(0, GOING);

export const filled = ({ step, steps }: Job): number => Math.round(step / steps * 100);

/** The words over the bar: the job's name when there's one, and a count when there are more. The percent goes at the end of the bar. */
export function summary(jobs: Job[]): { left: string; right: string } {
  if (!jobs.length) return { left: "", right: "" };
  const right = `${Math.round(jobs.reduce((sum, job) => sum + job.step / job.steps, 0) / jobs.length * 100)}%`;
  return { left: jobs.length === 1 ? jobs[0].name : `${jobs.length} jobs going`, right };
}

/** How far the whole project is, from the Roadmap's own line: "**BIG PICTURE: about 20%** (3 of the 13 main jobs)". */
export function projectPercent(note: string): string {
  const percent = /BIG PICTURE:[^\n%]*?(\d+)%/i.exec(note)?.[1];
  return percent ? `${percent}%` : "";
}
