import { normalizePath, type App, type Plugin } from "obsidian";
import { claudeFolder } from "./phoneMap";

const KEY = "rpg-engine-bars-hidden";
const REPORT = "Workspace/Bars.md";
/** Left alone this long, the button goes faint, the way the iPhone's own floating button does (Darren, Dec 30, 2026: "Can that fade out too?"). */
const FADE_MS = 4000;
/** What Obsidian puts on the page while its own buttons are hidden, as they are during a scroll. */
const HIDDEN = "is-hidden-nav";

/** Obsidian's bottom row. Not part of its public plugin tools, so every piece is checked before it's used. */
interface Bar { hideNavigation?: () => void; restoreNavigation?: () => void; isVisible?: unknown; /** While this is on, Obsidian leaves its buttons alone during a scroll. */ isHeld?: boolean }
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
          // Without this they come back on every scroll up (Darren, Dec 30, 2026: "every time I scroll down, those icons come back up").
          if (bar && "isHeld" in bar) bar.isHeld = true;
          if (body.classList.contains(HIDDEN)) return;
          // Obsidian's own way, seen in the report from his phone. It takes the top and the bottom away together.
          if (bar?.hideNavigation) bar.hideNavigation();
          else body.classList.add(HIDDEN);
        } else if (held) {
          held = false;
          if (bar && "isHeld" in bar) bar.isHeld = false;
          if (bar?.restoreNavigation) bar.restoreNavigation();
          body.classList.remove(HIDDEN);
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
        `- Bottom row can: ${names(bar).join(", ") || "not found"}`, `- Showing: ${String(bar?.isVisible)}`, `- Hidden the way a scroll does it: ${body.classList.contains(HIDDEN) ? "yes" : "no"}`,
        // How Obsidian does it, so the next fix isn't a guess.
        ...(["hideNavigation", "restoreNavigation", "holdNavigation", "isHeld", "onScroll"] as const).map(name => `- ${name}: \`${String((bar as Record<string, unknown> | undefined)?.[name]).replace(/`/g, "'").slice(0, 600)}\``),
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
    let fading = 0;
    const wake = () => {
      window.clearTimeout(fading);
      button.removeClass("is-faint");
      fading = window.setTimeout(() => { button.addClass("is-faint"); }, FADE_MS);
    };
    button.addEventListener("pointerdown", wake);
    button.addEventListener("click", () => {
      wake();
      app.saveLocalStorage(KEY, hidden() ? null : "1");
      draw();
      hold();
      window.setTimeout(() => { tell(hidden() ? "After the minus" : "After the plus"); }, 2500);
    });
    draw();
    wake();
    hold();
    tell("At the start");
    plugin.registerInterval(window.setInterval(hold, 1000));
    plugin.registerEvent(app.workspace.on("layout-change", hold));
    plugin.register(() => {
      window.clearTimeout(fading);
      button.remove();
      if (!held) return;
      try {
        const bar = barOf(app);
        if (bar && "isHeld" in bar) bar.isHeld = false;
        bar?.restoreNavigation?.();
      } catch { /* Obsidian redraws them itself on the next start */ }
      body.classList.remove(HIDDEN);
    });
  });
}
