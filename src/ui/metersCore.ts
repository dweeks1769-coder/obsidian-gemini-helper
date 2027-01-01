/** Why a job isn't moving: "yes" waits for Darren's yes, "hold" waits its turn or for a test, and "needs attention" is stopped, because something broke, got missed, has to be talked over or has to go first. */
export type Wait = "yes" | "hold" | "needs attention";
export interface Job { name: string; step: number; steps: number; wait?: Wait; /** It touches the same files as another job, so it takes turns. */ single?: boolean; /** Whose lane it is in, from a "Lane: B-Gemma, The job" line. Nobody named means Claude. */ ai?: string; /** When it last took a step, from Claude's "Moved:" line. */ moved?: number }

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

const stalled = (job: Job, now: number): Job => moving(job) && now - (job.moved ?? now) > STALLED_MS ? { ...job, wait: "needs attention" } : job;

/** The four lanes, by name, with no numbers ("Instead of saying lane one, how about just say Claude lane", Darren, Dec 31, 2026). Each one keeps its place on the screen. */
export const AIS = ["Claude", "B-Gemma", "L-Gemma", "Groq"];
/** What each AI does, in smaller letters under its name ("Just the name, their function should be below it in smaller.", Darren, Dec 31, 2026). Only its work job: this engine is for any game, so no character's name goes here. */
export const WORK_JOBS: Record<string, string> = { "B-Gemma": "Co-pilot", "L-Gemma": "Steward", Groq: "Handyman" };
export const owner = ({ ai }: Job): string => ai ?? AIS[0];
/** A question, and not a build. One that takes work has a job line and a "Lane: Q&A, The job" line. */
export const isQuestion = ({ ai }: Job): boolean => ai === ANSWERS;

/** Every job going on, from lines such as "Now: 2 of 4, The progress bar" or "Now: 3 of 4 hold, The table" in Claude's note. The one moving is on the bar, and all of them are in the queue. */
export function readJobs(note: string, now = Date.now()): Job[] {
  const moved = new Map(Array.from(note.matchAll(/^Moved:[ \t]*(\S+), (\S.*)$/gm), ([, at, name]) => [name.trim(), Date.parse(at)] as const));
  const singles = Array.from(note.matchAll(/^Single:[ \t]*(\S.*)$/gm), ([, name]) => name.trim());
  // A name that isn't one of the four is left out, so the job shows under Claude and never vanishes.
  const lanes = new Map(Array.from(note.matchAll(/^Lane:[ \t]*([^,\n]+),[ \t]*(\S.*)$/gm), ([, ai, name]) => [name.trim(), ai.trim()] as const).filter(([, ai]) => AIS.includes(ai) || ai === ANSWERS));
  return Array.from(note.matchAll(/^Now:[ \t]*(\d+) of (\d+)(?:[ \t]+(yes|hold|needs attention))?,[ \t]*(\S.*)$/gm), ([, step, steps, wait, name]) => ({ name: name.trim(), step: Math.min(Number(step), Number(steps)), steps: Number(steps), wait: wait as Wait | undefined, single: singles.includes(name.trim()) || undefined, ...(lanes.has(name.trim()) && { ai: lanes.get(name.trim()) }), ...(moved.has(name.trim()) && { moved: moved.get(name.trim()) }) }))
    .filter(({ steps }) => steps > 0)
    .map(job => stalled(job, now));
}

/** "I want number one is bundle and number two is single." (Darren, Dec 30, 2026). The bundle is every job that doesn't touch the others, going together. The single track is for the ones that do, taking turns. */
export interface Track { label: string; jobs: Job[] }
export const BUNDLE = "Lanes", SINGLE = "Single";
/** "I want to see two, three, or four tracks going at the same time" (Darren, Dec 30, 2026). */
export const MOST_TRACKS = 4;
/** What gets a bar: every job in the bundle has its own ("up to four at once, each with its own bar", yes from Darren, Dec 30, 2026), and the single track has one. One job alone is a single. With nothing moving, it's the first in the queue, so the queue stays in reach. */
export function going(all: Job[]): Track[] {
  // Questions have bars of their own, so they never take a build's place.
  const jobs = all.filter(job => !isQuestion(job));
  // A red one keeps its bar. Without this it dropped off the bars the moment it stalled.
  const now = jobs.filter(job => moving(job) || stopped(job));
  if (!now.length) return jobs.slice(0, 1).map(job => ({ label: "", jobs: [job] }));
  if (now.length === 1) return [{ label: SINGLE, jobs: now }];
  const single = now.filter(job => job.single).slice(0, 1), bundle = now.filter(job => !job.single).slice(0, MOST_TRACKS - single.length);
  return [...bundle.map(job => ({ label: BUNDLE, jobs: [job] })), ...single.map(job => ({ label: SINGLE, jobs: [job] }))];
}

