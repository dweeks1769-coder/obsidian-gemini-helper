import { Platform, type Plugin } from "obsidian";

/** Keeps pop-ups clear of the phone's keyboard: tells the styles how much screen is showing, and brings a covered text box into view. */
export function registerScreenFit(plugin: Plugin): void {
  if (!Platform.isMobile) return;
  const doc = plugin.app.workspace.containerEl.ownerDocument;
  const win = doc.defaultView ?? window;
  const view = win.visualViewport;
  const showing = () => Math.min(view?.height ?? win.innerHeight, win.innerHeight);
  const measure = () => {
    // Zoomed in, the number describes the zoom and not the keyboard.
    if (view && view.scale > 1.01) return;
    doc.body.style.setProperty("--gemini-helper-visible-height", `${Math.round(showing())}px`);
  };
  measure();
  if (view) {
    view.addEventListener("resize", measure);
    plugin.register(() => { view.removeEventListener("resize", measure); });
  }
  plugin.registerDomEvent(win, "resize", measure);
  plugin.register(() => { doc.body.style.removeProperty("--gemini-helper-visible-height"); });

  plugin.registerDomEvent(doc, "focusin", event => {
    const field = event.target as HTMLElement;
    if (!field.matches?.("input, textarea") || !field.closest(".modal")) return;
    // Once, after the keyboard is up. Doing it over and over would make the screen jump.
    win.setTimeout(() => {
      if (doc.activeElement !== field) return;
      const { top, bottom } = field.getBoundingClientRect();
      if (bottom > showing() - 8 || top < 0) field.scrollIntoView({ block: "center" });
    }, 450);
  });
}
