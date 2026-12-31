/** The table: what Claude has put up, and where Darren moved it. No Obsidian here, so every rule can be tested. */
export type Kind = "words" | "note" | "person";
export interface Card { id: string; title: string; kind: Kind; /** The note, for a note card. */ file: string; who: string; move: string; at: { x: number; y: number }; width: number; small: boolean; /** The drawer it waits in on the list of cards, such as 3JS. */ group: string; body: string; source: string }
/**
 * Where one card sits. Everything is a share of the table, so turning the phone keeps things in place.
 * x and y are for the open card. The little square has a place of its own in tileX and tileY, so opening and shrinking go back and forth between the two.
 */
export interface Spot { x: number; y: number; width: number; /** Set once he stretches it. */ height?: number; tileX?: number; tileY?: number; small: boolean; /** Tossed off the table. It waits in the put away list. */ away?: boolean }

export const TILE = 68;
/** An open card takes up half the table at most, so the others still peek out, until he stretches it. */
export const TALLEST = 0.5;
const GAP = 6;
const KINDS: Kind[] = ["words", "note", "person"];
const share = (words: string | undefined, fallback: number) => {
  const number = Number.parseFloat(words ?? "");
  return Number.isFinite(number) ? number / 100 : fallback;
};
const limit = (value: number, low: number, high: number) => Math.max(low, Math.min(Math.max(low, high), value));

/**
 * Reads Claude's note. Each card is a ```card block: plain lines, then an empty line, then the words.
 * A block that isn't closed yet, or has no name, is left out, since a note can be half synced.
 */
export function parseCards(note: string): Card[] {
  const cards: Card[] = [];
  // Four marks around a card, so a question or a picture block can sit inside with its usual three.
  for (const [, source] of note.replace(/\r/g, "").matchAll(/^````card[ \t]*\n([\s\S]*?)\n````[ \t]*$/gm)) {
    const gap = source.search(/\n[ \t]*\n/);
    const head = gap < 0 ? source : source.slice(0, gap);
    const fields = new Map(head.split("\n").map(line => /^(\w+):[ \t]*(.*)$/.exec(line.trim())).filter(found => !!found).map(([, name, value]) => [name.toLowerCase(), value.trim()]));
    const id = fields.get("id") ?? "", kind = (fields.get("kind") || "words") as Kind;
    if (!/^[\w-]+$/.test(id) || !KINDS.includes(kind) || cards.some(card => card.id === id)) continue;
    const [x, y] = (fields.get("at") ?? "").split(",");
    cards.push({
      id, kind, source, title: fields.get("title") || id,
      file: fields.get("file") ?? "", who: fields.get("who") ?? "", move: fields.get("move") ?? "", group: fields.get("group") ?? "",
      at: { x: share(x, 0.03), y: share(y, 0.03 + (cards.length % 6) * 0.07) },
      width: limit(share(fields.get("width"), 0.9), 0.3, 1), small: /^yes$/i.test(fields.get("small") ?? ""),
      body: gap < 0 ? "" : source.slice(gap).trim(),
    });
  }
  return cards;
}

/** Where he left things. Anything odd in the file is skipped, never fatal. */
export function readSpots(text: string): Map<string, Spot> {
  const spots = new Map<string, Spot>();
  let data: unknown;
  try { data = JSON.parse(text); } catch { return spots; }
  if (typeof data !== "object" || data === null) return spots;
  for (const [id, value] of Object.entries(data as Record<string, Partial<Spot> | null>)) {
    const { x, y, width, height, tileX, tileY, small, away } = value ?? {};
    const more = Object.fromEntries(Object.entries({ height, tileX, tileY }).filter(([, number]) => typeof number === "number" && Number.isFinite(number)));
    if ([x, y, width].every(number => typeof number === "number" && Number.isFinite(number))) spots.set(id, { x, y, width, small: small === true, ...more, ...(away === true && { away }) } as Spot);
  }
  return spots;
}

const round = (value: number) => Math.round(value * 1000) / 1000;
/** Easy for Claude to read: one line for each card. Spots for cards that were taken down stay, in case they come back. */
export function writeSpots(spots: Map<string, Spot>): string {
  const lines = Array.from(spots, ([id, { x, y, width, height, tileX, tileY, small, away }]) => `  ${JSON.stringify(id)}: ${JSON.stringify({ x: round(x), y: round(y), width: round(width), ...Object.fromEntries(Object.entries({ height, tileX, tileY }).filter(([, number]) => number !== undefined).map(([name, number]) => [name, round(number as number)])), small, ...(away && { away }) })}`);
  return `{\n${lines.join(",\n")}\n}\n`;
}

/** His spot wins over Claude's. A square saved before squares had a place of their own keeps that place, and opens where Claude dealt it. */
export function spotFor(card: Card, spots: Map<string, Spot>): Spot {
  const kept = spots.get(card.id);
  // A card with a drawer of its own waits in it, so tests and extras don't crowd the table.
  if (!kept) return { ...card.at, width: card.width, small: card.small, ...(card.group && { away: true }) };
  return kept.small && kept.tileX === undefined ? { ...kept, ...card.at, tileX: kept.x, tileY: kept.y } : kept;
}

export interface Table { width: number; height: number }

/** An open card can hang off the left, as long as this much of it still shows: its minus, its X and some strip to grab. It never goes past the right, where those buttons are. */
export const SHOWS = 160;
/** This much of an open card stays above the bottom, so there's a strip to grab and a corner to pull. */
export const ABOVE = 150;

