import { Notice, type App } from "obsidian";
import { isNewer } from "./selfUpdate";
import { phoneFiles, PROBE } from "./vaultCopy";
import { changedSince, freshMarks, programs, pushTo } from "./vaultPushCore";
import { besideThis } from "./vaultSaveCore";

const KEY = "rpg-engine-tweaker-marks";
let busy = false;

/** Brings the Tweaker up to date from this vault, then opens it. If the update can't finish, it says so and opens it anyway. */
export async function updateThenOpen(app: App, folder: string, open: () => void): Promise<void> {
  if (busy) return;
  busy = true;
  const notice = new Notice("Bringing the Tweaker up to date...", 0);
  try {
    const { adapter, configDir } = app.vault;
    const { phone, full } = phoneFiles(app);
    const place = besideThis(full, PROBE, folder);
    const marks = freshMarks(app.loadLocalStorage(KEY)), began = Date.now();
    const now = new Date(began), day = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()} ${now.getHours()}.${String(now.getMinutes()).padStart(2, "0")}`;
    const tools: string[] = [];
    const version = async (read: () => Promise<ArrayBuffer>): Promise<string> => {
      try { return String((JSON.parse(new TextDecoder().decode(await read())) as { version?: unknown }).version); } catch { return ""; }
    };
    const ahead = new Map<string, boolean>();
    for (const path of programs(configDir, (await adapter.list(`${configDir}/plugins`)).folders)) {
      // A plugin the Tweaker doesn't have stays out of it.
      const home = path.slice(0, path.lastIndexOf("/")), manifest = `${home}/manifest.json`;
      if (!await adapter.exists(path) || !await phone.exists(`${place}/${home}`)) continue;
      // A newer test build that came in the Tweaker's own door stays there.
      if (!ahead.has(home)) ahead.set(home, isNewer(await version(() => phone.readBinary(`${place}/${manifest}`)), await version(() => adapter.readBinary(manifest))));
      if (!ahead.get(home)) tools.push(path);
    }
    const notes = changedSince(app.vault.getFiles().map(({ path, stat }) => ({ path, mtime: stat.mtime })), marks.at);
    await pushTo(phone, place, path => adapter.readBinary(path), notes, tools, marks, day);
    app.saveLocalStorage(KEY, { at: began, wrote: marks.wrote });
  } catch (error) {
    new Notice(`The Tweaker didn't get all the way up to date. ${error instanceof Error ? error.message : String(error)}`, 10_000);
  } finally {
    busy = false;
    notice.hide();
  }
  open();
}
