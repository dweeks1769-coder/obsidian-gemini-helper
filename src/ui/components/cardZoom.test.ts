import { expect, it } from "vitest";
import { clamped, inside, middle, MOST, scrollTo, settled, spread, under } from "../cardZoomCore";

it("keeps the same spot under the finger", () => {
  const finger = { x: 120, y: 200 }, origin = { x: 14, y: 2 };
  const spot = under(finger, { x: 0, y: 300 }, origin, 1);
  const scroll = scrollTo(spot, finger, origin, 2.5);
  expect(under(finger, scroll, origin, 2.5)).toEqual(spot);
  // Back to normal lands where it started.
  expect(scrollTo(spot, finger, origin, 1)).toEqual({ x: 0, y: 300 });
});

it("never goes smaller than the card or past the most", () => {
  expect([clamped(0.3), clamped(2), clamped(40)]).toEqual([1, 2, MOST]);
  expect([settled(1.02), settled(1.4)]).toEqual([1, 1.4]);
  expect(scrollTo({ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 14, y: 2 }, 1)).toEqual({ x: 0, y: 0 });
});

it("measures two fingers", () => {
  expect(middle({ x: 0, y: 0 }, { x: 10, y: 20 })).toEqual({ x: 5, y: 10 });
  expect(spread({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  expect(spread({ x: 1, y: 1 }, { x: 1, y: 1 })).toBe(1);
  expect(inside({ x: 5, y: 5 }, { left: 0, top: 0, right: 10, bottom: 10 })).toBe(true);
  expect(inside({ x: 5, y: 15 }, { left: 0, top: 0, right: 10, bottom: 10 })).toBe(false);
});
