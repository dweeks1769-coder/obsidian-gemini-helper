export interface Point { x: number; y: number }
export interface Box { left: number; top: number; right: number; bottom: number }

/** Big enough to read the smallest words in a picture. */
export const MOST = 5;
/** How far one tap on a picture goes. */
export const TAP = 2.5;

/** Never smaller than the card, and a pinch that ends almost there goes all the way back. */
export const settled = (zoom: number): number => zoom < 1.05 ? 1 : Math.min(MOST, zoom);
export const clamped = (zoom: number): number => Math.max(1, Math.min(MOST, zoom));

export const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const spread = (a: Point, b: Point): number => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));

/** Which spot of the card's words and pictures, at their normal size, is under a finger. */
export const under = (finger: Point, scroll: Point, origin: Point, zoom: number): Point => ({ x: (finger.x + scroll.x - origin.x) / zoom, y: (finger.y + scroll.y - origin.y) / zoom });
/** How far the card has to be scrolled for that spot to be under the finger again. */
export const scrollTo = (spot: Point, finger: Point, origin: Point, zoom: number): Point => ({ x: Math.max(0, spot.x * zoom + origin.x - finger.x), y: Math.max(0, spot.y * zoom + origin.y - finger.y) });

export const inside = ({ x, y }: Point, { left, top, right, bottom }: Box): boolean => x >= left && x <= right && y >= top && y <= bottom;
