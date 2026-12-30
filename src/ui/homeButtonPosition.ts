/** Where the house sits: the house's own center, as a share of the screen, so it survives rotation and the keyboard. */
export interface HomeSpot { x: number; y: number }

export const DEFAULT_SPOT: HomeSpot = { x: 1, y: 0.42 };

export const HOUSE = 54;
export const BUTTON = 44;
export const GAP = 8;
const EDGE = 6;
// Obsidian's native phone buttons sit over every page, so a house underneath them can't be tapped or dragged out.
export const TOP = 112; // the clock, the Dynamic Island and the row with the three dots
export const BOTTOM = 96; // the row with the tabs, search and plus buttons
const TALL = 600; // a shorter page is one with the keyboard up or turned sideways, where room matters more

const lowEdge = (height: number) => height - (height >= TALL ? BOTTOM : EDGE);

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/** How tall a stack of buttons is. */
export function stackHeight(count: number): number {
  return count * BUTTON + (count - 1) * GAP;
}

/** How high the house can go: the very top, beside the Dynamic Island, while Obsidian's own buttons are away (Darren, Dec 30, 2026). When they're back, or a pop-up such as Settings is open, it stays below them so it can't get stuck. */
export function topEdge(page: Document): number {
  return page.body.classList.contains("is-hidden-nav") && !page.querySelector(".modal-container") ? 0 : TOP;
}

/** Top-left corner of the house in pixels, always fully on screen and clear of the native buttons. It never moves when the shortcuts open. */
export function spotToPixels(spot: HomeSpot, width: number, height: number, highest = TOP): { left: number; top: number } {
  return {
    left: clamp(spot.x * width - HOUSE / 2, EDGE, width - HOUSE - EDGE),
    top: clamp(spot.y * height - HOUSE / 2, highest, lowEdge(height) - HOUSE),
  };
}

/** The shortcuts open below the house, or above it when there isn't room below and there's more above. */
export function opensUp(top: number, height: number, count: number): boolean {
  const below = lowEdge(height) - (top + HOUSE + GAP);
  const above = top - GAP - TOP;
  return below < stackHeight(count) && above > below;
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
  return Math.hypot(dx, dy) > 14;
}
