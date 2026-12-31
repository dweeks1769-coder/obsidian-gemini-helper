/** Why a job isn't moving: "yes" waits for Darren's yes, "hold" waits its turn or for a test, and "needs attention" is stopped, because something broke, got missed, has to be talked over or has to go first. */
export type Wait = "yes" | "hold" | "needs attention";
export interface Job { name: string; step: number; steps: number; wait?: Wait; /** It touches the same files as another job, so it takes turns. */ single?: boolean; /** When it last took a step, from Claude's "Moved:" line. */ moved?: number }

/** The words over each section (Darren, Dec 30, 2026), so a look tells what's moving and what's waiting. */
export function status(job: Job): string {
  const { step, steps, wait } = job;
  if (step === steps) return "✅ Completed";
  if (wait === "yes") return "? Needs your yes";
  if (stopped(job)) return "🛑 Needs attention";
  // Built, and Darren still has to try it: the wrench. Claude's own to build, no Darren needed: the hammer and wrench (Darren, Dec 30, 2026).
  if (wait === "hold") return `${step === steps - 1 ? "🔧" : "🛠️"} On hold`;
  return "🛠️ In progress";
}

/** The one being worked on right now is the first that isn't waiting or done. It gets the screwdriver, and the others going keep the hammer and wrench (Darren, Dec 30, 2026). */
export const working = (jobs: Job[]): Job | undefined => jobs.find(({ step, steps, wait }) => step < steps && !wait);
export const WORKING = "🪛";
/** Moving right now, so its screwdriver or hammer and wrench flashes (Darren, Dec 30, 2026). Waiting, stopped and done ones hold still. */
export const moving = ({ step, steps, wait }: Job): boolean => step < steps && !wait;

/** "Any bar that sits seven minutes with no movement turns red" (yes from Darren, Dec 31, 2026). Claude's "Moved:" lines say when each one last took a step, so the phone works it out by itself, with no save. */
export const STALLED_MS = 7 * 60_000;
/** Red: it was going, and it stopped. */
export const stopped = ({ step, steps, wait }: Job): boolean => step < steps && wait === "needs attention";

/** Every job going on, from lines such as "Now: 2 of 4, The progress bar" or "Now: 3 of 4 hold, The table" in Claude's note. The one moving is on the bar, and all of them are in the queue. */
export function readJobs(note: string, now = Date.now()): Job[] {
  const moved = new Map(Array.from(note.matchAll(/^Moved:[ \t]*(\S+), (\S.*)$/gm), ([, at, name]) => [name.trim(), Date.parse(at)] as const));
  const singles = Array.from(note.matchAll(/^Single:[ \t]*(\S.*)$/gm), ([, name]) => name.trim());
  return Array.from(note.matchAll(/^Now:[ \t]*(\d+) of (\d+)(?:[ \t]+(yes|hold|needs attention))?,[ \t]*(\S.*)$/gm), ([, step, steps, wait, name]) => ({ name: name.trim(), step: Math.min(Number(step), Number(steps)), steps: Number(steps), wait: wait as Wait | undefined, single: singles.includes(name.trim()) || undefined, ...(moved.has(name.trim()) && { moved: moved.get(name.trim()) }) }))
    .filter(({ steps }) => steps > 0)
    .map(job => moving(job) && now - (moved.get(job.name) ?? now) > STALLED_MS ? { ...job, wait: "needs attention" as const } : job);
}

