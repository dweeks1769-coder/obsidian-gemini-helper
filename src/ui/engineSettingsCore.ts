/**
 * Changes Obsidian's own settings and runs commands that a note asks for, one named switch at a time.
 * No Obsidian imports here, so every rule can be tested against a pretend vault.
 */
export type Value = string | number | boolean | string[];

export interface Request { settings: Record<string, Value>; commands: string[]; reasons: Record<string, string> }

export interface Host {
  getSetting: (key: string) => unknown;
  setSetting: (key: string, value: Value) => void;
  commandName: (id: string) => string | undefined;
  runCommand: (id: string) => boolean;
  /** Saves a full copy of the settings. Nothing is changed unless this works. */
  backUp: () => Promise<string>;
}

export type Row =
  | { kind: "setting"; key: string; status: "change" | "same"; from: Value; to: Value }
  | { kind: "setting"; key: string; status: "blocked"; why: string }
  | { kind: "command"; key: string; status: "run"; name: string }
  | { kind: "command"; key: string; status: "blocked"; why: string };

/** What a setting was before, and what it was changed to. */
export interface Change { key: string; from: Value; to: Value }

const KEY = /^[A-Za-z][A-Za-z0-9]{0,60}$/;
const SECRET = /key$|token|secret|password|passphrase|credential/i;
/** These two are what ask before a note is deleted, and where a deleted note goes. */
const HANDS_OFF = new Set(["promptDelete", "trashOption"]);
const RISKY = /delet|remov|uninstall|reset|clear|eras|trash|prun|purg|wip|forc|overwrit|restor|roll ?back|revert|undo|disconnect|sign.?out|log.?out|encrypt|decrypt|without.?prompt|all files|disabl|restrict|discard|replace all|empty/i;

const isValue = (value: unknown): value is Value => typeof value === "string" || typeof value === "boolean"
  || (typeof value === "number" && Number.isFinite(value))
  || (Array.isArray(value) && value.every(item => typeof item === "string"));
const kindOf = (value: Value) => Array.isArray(value) ? "list" : typeof value;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export function parseRequest(text: string): Request {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Claude wrote this note wrong, so nothing can be applied.");
  }
  if (!isRecord(data)) throw new Error("Claude wrote this note wrong, so nothing can be applied.");
  const extra = Object.keys(data).filter(key => !["settings", "commands", "reasons"].includes(key));
  if (extra.length) throw new Error(`This note asks for something the engine doesn't do: ${extra.join(", ")}`);
  const { settings = {}, commands = [], reasons = {} } = data;
  if (!isRecord(settings) || !Object.values(settings).every(isValue)) throw new Error("The settings in this note aren't written right.");
  if (!Array.isArray(commands) || !commands.every(id => typeof id === "string")) throw new Error("The commands in this note aren't written right.");
  const words = isRecord(reasons) ? Object.fromEntries(Object.entries(reasons).filter(entry => typeof entry[1] === "string")) : {};
  return { settings: settings as Record<string, Value>, commands: commands as string[], reasons: words as Record<string, string> };
}

export function check(request: Request, host: Pick<Host, "getSetting" | "commandName">): Row[] {
  const rows: Row[] = [];
  for (const [key, to] of Object.entries(request.settings)) {
    const blocked = (why: string) => { rows.push({ kind: "setting", key, status: "blocked", why }); };
    if (!KEY.test(key) || SECRET.test(key)) { blocked("not allowed"); continue; }
    if (HANDS_OFF.has(key)) { blocked("never changed, it protects your notes"); continue; }
    const from = host.getSetting(key);
    if (from === undefined || from === null) { blocked("Obsidian doesn't have a setting by this name"); continue; }
    if (!isValue(from) || kindOf(from) !== kindOf(to)) { blocked("the wrong kind of value for this setting"); continue; }
    rows.push({ kind: "setting", key, status: same(from, to) ? "same" : "change", from, to });
  }
  for (const id of request.commands) {
    const name = host.commandName(id);
    if (name === undefined) rows.push({ kind: "command", key: id, status: "blocked", why: "there's no command by this name" });
    else if (RISKY.test(name) || RISKY.test(id)) rows.push({ kind: "command", key: id, status: "blocked", why: "never run from a note" });
    else rows.push({ kind: "command", key: id, status: "run", name });
  }
  return rows;
}

export interface Result { changed: Change[]; ran: string[]; backup: string }

/** Backs up, changes only the named switches, reads each one back, and puts them all back if any fails. */
export async function apply(request: Request, host: Host): Promise<Result> {
  let backup: string;
  try {
    backup = await host.backUp();
  } catch (error) {
    throw new Error(`The backup didn't save, so nothing was changed. ${error instanceof Error ? error.message : String(error)}`);
  }
  // Checked again after the backup, in case something moved while the note was open.
  const rows = check(request, host);
  const changed: Change[] = [];
  try {
    for (const row of rows) {
      if (row.kind !== "setting" || row.status !== "change") continue;
      changed.push({ key: row.key, from: row.from, to: row.to });
      host.setSetting(row.key, row.to);
      if (!same(host.getSetting(row.key), row.to)) throw new Error(`${row.key} didn't take.`);
    }
  } catch (error) {
    const left = putBack(changed, host, true);
    const why = error instanceof Error ? error.message : String(error);
    throw new Error(left.length ? `${why} These couldn't be put back: ${left.join(", ")}. The backup is in ${backup}.` : `${why} Everything was put back.`);
  }
  // Commands come last, once every setting is known to be good.
  const ran: string[] = [];
  for (const row of rows) if (row.kind === "command" && row.status === "run" && host.runCommand(row.key)) ran.push(row.name);
  return { changed, ran, backup };
}

/** Puts settings back, newest first, and returns the ones it left alone. One changed since by hand stays as it is, unless forced. */
export function putBack(changes: Change[], host: Pick<Host, "getSetting" | "setSetting">, force = false): string[] {
  const left: string[] = [];
  for (const { key, from, to } of [...changes].reverse()) {
    const now = host.getSetting(key);
    if (same(now, from)) continue;
    if (!force && !same(now, to)) { left.push(key); continue; }
    try {
      host.setSetting(key, from);
    } catch {
      // Reading it back below says whether it worked.
    }
    if (!same(host.getSetting(key), from)) left.push(key);
  }
  return left;
}

/** Reads a saved undo, and ignores anything that isn't one. */
export function readChanges(raw: unknown): Change[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is Change => isRecord(item) && typeof item.key === "string" && KEY.test(item.key) && isValue(item.from) && isValue(item.to));
}
