import { normalizePath, TFile, type Plugin } from "obsidian";
import { openDocuments } from "./homeButton";
import { claudeFolder } from "./phoneMap";
import { updateSelf } from "./selfUpdate";
import { parseEngine } from "./wantedUpdate";

const CHECKED_KEY = "gemini-helper-last-auto-update";
const WAIT_HOURS = 3;

/** True when enough time has gone by since the last look. A clock that jumped backward counts as time to look. */
export function dueForUpdate(last: unknown, now: number, hours = WAIT_HOURS): boolean {
  return typeof last !== "number" || last > now || now - last >= hours * 3_600_000;
}

/** Looks for a new version of this plugin when Obsidian opens or comes back. Other plugins are left alone. */
export function registerAutoUpdate(plugin: Plugin): void {
  const { app } = plugin;
  const check = async () => {
    const doc = app.workspace.containerEl.ownerDocument;
    if (doc.visibilityState !== "visible" || !dueForUpdate(app.loadLocalStorage(CHECKED_KEY), Date.now())) return;
    // An update restarts the plugin, which would drop a voice call.
    if (Array.from(openDocuments(app)).some(page => page.querySelector(".gemini-helper-live-actions"))) return;
    // Claude's note says which version is ready. When it does, only that note starts an update, so one that's held back stays held back.
    const note = app.vault.getAbstractFileByPath(normalizePath(`${claudeFolder(app)}/Apply List.md`));
    if (note instanceof TFile && parseEngine(await app.vault.cachedRead(note))) return;
    app.saveLocalStorage(CHECKED_KEY, Date.now());
    // Quiet when it can't: the next look is only a few hours away, and Sync and update says why.
    updateSelf(plugin).catch((error: unknown) => { console.error("Couldn't look for an update", error); });
  };
  const look = () => { check().catch((error: unknown) => { console.error("Couldn't look for an update", error); }); };
  app.workspace.onLayoutReady(() => {
    // Lets Obsidian finish opening first.
    const timer = window.setTimeout(look, 10_000);
    plugin.register(() => { window.clearTimeout(timer); });
    plugin.registerDomEvent(app.workspace.containerEl.ownerDocument, "visibilitychange", look);
  });
}
