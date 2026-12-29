import { MarkdownRenderChild, normalizePath, Notice, type App, type Plugin } from "obsidian";
import { apply, check, parseRequest, putBack, readChanges, type Host, type Request, type Row, type Value } from "./engineSettingsCore";
import { tapTwice } from "./tapTwice";

export const UNDO_KEY = "gemini-helper-engine-settings-undo";
const BACKUPS = "Settings Backups";
/** Obsidian's own two settings files. Plugin settings, where keys live, are never opened. */
const FILES = ["app.json", "appearance.json"];

interface NamedCommand { id: string; name: string }
interface Internals {
  vault: { getConfig?: (key: string) => unknown; setConfig?: (key: string, value: Value) => void };
  commands?: { commands?: Record<string, NamedCommand>; executeCommandById?: (id: string) => boolean };
}

const two = (value: number) => String(value).padStart(2, "0");
const stamp = (at: Date) => `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}`;

/** Saves both settings files and the list of commands next to the note, where Claude can read them. */
async function backUp(app: App, folder: string): Promise<string> {
  const { adapter, configDir } = app.vault;
  const files: Record<string, unknown> = {};
  for (const name of FILES) {
    const path = `${configDir}/${name}`;
    if (await adapter.exists(path)) files[name] = JSON.parse(await adapter.read(path));
  }
  const { commands } = app as unknown as Internals;
  const names = Object.values(commands?.commands ?? {}).map(({ id, name }) => [id, name]);
  const home = normalizePath(folder && folder !== "/" ? `${folder}/${BACKUPS}` : BACKUPS);
  if (!await adapter.exists(home)) await app.vault.createFolder(home);
  const path = `${home}/Settings ${stamp(new Date())}.json`;
  const text = JSON.stringify({ files, commands: names }, null, 2);
  await app.vault.create(path, text);
  if (await adapter.read(path) !== text) throw new Error("The copy didn't match.");
  return path;
}

export function hostFor(app: App, folder: string): Host {
  const { vault, commands } = app as unknown as Internals;
  if (typeof vault.getConfig !== "function" || typeof vault.setConfig !== "function") {
    throw new Error("This version of Obsidian doesn't let the engine reach its settings. Tell Claude.");
  }
  return {
    getSetting: key => vault.getConfig?.(key),
    setSetting: (key, value) => { vault.setConfig?.(key, value); },
    commandName: id => commands?.commands?.[id]?.name,
    runCommand: id => commands?.executeCommandById?.(id) ?? false,
    backUp: () => backUp(app, folder),
  };
}

const show = (value: Value) => typeof value === "boolean" ? (value ? "on" : "off") : Array.isArray(value) ? value.join(", ") || "empty" : String(value);

export function describe(row: Row): string {
  if (row.status === "blocked") return `Skipped: ${row.key} (${row.why})`;
  if (row.kind === "command") return `Run: ${row.name}`;
  return row.status === "same" ? `Already set: ${row.key} is ${show(row.to)}` : `Change: ${row.key} from ${show(row.from)} to ${show(row.to)}`;
}

/** Shows an "engine-settings" block in a note as a plain list, with one Apply button and an Undo. */
export function registerEngineSettings(plugin: Plugin): void {
  const { app } = plugin;
  let busy = false;
  plugin.registerMarkdownCodeBlockProcessor("engine-settings", (source, el, ctx) => {
    ctx.addChild(new MarkdownRenderChild(el));
    const folder = ctx.sourcePath.split("/").slice(0, -1).join("/");
    const say = (text: string) => { new Notice(text, 10_000); };

    const draw = (message = "") => {
      el.empty();
      const box = el.createDiv({ cls: "gemini-helper-engine-settings" });
      let request: Request, host: Host, rows: Row[];
      try {
        request = parseRequest(source);
        host = hostFor(app, folder);
        rows = check(request, host);
      } catch (error) {
        box.createEl("p", { text: error instanceof Error ? error.message : String(error) });
        return;
      }
      const list = box.createEl("ul");
      for (const row of rows) {
        const reason = request.reasons[row.key];
        list.createEl("li", { text: reason ? `${describe(row)}. ${reason}` : describe(row) });
      }
      const ready = rows.filter(row => row.status === "change" || row.status === "run").length;
      const press = (text: string, action: () => void | Promise<string | void>, twice = false) => {
        const button = box.createEl("button", { text });
        const tapped = () => {
          if (busy) return;
          busy = true;
          button.disabled = true;
          Promise.resolve().then(action)
            .catch((error: unknown) => error instanceof Error ? error.message : String(error))
            .then(result => { busy = false; if (result) say(result); draw(result ?? ""); });
        };
        if (twice) tapTwice(button, tapped);
        else button.addEventListener("click", tapped);
      };
      if (ready) press(`Apply ${ready} ${ready === 1 ? "change" : "changes"}`, async () => {
        const { changed, ran, backup } = await apply(request, host);
        // An apply that only ran commands must not throw away the last undo.
        if (changed.length) app.saveLocalStorage(UNDO_KEY, changed);
        return `Done. Settings changed: ${changed.length}. Commands run: ${ran.length}. Backup saved in ${backup}`;
      });
      const undo = readChanges(app.loadLocalStorage(UNDO_KEY));
      if (undo.length) press("Undo the last settings change", () => {
        const left = putBack(undo, host);
        app.saveLocalStorage(UNDO_KEY, null);
        return Promise.resolve(left.length ? `Put back, except these, which changed since: ${left.join(", ")}` : "Put back the way it was.");
      }, true);
      if (message) box.createEl("p", { text: message });
    };
    draw();
  });
}