/** A job about saving. It lives under Rolling Save's own arrow and nowhere else ("Rolling saves should not be in the regular QE. It should be in the rolling save QE track." Darren, Dec 31, 2026). The name decides, so nobody has to mark it. */
export const isSave = ({ name }: Job): boolean => /^(?:Rolling Save|The (?:full|hard) save)\b/i.test(name);
/** Everything open under Rolling Save's arrow, off both lists, each job once. */
export function saveJobs(note: string, short = "", now = Date.now()): Job[] {
  const all = new Map([...readJobs(short.replace(/^Next:/gm, "Now:"), now), ...readJobs(note, now)].map(job => [job.name, job] as const));
  return [...all.values()].filter(job => isSave(job) && job.step < job.steps);
}

/** What's under QUEUE: every job under the AI it belongs to, and Darren's own, with only what needs him: his yes, his try, or trouble (yes from Darren, Dec 30, 2026). An AI with no jobs isn't listed, except Claude. */
export const HIS = "Your QE";
export function lists(all: Job[]): Track[] {
  const jobs = all.filter(job => !isSave(job));
  const his = (job: Job) => job.step < job.steps && !!job.wait && (job.wait !== "hold" || job.step === job.steps - 1);
  return [ANSWERS, ...AIS, HIS].map(label => ({ label, jobs: jobs.filter(job => (his(job) ? HIS : owner(job)) === label) }))
    .filter(({ label, jobs: some }) => some.length || label === AIS[0] || label === HIS);
}

/** The four lanes: only what each AI is working on right now. Parked, finished and waiting ones stay under QUEUE ("everything is on hold right now. Lane one, lane two, and they represent wrong things.", Darren, Dec 31, 2026). A red one keeps its place. */
export const rows = (jobs: Job[]): Track[] => AIS.map(label => ({ label, jobs: jobs.filter(job => owner(job) === label && !isSave(job) && (moving(job) || stopped(job))) }));
export const EMPTY = "empty";

/** "Maybe I need something that says a backlog count on all these.", then "Build that out right now." (Darren, Dec 31, 2026). Counted fresh off his two lists, so nobody has to keep a number up to date. A job on both lists counts once, and a finished one drops out. Without the second list there's no count, because a wrong number is worse than none. */
export const SHORT_NOTE = "Short Term.md";
export interface Backlog { count: string; /** What's moving, by track. */ tracks: Array<{ label: string; name: string }>; /** Everything backed up behind it, by what it's waiting for. */ waiting: Array<{ label: string; names: string[] }> }
export function backlog(note: string, short: string | undefined, now = Date.now()): Backlog | undefined {
  if (short === undefined) return undefined;
  const left = new Map([...readJobs(short.replace(/^Next:/gm, "Now:"), now), ...readJobs(note, now)].map(job => [job.name, job] as const));
  const open = [...left.values()].filter(job => job.step < job.steps && !isSave(job));
  const yes = open.filter(({ wait }) => wait === "yes"), rest = open.filter(({ wait }) => wait !== "yes");
  const test = rest.filter(({ step, steps }) => step === steps - 1), build = rest.filter(({ step, steps }) => step < steps - 1);
  // "I want to see where it says track one ... Or track, single track. On the line. And then underneath it, I want to see words of all the other things that are backed up in the track." (Darren, Dec 31, 2026)
  let track = 0;
  const live = going(open.filter(job => moving(job) || stopped(job)));
  const tracks = live.map(({ label, jobs: [job] }) => ({ label: label === SINGLE ? "Single track" : `Track ${track += 1}`, name: job.name }));
  const names = (jobs: Job[]) => jobs.map(({ name }) => name).filter(name => !tracks.some(on => on.name === name));
  return {
    count: `${open.length}: ${test.length} to test, ${yes.length} ${yes.length === 1 ? "needs" : "need"} your yes, ${build.length} to build`,
    tracks,
    waiting: [{ label: "Backed up, to build", names: names(build) }, { label: "Backed up, needs your yes", names: names(yes) }, { label: "Backed up, to test", names: names(test) }].filter(group => group.names.length),
  };
}

