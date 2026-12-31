/** Why a job isn't moving: "yes" waits for Darren's yes, "hold" waits its turn or for a test, and "needs attention" is stopped, because something broke, got missed, has to be talked over or has to go first. */
export type Wait = "yes" | "hold" | "needs attention";
export interface Job { name: string; step: number; steps: number; wait?: Wait; /** It touches the same files as another job, so it takes turns. */ single?: boolean }

/** The words over each section (Darren, Dec 30, 2026), so a look tells what's moving and what's waiting. */
export function status({ step, steps, wait }: Job): string {
  if (step === steps) return "✅ Completed";
  if (wait === "yes") return "? Needs your yes";
  if (wait === "needs attention") return "🛑 Needs attention";
  // Built, and Darren still has to try it: the wrench. Claude's own to build, no Darren needed: the hammer and wrench (Darren, Dec 30, 2026).
  if (wait === "hold") return `${step === steps - 1 ? "🔧" : "🛠️"} On hold`;
  return "🛠️ In progress";
}

/** The one being worked on right now is the first that isn't waiting or done. It gets the screwdriver, and the others going keep the hammer and wrench (Darren, Dec 30, 2026). */
export const working = (jobs: Job[]): Job | undefined => jobs.find(({ step, steps, wait }) => step < steps && !wait);
export const WORKING = "🪛";
/** Moving right now, so its screwdriver or hammer and wrench flashes (Darren, Dec 30, 2026). Waiting, stopped and done ones hold still. */
export const moving = ({ step, steps, wait }: Job): boolean => step < steps && !wait;

/** Every job going on, from lines such as "Now: 2 of 4, The progress bar" or "Now: 3 of 4 hold, The table" in Claude's note. The one moving is on the bar, and all of them are in the queue. */
export function readJobs(note: string): Job[] {
  const singles = Array.from(note.matchAll(/^Single:[ \t]*(\S.*)$/gm), ([, name]) => name.trim());
  return Array.from(note.matchAll(/^Now:[ \t]*(\d+) of (\d+)(?:[ \t]+(yes|hold|needs attention))?,[ \t]*(\S.*)$/gm), ([, step, steps, wait, name]) => ({ name: name.trim(), step: Math.min(Number(step), Number(steps)), steps: Number(steps), wait: wait as Wait | undefined, single: singles.includes(name.trim()) || undefined }))
    .filter(({ steps }) => steps > 0);
}

/** "I want number one is bundle and number two is single." (Darren, Dec 30, 2026). The bundle is every job that doesn't touch the others, going together. The single track is for the ones that do, taking turns. */
export interface Track { label: string; jobs: Job[] }
export const BUNDLE = "1 Bundle", SINGLE = "2 Single";
/** "I want to see two, three, or four tracks going at the same time" (Darren, Dec 30, 2026). */
export const MOST_TRACKS = 4;
/** What gets a bar: every job in the bundle has its own ("up to four at once, each with its own bar", yes from Darren, Dec 30, 2026), and the single track has one. One job alone is a single. With nothing moving, it's the first in the queue, so the queue stays in reach. */
export function going(jobs: Job[]): Track[] {
  const now = jobs.filter(moving);
  if (!now.length) return jobs.slice(0, 1).map(job => ({ label: "", jobs: [job] }));
  if (now.length === 1) return [{ label: SINGLE, jobs: now }];
  const single = now.filter(job => job.single).slice(0, 1), bundle = now.filter(job => !job.single).slice(0, MOST_TRACKS - single.length);
  return [...bundle.map(job => ({ label: BUNDLE, jobs: [job] })), ...single.map(job => ({ label: SINGLE, jobs: [job] }))];
}

/** What's under QUEUE: a list for the bundle, one for the single track, and Darren's own, with only what needs him: his yes, his try, or trouble (yes from Darren, Dec 30, 2026). */
export const HIS = "Your QE";
export function lists(jobs: Job[]): Track[] {
  const alone = going(jobs).filter(({ label }) => label === SINGLE).flatMap(track => track.jobs);
  const his = (job: Job) => job.step < job.steps && !!job.wait && (job.wait !== "hold" || job.step === job.steps - 1);
  const place = (job: Job) => his(job) ? HIS : job.single || alone.includes(job) ? SINGLE : BUNDLE;
  return [BUNDLE, SINGLE, HIS].map(label => ({ label, jobs: jobs.filter(job => place(job) === label) }));
}

export const filled = ({ step, steps }: Job): number => Math.round(step / steps * 100);

/** The words over the bar: the job's name when there's one, and a count when there are more. The whole bar's percent goes to the right of them. */
export function summary(jobs: Job[]): { left: string; right: string } {
  if (!jobs.length) return { left: "", right: "" };
  const right = `${Math.round(jobs.reduce((sum, job) => sum + job.step / job.steps, 0) / jobs.length * 100)}%`;
  const waiting = jobs.filter(({ step, steps, wait }) => wait && step < steps).length;
  return { left: jobs.length === 1 ? jobs[0].name : waiting ? `${jobs.length - waiting} going, ${waiting} waiting` : `${jobs.length} jobs going`, right };
}

/** How far the whole project is, from the Roadmap's own line: "**BIG PICTURE: about 20%** (3 of the 13 main jobs)". */
export function projectPercent(note: string): string {
  const percent = /BIG PICTURE:[^\n%]*?(\d+)%/i.exec(note)?.[1];
  return percent ? `${percent}%` : "";
}
