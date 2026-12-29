/** The table: what Claude has put up, and where Darren moved it. No Obsidian here, so every rule can be tested. */
export type Kind = "words" | "note" | "person";
export interface Card { id: string; title: string; kind: Kind; /** The note, for a note card. */ file: string; who: string; move: string; at: { x: number; y: number }; width: number; small: boolean; body: string; source: string }
/** Where one card sits. x, y and width are shares of the table, so turning the phone keeps things in place. */
export interface Spot { x: number; y: number; width: number; small: boolean; /** Tossed off the table. It waits in the put away list. */ away?: boolean }

export const TILE = 84;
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
      file: fields.get("file") ?? "", who: fields.get("who") ?? "", move: fields.get("move") ?? "",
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
    const { x, y, width, small, away } = value ?? {};
    if ([x, y, width].every(number => typeof number === "number" && Number.isFinite(number))) spots.set(id, { x, y, width, small: small === true, ...(away === true && { away }) } as Spot);
  }
  return spots;
}

const round = (value: number) => Math.round(value * 1000) / 1000;
/** Easy for Claude to read: one line for each card. Spots for cards that were taken down stay, in case they come back. */
export function writeSpots(spots: Map<string, Spot>): string {
  const lines = Array.from(spots, ([id, { x, y, width, small, away }]) => `  ${JSON.stringify(id)}: ${JSON.stringify({ x: round(x), y: round(y), width: round(width), small, ...(away && { away }) })}`);
  return `{\n${lines.join(",\n")}\n}\n`;
}

/** His spot wins over Claude's. */
export const spotFor = (card: Card, spots: Map<string, Spot>): Spot => spots.get(card.id) ?? { ...card.at, width: card.width, small: card.small };

/** Shares turned into pixels, always with enough of the card on the table to grab again. */
export function toPixels(spot: Spot, table: { width: number; height: number }): { left: number; top: number; width: number } {
  const width = spot.small ? TILE : Math.round(limit(spot.width, 0.3, 1) * table.width);
  return {
    left: Math.round(limit(spot.x * table.width, 0, table.width - width)),
    top: Math.round(limit(spot.y * table.height, 0, table.height - (spot.small ? TILE : 90))),
    width,
  };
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
