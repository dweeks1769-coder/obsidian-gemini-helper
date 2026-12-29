/** Moves files a job names into Archive or Junk, or back out. Nothing here can delete or write over anything. */
export interface Move { from: string; to: string }

export interface Files {
  exists: (path: string) => boolean;
  /** Paths that never move: Claude's folder and the front page. */
  keep: string[];
}

const PLACE = /^(archive|junk)\/./i;
const plain = (path: string) => path !== "" && path === path.trim() && !path.includes("\\")
  && path.split("/").every(part => part !== "" && !part.startsWith("."));

export function parseMoves(value: unknown): Move[] {
  if (value === undefined) return [];
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("The moves in this list aren't written right.");
  return Object.entries(value).map(([from, to]) => {
    if (typeof to !== "string") throw new Error("The moves in this list aren't written right.");
    return { from, to };
  });
}

/** Why a move can't happen, or nothing when it's fine. */
export function blocked({ from, to }: Move, { exists, keep }: Files): string | undefined {
  if (!plain(from) || !plain(to)) return "not a plain file path";
  if (!PLACE.test(from) && !PLACE.test(to)) return "files only move into Archive or Junk, or back out";
  const inside = (path: string, parent: string) => path.toLowerCase() === parent.toLowerCase() || path.toLowerCase().startsWith(`${parent.toLowerCase()}/`);
  if (keep.some(path => inside(from, path) || inside(path, from) || inside(to, path))) return "never moved";
  if (!exists(from)) return "it isn't there";
  if (exists(to)) return "something is already there";
  return undefined;
}

/** Reads the last tidy-up, and ignores anything that isn't one. */
export function readMoves(raw: unknown): Move[] {
  return Array.isArray(raw) ? raw.filter((item): item is Move => typeof item === "object" && item !== null
    && typeof (item as Move).from === "string" && typeof (item as Move).to === "string") : [];
}

/** Checks everything first, then moves one at a time. If one fails, the ones before it go back. */
export async function moveAll(moves: Move[], files: Files, move: (from: string, to: string) => Promise<void>): Promise<void> {
  const problems = moves.flatMap(item => { const why = blocked(item, files); return why ? [`${item.from}: ${why}`] : []; });
  const targets = new Set(moves.map(({ to }) => to.toLowerCase()));
  if (targets.size !== moves.length) problems.push("two files would land in the same place");
  if (problems.length) throw new Error(`Nothing was moved. ${problems.join("; ")}`);
  const done: Move[] = [];
  try {
    for (const item of moves) {
      await move(item.from, item.to);
      done.push(item);
    }
  } catch (error) {
    const stuck: string[] = [];
    for (const { from, to } of done.reverse()) await move(to, from).catch(() => { stuck.push(to); });
    const why = error instanceof Error ? error.message : String(error);
    throw new Error(stuck.length ? `${why} These couldn't be put back: ${stuck.join(", ")}` : `${why} Everything was put back.`);
  }
}
