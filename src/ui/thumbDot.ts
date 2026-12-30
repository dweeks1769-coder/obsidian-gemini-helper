import type { Plugin } from "obsidian";
import type { Toggle } from "./noteStamp";

const ON_KEY = "rpg-engine-thumb-dot";
const SIZE = 46;
/** The 3D rooms use both thumbs. */
const THUMBS = 2;

/** A ring wherever a thumb touches, for looking at a TV instead of the phone. After he lets go it stays where it was, fainter, so he knows where he is. */
export function registerThumbDot(plugin: Plugin): Toggle & { watch: (doc: Document) => () => void } {
  const { app } = plugin;
  const isOn = () => app.loadLocalStorage(ON_KEY) === "1";
  const clears = new Set<() => void>();

  const watch = (doc: Document) => {
    const rings: HTMLElement[] = [];
    // Styles are set by hand, because a page of its own may not have ours.
    const make = () => {
      const ring = doc.createElement("div");
      ring.className = "gemini-helper-thumb-dot";
      ring.setAttribute("aria-hidden", "true");
      ring.setAttribute("popover", "manual");
      Object.assign(ring.style, {
        position: "fixed", inset: "auto", left: "0", top: "0", width: `${SIZE}px`, height: `${SIZE}px`, margin: "0", padding: "0", boxSizing: "border-box", overflow: "hidden", zIndex: "2147483647",
        border: "4px solid #ffb000", borderRadius: "50%", background: "rgba(255, 176, 0, 0.35)", boxShadow: "0 0 0 2px rgba(0, 0, 0, 0.7)", pointerEvents: "none",
      });
      doc.body.appendChild(ring);
      return ring;
    };
    const clear = () => { for (const ring of rings.splice(0)) ring.remove(); };
    /** The browser's top layer is stacked in the order things joined it, so joining again goes over whatever opened since. */
    const raise = (ring: HTMLElement) => {
      if (typeof ring.showPopover !== "function") return;
      if (ring.matches(":popover-open")) ring.hidePopover();
      ring.showPopover();
    };
    const follow = (event: TouchEvent) => {
      if (!isOn()) return;
      const touches = Array.from(event.touches).slice(0, THUMBS);
      touches.forEach(({ clientX, clientY }, index) => {
        const fresh = !rings[index]?.isConnected;
        const ring = fresh ? rings[index] = make() : rings[index];
        if (fresh || event.type === "touchstart") raise(ring);
        ring.style.transform = `translate(${clientX - SIZE / 2}px, ${clientY - SIZE / 2}px)`;
        ring.style.opacity = "1";
      });
      for (const extra of rings.splice(Math.max(1, touches.length))) extra.remove();
      if (!touches.length && rings[0]) rings[0].style.opacity = "0.45";
    };
    const how = { capture: true, passive: true };
    const types = ["touchstart", "touchmove", "touchend", "touchcancel"] as const;
    // The window hears a touch before anything on the page can keep it to itself.
    const win = doc.defaultView ?? window;
    for (const type of types) win.addEventListener(type, follow, how);
    clears.add(clear);
    return () => {
      for (const type of types) win.removeEventListener(type, follow, how);
      clears.delete(clear);
      clear();
    };
  };
  return { isOn, watch, toggle: () => {
    app.saveLocalStorage(ON_KEY, isOn() ? null : "1");
    if (!isOn()) for (const clear of clears) clear();
  } };
}
