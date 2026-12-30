export interface Meter { id: "now" | "big" | "small"; label: string; percent: number; note: string }

const whole = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

/** The job Claude is on, from a line such as "Now: 2 of 5, The progress meter" in Claude's note. No line, no bar. */
export function readNow(note: string): Meter | undefined {
  const found = /^Now:[ \t]*(\d+) of (\d+),[ \t]*(.+)$/m.exec(note);
  if (!found || !Number(found[2])) return undefined;
  const [, step, steps, label] = found;
  const percent = whole(Number(step) / Number(steps) * 100);
  return { id: "now", label: label.trim(), percent, note: percent === 100 ? "done" : `step ${step} of ${steps}` };
}

/** The Roadmap's own two numbers, such as "**BIG PICTURE: about 20%** (3 of the 13 main jobs)". */
export function readRoadmap(note: string): Meter[] {
  return ([["big", "BIG PICTURE", "Whole project"], ["small", "SMALL AND MEDIUM JOBS", "Small and medium jobs"]] as const).flatMap(([id, name, label]) => {
    const percent = new RegExp(`${name}:[^\\n%]*?(\\d+)%`, "i").exec(note)?.[1];
    return percent ? [{ id, label, percent: whole(Number(percent)), note: `${whole(Number(percent))}%` }] : [];
  });
}
