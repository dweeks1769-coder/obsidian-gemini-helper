import { type App, type Plugin } from "obsidian";
import { findSyncCommands, openDocuments } from "./homeButton";

const CHECKED_KEY = "gemini-helper-last-auto-update";
const WAIT_HOURS = 3;

/** True when enough time has gone by since the last look. A clock that jumped backward counts as time to look. */
export function dueForUpdate(last: unknown, now: number, hours = WAIT_HOURS): boolean {
  return typeof last !== "number" || last > now || now - last >= hours * 3_600_000;
}

/** Asks BRAT for a new version of this plugin when Obsidian opens or comes back. Other plugins are left alone. */
export function registerAutoUpdate(plugin: Plugin): void {
  const { app } = plugin;
  const { commands } = app as App & {
    commands?: { commands?: Record<string, { id: string; name: string }>; executeCommandById?: (id: string) => boolean };
  };
  const check = () => {
    const doc = app.workspace.containerEl.ownerDocument;
    if (doc.visibilityState !== "visible" || !dueForUpdate(app.loadLocalStorage(CHECKED_KEY), Date.now())) return;
    // An update restarts the plugin, which would drop a voice call.
    if (Array.from(openDocuments(app)).some(page => page.querySelector(".gemini-helper-live-actions"))) return;
    const { update } = findSyncCommands(Object.values(commands?.commands ?? {}));
    if (!update) return;
    app.saveLocalStorage(CHECKED_KEY, Date.now());
    commands?.executeCommandById?.(update);
  };
  app.workspace.onLayoutReady(() => {
    // Gives BRAT time to load first.
    const timer = window.setTimeout(check, 10_000);
    plugin.register(() => { window.clearTimeout(timer); });
    plugin.registerDomEvent(app.workspace.containerEl.ownerDocument, "visibilitychange", check);
  });
}