/** One AI's lane: what it's working on right now, and its own backlog in a box he taps open. "when it says Claude and then the double dots, then the description, a longer description in that line, and then an arrow clear to the far right, and then I tap on it, and then it opens the box." (Darren, Dec 31, 2026) */
export interface Lane { ai: string; /** Its standing work, from a "Doing: B-Gemma, Checks every save" line. */ doing: string; tracks: Array<{ label: string; job: Job }>; backed: Array<{ label: string; jobs: Job[] }> }
export const SINGLE_TRACK = "Single track";
export function lanes(note: string, short = "", now = Date.now()): Lane[] {
  const pick = (kind: string) => new Map(Array.from(note.matchAll(new RegExp(`^${kind}:[ \\t]*([^,\\n]+),[ \\t]*(\\S.*)$`, "gm")), ([, ai, text]) => [ai.trim(), text.trim()] as const));
  const doing = pick("Doing");
  // Whose box a waiting job sits in, from "Box: Groq, The job" lines. Nobody named means Claude, so no job ever vanishes.
  const boxes = new Map(Array.from(note.matchAll(/^Box:[ \t]*([^,\n]+),[ \t]*(\S.*)$/gm), ([, ai, name]) => [name.trim(), ai.trim()] as const).filter(([, ai]) => AIS.includes(ai)));
  const all = new Map([...readJobs(short.replace(/^Next:/gm, "Now:"), now), ...readJobs(note, now)].map(job => [job.name, job] as const));
  const open = [...all.values()].filter(job => job.step < job.steps && !isSave(job));
  const live = open.filter(job => moving(job) || stopped(job)), rest = open.filter(job => !live.includes(job));
  return AIS.map(ai => {
    const mine = live.filter(job => owner(job) === ai);
    // "the top line would be a single track, and all the bundle tracks underneath it going at the same time" (Darren, Dec 31, 2026). One job alone is a single.
    const alone = mine.length === 1 ? mine : mine.filter(({ single }) => single), many = mine.filter(job => !alone.includes(job));
    const waiting = rest.filter(job => (boxes.get(job.name) ?? owner(job)) === ai);
    // Claude's waiting jobs are only in the lists at the bottom ("clear the backlog to Claude.", "There's one that's backed up builds down below that's correct." Darren, Dec 31, 2026).
    const groups = ai === AIS[0] ? [] : [{ label: "Backed up", jobs: waiting }];
    return { ai, doing: doing.get(ai) ?? "", tracks: [...alone.map(job => ({ label: SINGLE_TRACK, job })), ...many.map((job, index) => ({ label: `Track ${index + 1}`, job }))], backed: groups.filter(({ jobs }) => jobs.length) };
  });
}

/** "updated 30 seconds ago". Nothing when there's no time to go by, so it never makes one up. */
export function ago(moved: number | undefined, now = Date.now()): string {
  if (moved === undefined || Number.isNaN(moved)) return "";
  const seconds = Math.max(0, Math.round((now - moved) / 1000));
  const [count, unit] = seconds < 60 ? [seconds, "second"] : seconds < 3600 ? [Math.floor(seconds / 60), "minute"] : seconds < 86400 ? [Math.floor(seconds / 3600), "hour"] : [Math.floor(seconds / 86400), "day"];
  return `updated ${count} ${unit}${count === 1 ? "" : "s"} ago`;
}

