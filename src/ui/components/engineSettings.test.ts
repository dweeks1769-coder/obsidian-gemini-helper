import { describe, expect, it } from "vitest";
import { apply, check, parseRequest, putBack, readChanges, type Host, type Value } from "../engineSettingsCore";

/** A pretend vault with real-looking settings. */
function pretend(over: Partial<Host> = {}) {
  const settings: Record<string, unknown> = {
    alwaysUpdateLinks: false, showLineNumber: false, baseFontSize: 16, promptDelete: true, trashOption: "local", userIgnoreFilters: ["Old"], odd: { a: 1 },
  };
  const names: Record<string, string> = {
    "fallout:sync-and-update": "RPG Engine: Sync and update", "app:delete-file": "Delete current file", "janitor:scan-noprompt": "Janitor: Scan files (without prompt)",
    "linter:lint-all-files": "Linter: Lint all files in the vault", "app:reload": "Reload app without saving",
  };
  const log: string[] = [];
  const host: Host = {
    getSetting: key => settings[key],
    setSetting: (key, value) => { log.push(`set ${key}`); settings[key] = value; },
    commandName: id => names[id],
    runCommand: id => { log.push(`run ${id}`); return true; },
    backUp: () => { log.push("backup"); return Promise.resolve("Settings Backups/x.json"); },
    ...over,
  };
  return { settings, log, host };
}
const ask = (settings: Record<string, Value>, commands: string[] = []) => parseRequest(JSON.stringify({ settings, commands }));

describe("engine settings", () => {
  it("backs up first, changes only the named switch, and runs commands last", async () => {
    const { settings, log, host } = pretend();
    const before = { ...settings };
    const result = await apply(ask({ alwaysUpdateLinks: true }, ["fallout:sync-and-update"]), host);
    expect(log).toEqual(["backup", "set alwaysUpdateLinks", "run fallout:sync-and-update"]);
    expect(settings).toEqual({ ...before, alwaysUpdateLinks: true });
    expect(result.changed).toEqual([{ key: "alwaysUpdateLinks", from: false, to: true }]);
  });
  it("changes nothing when the backup fails", async () => {
    const { settings, log, host } = pretend({ backUp: () => Promise.reject(new Error("disk full")) });
    const before = { ...settings };
    await expect(apply(ask({ alwaysUpdateLinks: true }, ["fallout:sync-and-update"]), host)).rejects.toThrow("nothing was changed");
    expect(settings).toEqual(before);
    expect(log).toEqual([]);
  });
  it("puts everything back, and runs no command, when one setting won't take", async () => {
    const { settings, log, host } = pretend();
    const before = { ...settings };
    const set = host.setSetting;
    host.setSetting = (key, value) => { if (key !== "baseFontSize") set(key, value); };
    await expect(apply(ask({ alwaysUpdateLinks: true, baseFontSize: 20 }, ["fallout:sync-and-update"]), host)).rejects.toThrow("Everything was put back");
    expect(settings).toEqual(before);
    expect(log.some(line => line.startsWith("run"))).toBe(false);
  });
  it("undoes a change, but leaves one he changed by hand since", async () => {
    const { settings, host } = pretend();
    const { changed } = await apply(ask({ alwaysUpdateLinks: true, baseFontSize: 20 }), host);
    settings.baseFontSize = 18;
    expect(putBack(readChanges(JSON.parse(JSON.stringify(changed))), host)).toEqual(["baseFontSize"]);
    expect(settings.alwaysUpdateLinks).toBe(false);
    expect(settings.baseFontSize).toBe(18);
  });
  it("blocks unknown names, wrong kinds, secrets and the delete protection", () => {
    const { host } = pretend();
    const rows = check(ask({ madeUp: true, baseFontSize: "big", googleApiKey: "x", promptDelete: false, trashOption: "none", odd: "x", "a.b": true }), host);
    expect(rows.map(row => row.status)).toEqual(Array(7).fill("blocked"));
  });
  it("blocks commands that delete, clear or touch every file", () => {
    const { host } = pretend();
    const rows = check(ask({}, ["app:delete-file", "janitor:scan-noprompt", "linter:lint-all-files", "not:real"]), host);
    expect(rows.map(row => row.status)).toEqual(Array(4).fill("blocked"));
  });
  it("leaves a setting alone when it's already right", async () => {
    const { log, host } = pretend();
    const result = await apply(ask({ baseFontSize: 16, userIgnoreFilters: ["Old"] }), host);
    expect(result.changed).toEqual([]);
    expect(log).toEqual(["backup"]);
  });
  it("refuses a badly written note", () => {
    for (const bad of ["", "[]", "{", '{"plugins":{}}', '{"settings":{"a":{"b":1}}}', '{"settings":{"a":null}}', '{"commands":"x"}']) expect(() => parseRequest(bad)).toThrow();
  });
});
