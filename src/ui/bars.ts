import { normalizePath, type App, type Plugin } from "obsidian";
import { claudeFolder } from "./phoneMap";

const KEY = "rpg-engine-bars-hidden";
const REPORT = "Workspace/Bars.md";
/** What Obsidian puts on the page while it hides its own buttons during a scroll. */
const HIDDEN = "is-hidden-nav";

/** Obsidian's bottom row. Not part of its public plugin tools, so every piece is checked before it's used. */
interface Bar { hide?: () => void; show?: () => void; isVisible?: unknown }
const barOf = (app: App): Bar | undefined => (app as App & { mobileNavbar?: Bar }).mobileNavbar;

/** Names of what an object can do, never what's in it. */
function names(thing: unknown): string[] {
  const found = new Set<string>();
  for (let at = thing; at && typeof at === "object" && at !== Object.prototype; at = Object.getPrototypeOf(at)) for (const name of Object.getOwnPropertyNames(at)) found.add(name);
  return Array.from(found).filter(name => name !== "constructor").sort();
}

/** A small minus that puts Obsidian's own top and bottom buttons away, and a plus that brings them back. */
export function registerBars(plugin: Plugin): void {
  const { app } = plugin;
  const hidden = () => app.loadLocalStorage(KEY) === "1";

  app.workspace.onLayoutReady(() => {
    const doc = app.workspace.containerEl.ownerDocument, { body } = doc;
    if (!body.classList.contains("is-phone")) return;
    let held = false;
    /** Holds them away, because Obsidian brings them back by itself after a scroll or a page change. */
    const hold = () => {
      const bar = barOf(app);
      try {
        if (hidden()) {
          held = true;
          if (!body.classList.contains(HIDDEN)) body.classList.add(HIDDEN);
          if (bar?.isVisible !== false) bar?.hide?.();
        } else if (held) {
          held = false;
          body.classList.remove(HIDDEN);
          bar?.show?.();
        }
      } catch (error) { console.error("Couldn't change Obsidian's own buttons", error); }
    };

    const report = async (when: string) => {
      const style = doc.defaultView?.getComputedStyle(body), bar = barOf(app);
      const value = (name: string) => style?.getPropertyValue(name).trim() || "not set";
      const path = normalizePath(`${claudeFolder(app)}/${REPORT}`);
      await app.vault.adapter.write(path, [`# BARS`, "", `- ${when}, RPG Engine ${plugin.manifest.version}`, `- Asked to hide: ${hidden() ? "yes" : "no"}`,
        `- On the page: ${Array.from(body.classList).join(", ")}`,
        ...["--native-toolbar-clearance", "--native-header-inset", "--view-bottom-spacing", "--safe-area-inset-top", "--safe-area-inset-bottom"].map(name => `- ${name}: ${value(name)}`),
        `- Bottom row can: ${names(bar).join(", ") || "not found"}`, `- Showing: ${String(bar?.isVisible)}`,
        `- App parts: ${names(app).filter(name => /mobile|native|nav|chrome|toolbar/i.test(name)).join(", ")}`, ""].join("\n"));
    };
    const tell = (when: string) => { report(when).catch((error: unknown) => { console.error("Couldn't write about the bars", error); }); };

    const button = body.createEl("button", { cls: "gemini-helper-bars" });
    const draw = () => {
      const away = hidden();
      button.setText(away ? "+" : "–");
      button.setAttribute("aria-label", away ? "Bring back Obsidian's buttons" : "Put Obsidian's buttons away");
      button.toggleClass("is-away", away);
    };
    button.addEventListener("click", () => {
      app.saveLocalStorage(KEY, hidden() ? null : "1");
      draw();
      hold();
      window.setTimeout(() => { tell(hidden() ? "After the minus" : "After the plus"); }, 2500);
    });
    draw();
    hold();
    tell("At the start");
    plugin.registerInterval(window.setInterval(hold, 1000));
    plugin.registerEvent(app.workspace.on("layout-change", hold));
    plugin.register(() => {
      button.remove();
      if (!held) return;
      body.classList.remove(HIDDEN);
      try { barOf(app)?.show?.(); } catch { /* Obsidian redraws them itself on the next start */ }
    });
  });
}