/** The lane that only saves, on top ("Saver, then Claude, then Gemma, then small Gemma.", Darren, Dec 31, 2026). */
export const ROLLING_NOTE = "Workspace/Rolling Save.md";
/** Green while it's running, and red once it stops, with no yellow (yes from Darren, Dec 31, 2026). It's stopped when nothing got saved for seven minutes, the same as every lane, and the call wasn't closed with a waypoint. */
export const ROLLING_MS = STALLED_MS;
export interface Saved { at: number; /** What he asked and nobody has answered yet, from "Question: TIME, his words" lines. */ questions?: Array<{ name: string; at: number }>; /** When he sent a question to the top, by its words. */ tops?: Map<string, number>; /** The last line is the waypoint, so the call ended the right way. */ closed: boolean; /** When the call's first timer hits, at 30 minutes. */ timer?: number; /** A hard save didn't go through, and none has since. */ failed?: boolean; /** The job on Claude's testing track. */ testing?: { name: string; at: number; broke: boolean; launching: boolean } }
/** His order for the questions. The phone only ever writes in this note, and Claude's scripts only in the Rolling Save one, so the two never clash in a sync. */
export const ORDER_NOTE = "Workspace/Question Order.md";
const ORDER_TOP = "# QUESTION ORDER\n\nThe questions Darren sent to the top, from his own taps. The newest time goes first. Nobody types in here.\n";
/** Every "Top: TIME, the question" line in these notes. The newest time for a question wins, whoever moved it. */
export function readTops(...notes: string[]): Map<string, number> {
  const tops = new Map<string, number>();
  for (const [, at, name] of notes.join("\n").matchAll(/^Top:[ \t]*(\S+),[ \t]*(\S.*)$/gm)) {
    const when = Date.parse(at), key = name.trim();
    if (!Number.isNaN(when)) tops.set(key, Math.max(when, tops.get(key) ?? when));
  }
  return tops;
}
/** The order note with this question on top. The ones that are still open keep their times, and the rest drop out, so it never piles up. */
export function sendToTop(note: string, name: string, open: string[], now = Date.now()): string {
  const tops = readTops(note);
  // One step past the newest, so a clock that's a little behind still puts it first.
  tops.set(name, Math.max(now, ...Array.from(tops.values(), at => at + 1000)));
  const rows = Array.from(tops).filter(([one]) => one === name || open.includes(one)).sort(([, a], [, b]) => b - a);
  return `${ORDER_TOP}\n${rows.map(([one, at]) => `Top: ${new Date(at).toISOString()}, ${one}\n`).join("")}`;
}
/** When it last saved, from the "Saved:" line in its own note, with his order for the questions. */
export function readSaved(note: string, order = ""): Saved | undefined {
  const at = Date.parse(/^Saved:[ \t]*(\S+)[ \t]*$/m.exec(note)?.[1] ?? "");
  const timer = Date.parse(/^Timer:[ \t]*(\S+)[ \t]*$/m.exec(note)?.[1] ?? "");
  const [, tested = "", broke, name = ""] = /^Testing:[ \t]*(\S+?)( broke| launching)?,[ \t]*(\S.*)$/m.exec(note) ?? [];
  const testing = name && !Number.isNaN(Date.parse(tested)) ? { name: name.trim(), at: Date.parse(tested), broke: broke === " broke", launching: broke === " launching" } : undefined;
  const questions = Array.from(note.matchAll(/^Question:[ \t]*(\S+),[ \t]*(\S.*)$/gm), ([, asked, words]) => ({ name: words.trim(), at: Date.parse(asked) })).filter(one => !Number.isNaN(one.at));
  const tops = readTops(note, order);
  return Number.isNaN(at) ? undefined : { at, ...(questions.length && { questions }), ...(tops.size && { tops }), ...(testing && { testing }), ...(!Number.isNaN(timer) && { timer }), ...(/^Failed:[ \t]*\S/m.test(note) && { failed: true }), closed: /\n- WAYPOINT MADE[^\n]*$/.test(note.trimEnd()) };
}
/** Everything is saved, so he can hang up right then (yes from Darren, Dec 31, 2026). */
/** A failed save turns the light red, so it never fails quietly ("Yes, do it." Darren, Dec 31, 2026). */
export const FAILED_SAVE = "Failed to save";
export const STOPPING = "Stopping Point", END_CALL = "You should end the call";
/** What its line says. After the waypoint it rests, and that isn't trouble. "late" is the call's timer: "At 30 minutes, Rolling Save goes yellow as a heads-up. At 45, it goes red and says Stopping Point, a hard stop." (yes from Darren, Dec 31, 2026). The words show once the last save lands. A call that closed in time never changes color later. */
export const HARD_STOP_MS = 15 * 60_000;
export type Late = "" | "yellow" | "red";
export function rolling(saved: Saved | undefined, now = Date.now()): { state: "working" | "resting" | "stopped"; when: string; late: Late } {
  const state = saved?.failed ? "stopped" : !saved || saved.closed ? "resting" : now - saved.at < ROLLING_MS ? "working" : "stopped";
  const over = saved?.timer === undefined ? -1 : (saved.closed ? saved.at : now) - saved.timer;
  const late: Late = over >= HARD_STOP_MS ? "red" : over >= 0 && !saved?.closed ? "yellow" : "";
  return { state, when: ago(saved?.at, now).replace("updated", "saved"), late };
}