/** Shares turned into pixels, always with enough of the card on the table to grab again. */
export function toPixels(spot: Spot, table: Table): { left: number; top: number; width: number; tallest: number } {
  const width = spot.small ? TILE : Math.round(limit(spot.width, 0.3, 1) * table.width);
  const [x, y] = spot.small ? [spot.tileX ?? spot.x, spot.tileY ?? spot.y] : [spot.x, spot.y];
  return {
    left: Math.round(spot.small ? limit(x * table.width, 0, table.width - width) : limit(x * table.width, Math.min(0, SHOWS - width), table.width - width)),
    top: Math.round(limit(y * table.height, 0, table.height - (spot.small ? TILE : ABOVE))),
    width,
    tallest: Math.round(limit(spot.height ?? TALLEST, 0.15, 1) * table.height),
  };
}

/** The list of cards: the loose ones first, then each drawer with what's in it. */
export function listed<T extends { card: Card }>(cards: T[]): { loose: T[]; drawers: [string, T[]][] } {
  const drawers = new Map<string, T[]>();
  for (const one of cards) if (one.card.group) drawers.set(one.card.group, [...drawers.get(one.card.group) ?? [], one]);
  return { loose: cards.filter(({ card }) => !card.group), drawers: Array.from(drawers) };
}

/** True when a square put here would cover another one, or be hidden by it. Two that only touch are fine. */
export function covered(taken: { left: number; top: number }[], { left, top }: { left: number; top: number }): boolean {
  return taken.some(tile => Math.abs(tile.left - left) < TILE / 2 && Math.abs(tile.top - top) < TILE / 2);
}

/** The first free place for a square: along the bottom from the left, then the row above. */
export function freeTile(taken: { left: number; top: number }[], table: Table): { tileX: number; tileY: number } {
  const step = TILE + GAP, across = Math.max(1, Math.floor((table.width + GAP) / step));
  for (let i = 0; i < 200; i++) {
    const left = (i % across) * step, top = table.height - TILE - Math.floor(i / across) * step;
    if (top < 0) break;
    if (!taken.some(tile => Math.abs(tile.left - left) < TILE && Math.abs(tile.top - top) < TILE)) return { tileX: left / table.width, tileY: top / table.height };
  }
  return { tileX: 0, tileY: (table.height - TILE) / table.height };
}

/** Shorter than this and a card has no room for its words. */
const SHORTEST = 116;

/** Places for open cards so none of them overlap, between two heights on the table: one under the other, or two across once there are more than three. A phone on its side has room for three across. Fewer places than cards means the rest don't fit. */
export function tidyPlaces(count: number, table: Table, from: number, to: number): { x: number; y: number; width: number; height: number }[] {
  const across = table.width > table.height ? Math.max(1, Math.min(3, count)) : count > 3 ? 2 : 1;
  const rows = Math.max(1, Math.min(Math.ceil(count / across), Math.floor((to - from + GAP) / (SHORTEST + GAP))));
  const tall = (to - from - GAP * (rows - 1)) / rows, wide = (table.width - GAP * (across + 1)) / across;
  return Array.from({ length: Math.min(count, rows * across) }, (_, i) => ({
    x: (GAP + (i % across) * (wide + GAP)) / table.width, y: (from + Math.floor(i / across) * (tall + GAP)) / table.height,
    width: wide / table.width, height: tall / table.height,
  }));
}

/** The strip on top of a card, and the minus and X at its right end. */
const STRIP = 58, BUTTONS = 112;
export interface Box { left: number; top: number; right: number; bottom: number }

/** Tidy places that use the whole table. The house may float over a card's words, but never over a minus or an X, so the cards shift a little when it would. */
export function tidyAround(count: number, table: Table, to: number, house?: Box): ReturnType<typeof tidyPlaces> {
  const covered = (places: ReturnType<typeof tidyPlaces>) => !!house && places.some(({ x, y, width }) => {
    const right = (x + width) * table.width, top = y * table.height;
    return house.right > right - BUTTONS && house.left < right && house.bottom > top && house.top < top + STRIP;
  });
  const most = tidyPlaces(count, table, GAP, to).length;
  // Gives up as little room as it can, off the top or the bottom.
  for (let less = 0; less < table.height / 3; less += GAP) for (let above = 0; above <= less; above += GAP) {
    const places = tidyPlaces(count, table, GAP + above, to - (less - above));
    if (places.length === most && !covered(places)) return places;
  }
  return tidyPlaces(count, table, GAP, to);
}

/** Where a finger was, and when, in milliseconds. */
export interface Step { x: number; y: number; at: number }
/** A quick sideways flick, judged on the last tenth of a second: -1 for left, 1 for right, 0 for anything slower or more up and down. */
export function flicked(trail: Step[]): -1 | 0 | 1 {
  const last = trail[trail.length - 1];
  const first = trail.find(({ at }) => last.at - at <= 100);
  if (!first || last.at <= first.at) return 0;
  const dx = last.x - first.x, dy = last.y - first.y;
  if (Math.abs(dx) < 35 || Math.abs(dx) < Math.abs(dy) * 1.5 || Math.abs(dx) / (last.at - first.at) < 0.7) return 0;
  return dx < 0 ? -1 : 1;
}
