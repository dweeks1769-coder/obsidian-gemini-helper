import { type Plugin } from "obsidian";
import { openDocuments } from "./homeButton";
import { updateSelf } from "./selfUpdate";

const CHECKED_KEY = "gemini-helper-last-auto-update";
const WAIT_HOURS = 3;

/** True when enough time has gone by since the last look. A clock that jumped backward counts as time to look. */
export function dueForUpdate(last: unknown, now: number, hours = WAIT_HOURS): boolean {
  return typeof last !== "number" || last > now || now - last >= hours * 3_600_000;
}

/** Looks for a new version of this plugin when Obsidian opens or comes back. Other plugins are left alone. */
export function registerAutoUpdate(plugin: Plugin): void {
  const { app } = plugin;
  const check = () => {
    const doc = app.workspace.containerEl.ownerDocument;
    if (doc.visibilityState !== "visible" || !dueForUpdate(app.loadLocalStorage(CHECKED_KEY), Date.now())) return;
    // An update restarts the plugin, which would drop a voice call.
    if (Array.from(openDocuments(app)).some(page => page.querySelector(".gemini-helper-live-actions"))) return;
    app.saveLocalStorage(CHECKED_KEY, Date.now());
    // Quiet when it can't: the next look is only a few hours away, and Sync and update says why.
    updateSelf(plugin).catch((error: unknown) => { console.error("Couldn't look for an update", error); });
  };
  app.workspace.onLayoutReady(() => {
    // Lets Obsidian finish opening first.
    const timer = window.setTimeout(check, 10_000);
    plugin.register(() => { window.clearTimeout(timer); });
    plugin.registerDomEvent(app.workspace.containerEl.ownerDocument, "visibilitychange", check);
  });
}