/** The testing track, a lane of its own right under Rolling Save ("Testing track should be right under rolling save." Darren, Dec 31, 2026). Green is testing, yellow is on hold, red is trouble, and brown is nothing left to test (Darren, Dec 31, 2026). On hold means no call is going, so nothing runs it. */
/** "The testing track should test and launch." (Darren, Dec 31, 2026) */
/** What one vault leaves off its front page, from its own Apply List: "Hide: Q&A, Test and Launch, Queue". No line hides nothing, so the old vault looks the same ("All right. Hide it.", Darren, Friday, Jan 1, 2027). */
export function readHidden(note: string): Set<string> {
  const line = /^Hide:[ \t]*(\S.*?)[ \t]*\r?$/m.exec(note)?.[1] ?? "";
  return new Set(line.split(",").map(name => name.trim().toLowerCase()).filter(Boolean));
}

export const TESTING = "Test and Launch", NONE_LEFT = "Nothing to test";
export function testing(saved: Saved | undefined, now = Date.now()): { light: string; name: string; state: string; when: string } {
  const test = saved?.testing, when = ago(test?.at, now);
  if (!test || rolling(saved, now).state !== "working") return { light: "🟡", name: "", state: "on hold", when: "" };
  if (test.broke) return { light: "🔴", name: test.name, state: "broke", when };
  if (now - test.at > STALLED_MS) return { light: "🔴", name: test.name, state: "stopped", when };
  if (test.name === NONE_LEFT) return { light: "🟤", name: "", state: NONE_LEFT, when: "" };
  return { light: "🟢", name: test.name, state: test.launching ? "launching" : "testing", when };
}

/** The Q&A track, one of his three permanent ones ("I don't even see the Q&A. Get it on the screen already." Darren, Jan 1, 2027). Claude answers quick questions from it, so it's ready only while a call is saving. */
export const ANSWERS = "Q&A";
export function answering(saved: Saved | undefined, now = Date.now()): { light: string; state: string } {
  return rolling(saved, now).state === "working" ? { light: "🟢", state: "Ready" } : { light: "🟡", state: "" };
}

/** The bars under the Q&A line: "every question should just pop up in its own track one right underneath another, just like the build. So you have Q and A tracks, and then you have build tracks below it." (Darren, Jan 1, 2027). What he asked out loud comes first, then the questions that take work. One nobody answers turns red after seven minutes, the same as a build, and it waits in yellow while no call is going. */
export function questions(jobs: Job[], saved: Saved | undefined, now = Date.now()): Job[] {
  const live = rolling(saved, now).state === "working";
  const spoken = (saved?.questions ?? []).map(({ name, at }) => stalled({ name, step: 0, steps: 1, ai: ANSWERS, moved: at, ...(!live && { wait: "hold" as const }) }, now));
  const all = [...spoken, ...jobs.filter(job => isQuestion(job) && (moving(job) || stopped(job)))];
  // The ones he sent up go first, the newest on top, and the rest stay as they were.
  const top = ({ name }: Job) => saved?.tops?.get(name) ?? 0;
  return all.sort((a, b) => top(b) - top(a));
}
/** What the Q&A line says about them while they're folded away, so a new one never comes in unseen. */
export const openCount = (count: number): string => count ? `${count} open` : "";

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
