/** Where the house sits: its center, as a share of the screen, so it survives rotation and the keyboard. */
export interface HomeSpot { x: number; y: number }

export const DEFAULT_SPOT: HomeSpot = { x: 1, y: 0.42 };

const SIZE = 44;
const EDGE = 6;
const TOP = 50; // keeps clear of the clock and the Dynamic Island

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/** Top-left corner in pixels, always fully on screen. */
export function spotToPixels(spot: HomeSpot, width: number, height: number): { left: number; top: number } {
  return {
    left: clamp(spot.x * width - SIZE / 2, EDGE, width - SIZE - EDGE),
    top: clamp(spot.y * height - SIZE / 2, TOP, height - SIZE - EDGE),
  };
}

export function pointToSpot(x: number, y: number, width: number, height: number): HomeSpot {
  return { x: clamp(x / width, 0, 1), y: clamp(y / height, 0, 1) };
}

/** Reads a saved spot, falling back to the default when it is missing or damaged. */
export function readSpot(saved: unknown): HomeSpot {
  const spot = saved as Partial<HomeSpot> | null | undefined;
  const ok = (value: unknown): value is number => typeof value === "number" && value >= 0 && value <= 1;
  return spot && ok(spot.x) && ok(spot.y) ? { x: spot.x, y: spot.y } : DEFAULT_SPOT;
}

/** A finger always wobbles a little, so small moves still count as a tap. */
export function isDrag(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > 8;
}
