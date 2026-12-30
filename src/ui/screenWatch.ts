import type { Plugin } from "obsidian";
import { dueForScreen } from "./screenWatchCore";
import { sendScreen } from "./sendPicture";

/** What makes one screen different from another: the note or page, a window over it, its title, its buttons, an open menu, and the house's buttons. */
const PARTS = [".modal-title", ".vertical-tab-nav-item.is-active", ".modal h2", ".modal button", ".menu-item-title"].join(",");

function screenNow(plugin: Plugin, doc: Document): string {
  const { workspace } = plugin.app;
  const page = workspace.getMostRecentLeaf()?.view.getViewType() ?? "";
  const open = Array.from(doc.querySelectorAll(PARTS), part => part.textContent ?? "").join("|").slice(0, 400);
  const sides = [workspace.leftSplit, workspace.rightSplit].map(side => side.collapsed ? "0" : "1").join("");
  // The house's own buttons and the camera's two choices, opened up or put away (Darren, Dec 30, 2026).
  const house = String(doc.querySelectorAll(".gemini-helper-home-stack.is-open,.gemini-helper-home-choices.is-open").length);
  return [page, workspace.getActiveFile()?.path ?? "", sides, house, open].join("\n");
}

/** Sends Claude a picture each time Darren moves to a new screen, without him asking (Darren, Dec 30, 2026). No banner. */
export function registerScreenWatch(plugin: Plugin, sync: () => boolean): { set: (on: boolean) => void } {
  let on = false, screen = "", taken = "", since = 0, lastTaken = 0;
  plugin.app.workspace.onLayoutReady(() => {
    plugin.registerInterval(window.setInterval(() => {
      if (!on) return;
      const doc = activeDocument, now = Date.now(), current = screenNow(plugin, doc);
      if (current !== screen) { screen = current; since = now; }
      if (!dueForScreen({ screen, taken, since, lastTaken, now, visible: doc.visibilityState === "visible" })) return;
      // When another picture is being taken, this one waits its turn.
      if (!sendScreen(plugin.app, doc, sync)) return;
      taken = screen;
      lastTaken = now;
    }, 500));
  });
  return { set: value => { on = value; } };
}