/** "I want number one is bundle and number two is single." (Darren, Dec 30, 2026). The bundle is every job that doesn't touch the others, going together. The single track is for the ones that do, taking turns. */
export interface Track { label: string; jobs: Job[] }
/** The bundle is called Lanes on his screen ("It should be lane one ... lane two, lane three.", Darren, Dec 31, 2026). Single stays Single. */
export const BUNDLE = "Lanes", SINGLE = "Single";
/** "Lane 1", "Lane 2", "Single 1". */
export const place = (label: string, index: number): string => `${label === BUNDLE ? "Lane" : label} ${index + 1}`;
/** "I want to see two, three, or four tracks going at the same time" (Darren, Dec 30, 2026). */
export const MOST_TRACKS = 4;
/** What gets a bar: every job in the bundle has its own ("up to four at once, each with its own bar", yes from Darren, Dec 30, 2026), and the single track has one. One job alone is a single. With nothing moving, it's the first in the queue, so the queue stays in reach. */
export function going(jobs: Job[]): Track[] {
  // A red one keeps its bar. Without this it dropped off the bars the moment it stalled.
  const now = jobs.filter(job => moving(job) || stopped(job));
  if (!now.length) return jobs.slice(0, 1).map(job => ({ label: "", jobs: [job] }));
  if (now.length === 1) return [{ label: SINGLE, jobs: now }];
  const single = now.filter(job => job.single).slice(0, 1), bundle = now.filter(job => !job.single).slice(0, MOST_TRACKS - single.length);
  return [...bundle.map(job => ({ label: BUNDLE, jobs: [job] })), ...single.map(job => ({ label: SINGLE, jobs: [job] }))];
}

/** What's under QUEUE: a list for the bundle, one for the single track, and Darren's own, with only what needs him: his yes, his try, or trouble (yes from Darren, Dec 30, 2026). */
export const HIS = "Your QE";
export function lists(jobs: Job[]): Track[] {
  const his = (job: Job) => job.step < job.steps && !!job.wait && (job.wait !== "hold" || job.step === job.steps - 1);
  const where = (job: Job) => his(job) ? HIS : job.single ? SINGLE : BUNDLE;
  return [BUNDLE, SINGLE, HIS].map(label => ({ label, jobs: jobs.filter(job => where(job) === label) }));
}

/** Every job loaded on the Bundle and on the Single track, what's moving first: the number he sees is how many are in the QE ("I want as many is in the QE of single loaded up. That's the number reflected." "Like bundle one, bundle two, bundle three.", Darren, Dec 31, 2026). Finished ones, and ones waiting on him, aren't on a track. A red one keeps its place. */
export function rows(jobs: Job[]): Track[] {
  const his = new Set(lists(jobs).filter(({ label }) => label === HIS).flatMap(track => track.jobs));
  const loaded = jobs.filter(job => job.step < job.steps && (stopped(job) || !his.has(job)));
  const first = [...loaded.filter(job => job.wait !== "hold"), ...loaded.filter(job => job.wait === "hold")];
  return [BUNDLE, SINGLE].map(label => ({ label, jobs: first.filter(job => (job.single ? SINGLE : BUNDLE) === label) }));
}
/** "Lanes: 3 jobs". */
export const heading = ({ label, jobs }: Track): string => `${label}: ${jobs.length ? `${jobs.length} job${jobs.length === 1 ? "" : "s"}` : NOTHING}`;

/** "updated 30 seconds ago". Nothing when there's no time to go by, so it never makes one up. */
export function ago(moved: number | undefined, now = Date.now()): string {
  if (moved === undefined || Number.isNaN(moved)) return "";
  const seconds = Math.max(0, Math.round((now - moved) / 1000));
  const [count, unit] = seconds < 60 ? [seconds, "second"] : seconds < 3600 ? [Math.floor(seconds / 60), "minute"] : seconds < 86400 ? [Math.floor(seconds / 3600), "hour"] : [Math.floor(seconds / 86400), "day"];
  return `updated ${count} ${unit}${count === 1 ? "" : "s"} ago`;
}

/** One job as one line of text: what it is, what it's doing, and how long since it last moved ("each job is one line", Darren, Dec 31, 2026). */
export function sentence(job: Job, now = Date.now()): { name: string; state: string; when: string } {
  const live = moving(job) || stopped(job);
  return { name: job.name, state: status(job).split(" ").slice(1).join(" ").toLowerCase(), when: live ? ago(job.moved, now) : "" };
}

export const NOTHING = "Nothing right now";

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
