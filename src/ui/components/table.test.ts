import { describe, expect, it } from "vitest";
import { ABOVE, covered, flicked, freeTile, listed, parseCards, readSpots, SHOWS, spotFor, tidyAround, tidyPlaces, TILE, toPixels, writeSpots } from "../tableCore";

const note = `# TABLE

\`\`\`\`card
id: doing
title: What Claude is doing
at: 5, 10
width: 80

- one

- two
\`\`\`pick
id: x
\`\`\`
\`\`\`\`

\`\`\`\`card
id: dutch
kind: person
who: Dutch
move: walk
small: yes
\`\`\`\`

\`\`\`\`card
id: half
title: still sync`;

describe("the table", () => {
  it("reads whole cards, keeps a question inside one, and leaves out a half synced one", () => {
    const [doing, dutch, ...rest] = parseCards(note);
    expect(rest).toEqual([]);
    expect(doing).toMatchObject({ title: "What Claude is doing", kind: "words", at: { x: 0.05, y: 0.1 }, width: 0.8, small: false });
    expect(doing.body).toContain("- two\n```pick\nid: x\n```");
    expect(dutch).toMatchObject({ title: "dutch", kind: "person", who: "Dutch", move: "walk", small: true, body: "" });
  });

  it("skips a second card with the same name, and a kind it doesn't know", () => {
    expect(parseCards("````card\nid: a\n````\n````card\nid: a\n````\n````card\nid: b\nkind: movie\n````")).toHaveLength(1);
  });

  it("puts a card where he left it, not where Claude dealt it", () => {
    const spots = readSpots(writeSpots(new Map([["doing", { x: 0.5, y: 0.25, width: 0.4, small: true }]])));
    const [doing, dutch] = parseCards(note);
    expect(spotFor(doing, spots)).toEqual({ ...doing.at, width: 0.4, small: true, tileX: 0.5, tileY: 0.25 });
    expect(spotFor(dutch, spots).small).toBe(true);
    expect(readSpots("not json").size).toBe(0);
    expect(readSpots('{"a":null,"b":{"x":"1"}}').size).toBe(0);
  });

  it("never lets a card slide off the table", () => {
    const table = { width: 400, height: 700 };
    expect(toPixels({ x: 9, y: 9, width: 0.5, small: false }, table)).toEqual({ left: 200, top: 700 - ABOVE, width: 200, tallest: 350 });
    expect(toPixels({ x: -1, y: -1, width: 5, small: false }, table)).toEqual({ left: SHOWS - 400, top: 0, width: 400, tallest: 350 });
    expect(toPixels({ x: 1, y: 1, width: 0.5, small: true }, table)).toMatchObject({ left: 400 - TILE, top: 700 - TILE, width: TILE });
  });

  it("tells a quick flick from a slow slide", () => {
    const go = (dx: number, dy: number, ms: number) => flicked([{ x: 0, y: 0, at: 0 }, { x: dx / 2, y: dy / 2, at: ms / 2 }, { x: dx, y: dy, at: ms }]);
    expect(go(90, 5, 60)).toBe(1);
    expect(go(-90, 5, 60)).toBe(-1);
    expect(go(200, 0, 900)).toBe(0);
    expect(go(60, 90, 60)).toBe(0);
    expect(go(12, 0, 8)).toBe(0);
    // Fast at first, then held still before letting go: he was placing it.
    expect(flicked([{ x: 0, y: 0, at: 0 }, { x: 200, y: 0, at: 80 }, { x: 200, y: 0, at: 400 }])).toBe(0);
  });

  it("lines squares up along the bottom, and skips a place that's taken", () => {
    const table = { width: 400, height: 700 };
    const first = freeTile([], table);
    expect(first).toEqual({ tileX: 0, tileY: (700 - TILE) / 700 });
    expect(freeTile([{ left: 0, top: 700 - TILE }], table).tileX).toBeGreaterThan(0);
    const row = Array.from({ length: 5 }, (_, i) => ({ left: i * (TILE + 6), top: 700 - TILE }));
    expect(freeTile(row, table).tileY).toBeLessThan(first.tileY);
  });

  it("keeps a stretched height and a square's own place", () => {
    const spot = { x: 0.1, y: 0.2, width: 0.9, height: 0.8, tileX: 0.5, tileY: 0.9, small: false };
    expect(readSpots(writeSpots(new Map([["a", spot]]))).get("a")).toEqual(spot);
    expect(toPixels(spot, { width: 400, height: 700 }).tallest).toBe(560);
  });

  it("keeps grouped cards in their drawer until he takes one out", () => {
    const [loose, tucked] = parseCards("````card\nid: a\ntitle: A\n````\n````card\nid: b\ntitle: B\ngroup: 3JS\n````\n");
    expect(spotFor(loose, new Map()).away).toBeUndefined();
    expect(spotFor(tucked, new Map()).away).toBe(true);
    expect(spotFor(tucked, new Map([["b", { x: 0, y: 0, width: 0.5, small: false }]])).away).toBeUndefined();
    const list = listed([{ card: tucked }, { card: loose }]);
    expect(list.loose.map(({ card }) => card.id)).toEqual(["a"]);
    expect(list.drawers.map(([name, inside]) => [name, inside.map(({ card }) => card.id)])).toEqual([["3JS", ["b"]]]);
  });

  it("lets a wide card hang off the left, but its buttons on the right never leave the screen", () => {
    const table = { width: 400, height: 700 }, wide = { x: 0, y: 0, width: 0.94, small: false };
    expect(toPixels({ ...wide, x: -0.5 }, table).left).toBe(-200);
    expect(toPixels({ ...wide, x: 0.6 }, table).left).toBe(24);
    expect(toPixels({ ...wide, x: -3 }, table).left).toBe(SHOWS - 376);
    expect(toPixels({ ...wide, x: 3 }, table).left).toBe(24);
    expect(toPixels({ ...wide, small: true, tileX: -3, tileY: 0 }, table).left).toBe(0);
  });

  it("tidies open cards so none overlap and all stay on the table", () => {
    const table = { width: 400, height: 750 };
    for (let count = 1; count <= 14; count++) {
      const places = tidyPlaces(count, table, 60, 676).map(({ x, y, width, height }) => ({ left: x * 400, top: y * 750, right: (x + width) * 400, bottom: (y + height) * 750 }));
      expect(places).toHaveLength(Math.min(count, 10));
      places.forEach((a, i) => {
        expect(a.left >= 0 && a.right <= 400 && a.top >= 59.9 && a.bottom <= 676.1).toBe(true);
        for (const b of places.slice(i + 1)) expect(a.right <= b.left + 0.1 || b.right <= a.left + 0.1 || a.bottom <= b.top + 0.1 || b.bottom <= a.top + 0.1).toBe(true);
      });
    }
  });

  it("keeps the house off every minus and X, and only starts lower when it has to", () => {
    const table = { width: 375, height: 746 };
    for (const count of [1, 2, 3, 4, 6]) for (let top = 0; top < 690; top += 10) {
      const house = { left: 315, right: 369, top, bottom: top + 54 };
      for (const { x, y, width } of tidyAround(count, table, 746, house)) {
        const right = (x + width) * 375, strip = y * 746;
        expect(house.right > right - 112 && house.left < right && house.bottom > strip && house.top < strip + 58).toBe(false);
      }
    }
    expect(tidyAround(3, table, 746, { left: 315, right: 369, top: 186, bottom: 240 })[0].y * 746).toBeCloseTo(6);
  });

  it("puts cards side by side when the phone is on its side", () => {
    const places = tidyPlaces(3, { width: 780, height: 310 }, 6, 236);
    expect(places).toHaveLength(3);
    expect(new Set(places.map(({ y }) => y)).size).toBe(1);
    expect(places[2].x + places[2].width).toBeLessThanOrEqual(1);
  });
  it("never hides one square under another", () => {
    // Where the two were on his iPhone on Dec 31, 2026: the Load bars square sat right under Art Style.
    const phone = { width: 375, height: 676 };
    const at = (tileX: number, tileY: number) => toPixels({ x: 0, y: 0, width: 0.9, tileX, tileY, small: true }, phone);
    const art = at(0.395, 0.9), others = [art, at(0, 0.9), at(0.197, 0.9)];
    expect(covered(others, at(0.403, 0.897))).toBe(true);
    const free = freeTile(others, phone);
    expect(covered(others, at(free.tileX, free.tileY))).toBe(false);
    expect(covered([art], at(0.592, 0.9))).toBe(false);
    expect(covered([], art)).toBe(false);
  });
});
