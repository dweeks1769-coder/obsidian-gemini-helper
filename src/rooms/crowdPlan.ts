import type { Guard } from "./roomPlan";

/**
 * The crowd test: the same extra guards and junk go into each engine's room, in the same places and in equal steps,
 * until the phone can't keep up. No engine code in here.
 */
export const STEP = { guards: 8, junk: 4 };
/** Never more than this, so memory can't keep growing. */
export const MAX_STEPS = 30;
/** The phone gets hot, so the whole run stops here even if it's still smooth. */
export const LIMIT_MS = 55_000;
/** The phone tops out at 60 a second, so under this it has stopped keeping up. */
export const STEADY = 55;
export const CHOPPY = 30;
/** New arrivals make a hiccup of their own. It passes before anything is counted. */
const SETTLE_MS = 800, FIRST_SETTLE_MS = 1200, MEASURE_MS = 1200;
/** A step that takes longer than this to arrive ends the run. */
const STUCK_MS = 6000;
/** Longer than this without a picture means he left the app or the phone froze. */
const GONE_MS = 3000;
/** Pictures the graphics chip may be behind before the next one waits. Roomy enough that a slow "finished" signal alone doesn't count against an engine. */
export const BEHIND = 6;

/** Everyone stands still at the same spot and looks at the whole crowd, in the same art style. */
export const CROWD_VIEW = { x: 0, z: 8, turn: 0, tilt: -0.05, bob: 0, style: 0 };

/** Spreads numbers evenly between 0 and 1, the same way every time. */
function spread(index: number, base: number): number {
  let result = 0;
  for (let i = index + 1, part = 1 / base; i > 0; i = Math.floor(i / base), part /= base) result += (i % base) * part;
  return result;
}

/** In front of the camera and under the lamp, so no engine gets to skip anyone who's out of sight. */
const AREA = { x: 4.1, front: -2.6, back: -8.6 };
const place = (index: number) => ({ x: (spread(index, 2) * 2 - 1) * AREA.x, z: AREA.front + (AREA.back - AREA.front) * spread(index, 3) });

const REACH = 0.6, PACE = 1.15;
/** One of the crowd, always marching back and forth on a short line of his own. */
export function marcherAt(index: number, seconds: number): Guard {
  const { x, z } = place(index);
  const line = REACH * 2, way = spread(index, 5) * Math.PI;
  const at = (seconds * PACE + spread(index, 7) * line * 2) % (line * 2);
  const back = at >= line, along = back ? line * 2 - at : at;
  return { x: x + Math.sin(way) * (along - REACH), z: z + Math.cos(way) * (along - REACH), turn: way + (back ? Math.PI : 0), walking: true, stride: back ? at - line : at };
}

export interface Junk { x: number; z: number; turn: number; look: "crate" | "barrel" }
/** Crates are 0.5 meters a side. Barrels are 0.7 meters tall and 0.25 across the middle to the edge. */
export const CRATE = 0.5, BARREL = { radius: 0.25, height: 0.7 };
export const junkAt = (index: number): Junk => ({ ...place(index + 5000), turn: spread(index, 5) * Math.PI, look: index % 2 ? "barrel" : "crate" });

/** What an engine's room does for the crowd test. */
export interface Crowd {
  /** Brings the crowd up to these numbers. The first call, with nobody, also puts every engine on the same settings. */
  fill: (guards: number, junk: number) => void;
  /** Everyone from the last call can be seen. */
  ready: () => boolean;
  /** Pictures sent to the graphics chip and not finished yet. */
  behind: () => number;
  /** False once the phone has taken the graphics chip away. */
  alive: () => boolean;
}

export interface Row { guards: number; junk: number; rate: number; slowest: number }
export type Ending = "choppy" | "full" | "time" | "stuck" | "gone" | "slow start" | "left" | "lost" | "broke";

/** Decides what happens next, one screen refresh at a time. It only counts, so it can be tested without a phone. */
export class CrowdRun {
  readonly rows: Row[] = [];
  ending: Ending | undefined;
  seconds = 0;
  private step = 0;
  private started = 0;
  private phase = 0;
  private settled = 0;
  private measuring = 0;
  private lastPicture = 0;
  private pictures = 0;
  private slowest = 0;
  private again: Row | undefined;

  get guards(): number { return this.step * STEP.guards; }
  get junk(): number { return this.step * STEP.junk; }

