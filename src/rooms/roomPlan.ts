/** The room every graphics engine draws, so the test is a fair fight. Sizes are in meters. No engine code in here. */
export interface Box { x: number; z: number; w: number; d: number; h: number; y?: number; look: "wall" | "crate" | "pipe" | "desk" }
export interface Spot { x: number; z: number }

export const ROOM = { width: 12, length: 20, height: 4.5 };
/** The way out is at the back, the round door is at the front. */
export const START = { x: 0, z: 8, turn: 0 };
export const EYES = 1.68;
export const SPEED = 2.6;
export const BODY = 0.35;

export const BOXES: Box[] = [
  { x: -6.25, z: 0, w: 0.5, d: 20, h: 4.5, look: "wall" },
  { x: 6.25, z: 0, w: 0.5, d: 20, h: 4.5, look: "wall" },
  { x: 0, z: -10.25, w: 13, d: 0.5, h: 4.5, look: "wall" },
  { x: 0, z: 10.25, w: 13, d: 0.5, h: 4.5, look: "wall" },
  { x: -3.9, z: 2.5, w: 0.8, d: 0.8, h: 4.5, look: "wall" },
  { x: 3.9, z: 2.5, w: 0.8, d: 0.8, h: 4.5, look: "wall" },
  { x: -4.8, z: -3.5, w: 1.3, d: 1.3, h: 1.3, look: "crate" },
  { x: -4.6, z: -1.9, w: 1, d: 1, h: 1, look: "crate" },
  { x: -4.85, z: -3.5, w: 0.9, d: 0.9, h: 0.9, y: 1.3, look: "crate" },
  { x: 4.8, z: -4.5, w: 1.2, d: 2.6, h: 0.95, look: "desk" },
  { x: 5.75, z: 0, w: 0.3, d: 20, h: 0.3, y: 3.4, look: "pipe" },
  { x: -5.75, z: 0, w: 0.22, d: 20, h: 0.22, y: 3.7, look: "pipe" },
];

/** Dutch walks back and forth in front of the vault door, and stops to look around at each end. */
export const PATROL = { from: { x: -2.6, z: -5.6 }, to: { x: 2.6, z: -5.6 }, speed: 1.15, rest: 2.2 };

export interface Guard extends Spot { turn: number; walking: boolean; stride: number }

export function guardAt(seconds: number): Guard {
  const { from, to, speed, rest } = PATROL;
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const walk = length / speed;
  const lap = 2 * (walk + rest);
  const t = ((seconds % lap) + lap) % lap;
  const back = t >= walk + rest;
  const into = back ? t - walk - rest : t;
  const walking = into < walk;
  const done = walking ? into / walk : 1;
  const [a, b] = back ? [to, from] : [from, to];
  const heading = Math.atan2(b.x - a.x, b.z - a.z);
  // While he rests, he turns to face the player's end of the room, then on to the way back.
  const turned = walking ? 0 : Math.min(1, (into - walk) / rest);
  return { x: a.x + (b.x - a.x) * done, z: a.z + (b.z - a.z) * done, turn: heading + (back ? 1 : -1) * Math.PI * turned, walking, stride: walking ? into * speed : 0 };
}

const blocks = ({ x, z }: Spot, { x: bx, z: bz, w, d, y = 0 }: Box) => y < EYES
  && Math.hypot(x - Math.max(bx - w / 2, Math.min(x, bx + w / 2)), z - Math.max(bz - d / 2, Math.min(z, bz + d / 2))) < BODY;

/** Moves one direction at a time, so walking into a wall slides along it instead of sticking. */
export function walk(at: Spot, dx: number, dz: number, guard: Spot): Spot {
  const free = (spot: Spot) => !BOXES.some(box => blocks(spot, box))
    && (Math.hypot(spot.x - guard.x, spot.z - guard.z) > 0.8 || Math.hypot(spot.x - guard.x, spot.z - guard.z) > Math.hypot(at.x - guard.x, at.z - guard.z));
  const first = free({ x: at.x + dx, z: at.z }) ? { x: at.x + dx, z: at.z } : at;
  return free({ x: first.x, z: first.z + dz }) ? { x: first.x, z: first.z + dz } : first;
}

/** Art styles, laid over the finished picture. The number goes to the engine. */
export const STYLES = ["Gritty", "Green screen", "Comic book", "Old photo"];

export interface Report { engine: string; seconds: number; frames: number; slowest: number; left: string }

export function reportLine({ engine, seconds, frames, slowest, left }: Report): string {
  const rate = seconds > 0 ? Math.round(frames / seconds) : 0;
  return `- ${engine}: ${rate} pictures a second on average, slowest single picture ${Math.round(slowest)} ms, over ${Math.round(seconds)} seconds. Left behind after closing: ${left}`;
}
