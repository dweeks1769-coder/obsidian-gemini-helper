export interface Job { name: string; step: number; steps: number }

/** Every job going on, from lines such as "Now: 2 of 4, The progress bar" in Claude's note. One line is one piece of the bar. */
export function readJobs(note: string): Job[] {
  return Array.from(note.matchAll(/^Now:[ \t]*(\d+) of (\d+),[ \t]*(\S.*)$/gm), ([, step, steps, name]) => ({ name: name.trim(), step: Math.min(Number(step), Number(steps)), steps: Number(steps) }))
    .filter(({ steps }) => steps > 0);
}

export const filled = ({ step, steps }: Job): number => Math.round(step / steps * 100);

/** The words over the bar: the job's name when there's one, and a count when there are more. */
export function summary(jobs: Job[]): { left: string; right: string } {
  if (!jobs.length) return { left: "", right: "" };
  const done = jobs.filter(job => job.step === job.steps).length;
  const right = `${Math.round(jobs.reduce((sum, job) => sum + job.step / job.steps, 0) / jobs.length * 100)}%`;
  return { left: jobs.length === 1 ? jobs[0].name : `${jobs.length} jobs, ${done} done`, right };
}

/** How far the whole project is, from the Roadmap's own line: "**BIG PICTURE: about 20%** (3 of the 13 main jobs)". */
export function projectPercent(note: string): string {
  const percent = /BIG PICTURE:[^\n%]*?(\d+)%/i.exec(note)?.[1];
  return percent ? `${percent}%` : "";
}