  /** `drew` is whether a picture was made on this refresh. Answers "add" when the next step should arrive. */
  tick(now: number, drew: boolean, ready: boolean): "add" | "done" | undefined {
    if (this.ending) return "done";
    if (!this.started) this.started = this.phase = this.lastPicture = now;
    this.seconds = (now - this.started) / 1000;
    const gap = now - this.lastPicture;
    if (gap > GONE_MS && ready) return this.end("gone");
    if (now - this.started >= LIMIT_MS) return this.end("time");
    if (drew) this.lastPicture = now;

    if (!this.measuring) {
      if (!ready) { this.settled = 0; return now - this.phase > STUCK_MS ? this.end("stuck") : undefined; }
      if (!this.settled) this.settled = now;
      // It starts counting on a picture, so the first gap is a whole one.
      if (drew && now - this.settled >= (this.step ? SETTLE_MS : FIRST_SETTLE_MS)) { this.measuring = now; this.pictures = this.slowest = 0; }
      return undefined;
    }
    if (!drew) return undefined;
    this.pictures++;
    this.slowest = Math.max(this.slowest, gap);
    if (now - this.measuring < MEASURE_MS) return undefined;

    let row: Row = { guards: this.guards, junk: this.junk, rate: this.pictures * 1000 / (now - this.measuring), slowest: this.slowest };
    const before = this.rows[this.rows.length - 1]?.rate ?? Infinity;
    const crossed = [STEADY, CHOPPY].some(line => row.rate < line && before >= line);
    // One hiccup can look like a slow step, so a step that crosses a line is counted twice and the better one stands.
    if (crossed && !this.again) { this.again = row; this.measuring = now; this.pictures = this.slowest = 0; return undefined; }
    if (this.again) row = this.again.rate > row.rate ? this.again : row;
    this.again = undefined;
    this.measuring = this.settled = 0;
    this.phase = now;
    this.rows.push(row);
    if (!this.step && row.rate < STEADY) return this.end("slow start");
    if (row.rate < CHOPPY) return this.end("choppy");
    if (this.step >= MAX_STEPS) return this.end("full");
    this.step++;
    return "add";
  }

  end(why: Ending): "done" {
    this.ending ??= why;
    return "done";
  }
}

const ENDINGS: Record<Ending, string> = {
  choppy: "it got choppy", full: "everyone was in", time: "time was up, so the phone wouldn't get hot", stuck: "the next group took too long to arrive",
  gone: "the pictures stopped, or the app was left", "slow start": "the phone was already slow before the crowd, so this one doesn't count",
  left: "the room was left", lost: "the phone took the graphics chip away", broke: "the engine hit an error",
};

export function crowdLine(engine: string, { rows, ending = "left", seconds }: Pick<CrowdRun, "rows" | "ending" | "seconds">, left: string): string {
  const start = `- ${engine} crowd test: `;
  const tail = `Ran ${Math.round(seconds)} seconds and stopped because ${ENDINGS[ending]}. Left behind after closing: ${left}`;
  if (!rows.length) return `${start}nothing counted. ${tail}`;
  const last = rows[rows.length - 1];
  const fell = (line: number) => {
    const row = rows.find(({ rate }) => rate < line);
    return row ? `Fell below ${line} at ${row.guards} guards and ${row.junk} junk (${Math.floor(row.rate)} a second)` : `Never fell below ${line}, up to ${last.guards} guards and ${last.junk} junk`;
  };
  const slowest = Math.round(Math.max(...rows.map(row => row.slowest)));
  const steps = rows.map(({ guards, rate, slowest: worst }) => `${guards}: ${Math.round(rate)} (${Math.round(worst)} ms)`).join(", ");
  return `${start}${fell(STEADY)}. ${fell(CHOPPY)}. Slowest single picture ${slowest} ms. ${tail}. Guards: speed (slowest picture): ${steps}`;
}

/** Counts unfinished pictures on the two WebGL engines. Babylon Lite asks its own graphics queue the same thing. */
export function watchChip(gl: WebGL2RenderingContext): { sent: () => void; behind: () => number; stop: () => void } {
  let fences: WebGLSync[] = [];
  return {
    sent() {
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (fence) fences.push(fence);
      gl.flush();
    },
    behind() {
      if (gl.isContextLost()) { fences = []; return 0; }
      fences = fences.filter(fence => {
        if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return true;
        gl.deleteSync(fence);
        return false;
      });
      return fences.length;
    },
    stop() { for (const fence of fences) gl.deleteSync(fence); fences = []; },
  };
}

/** How a whole Test all went, in one line for Claude. The numbers for each engine are written above it as they finish. */
export function allLine(version: string, done: string[], total: number, stopped?: string): string {
  const got = done.length ? done.join(", ") : "none";
  const how = stopped ? `⚠️ stopped early, ${stopped}` : `✅ finished, ${total} of ${total}`;
  return `- TEST ALL, RPG Engine ${version}: ${how}. Tested: ${got}`;
}
