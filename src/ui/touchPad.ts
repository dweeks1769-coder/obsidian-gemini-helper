import { Notice, type Plugin } from "obsidian";
import type { Toggle } from "./noteStamp";

const SIZE = 46;
/** How much further the cursor goes than the thumb, so one slide crosses a good part of the screen. */
const REACH = 1.8;
/** A tap may wobble this much and last this long. Anything more is a slide or a rest, and presses nothing. */
const WOBBLE = 10;
const TAP_MS = 400;
const PRESSABLE = "a, button, input, textarea, select, label, summary, [role='button'], [role='tab'], .clickable-icon, .menu-item, .tree-item-self, .checkbox-container, .nav-file-title, .nav-folder-title";
/** The 3D rooms need his real thumbs. */
const LEAVE_ALONE = ".gemini-helper-room-stage";
const PLAIN = { position: "fixed", inset: "auto", left: "0", top: "0", margin: "0", padding: "0", boxSizing: "border-box", overflow: "hidden", zIndex: "2147483647", pointerEvents: "none" };

/**
 * The phone as a laptop's touch pad, for looking at a TV: slide anywhere to steer, tap to press what's under the cursor, two fingers to scroll.
 * It's never remembered, so opening Obsidian again always gives plain touch back. Tapping with three fingers turns it off too.
 */
export function registerTouchPad(plugin: Plugin): Toggle & { watch: (doc: Document) => () => void } {
  let on = false;
  const pages = new Set<{ show: () => void; hide: () => void }>();
  const turn = (to: boolean) => {
    on = to;
    for (const page of pages) if (on) page.show(); else page.hide();
  };

  const watch = (doc: Document) => {
    const win = doc.defaultView ?? window;
    let cursor: HTMLElement | undefined, box: HTMLElement | undefined;
    let x = win.innerWidth / 2, y = win.innerHeight / 2;
    let slide: { x: number; y: number; moved: number; most: number; began: number } | undefined;

    // Styles are set by hand, because a page of its own may not have ours.
    const make = (name: string, look: Partial<CSSStyleDeclaration>) => {
      const el = doc.createElement("div");
      el.className = name;
      el.setAttribute("aria-hidden", "true");
      el.setAttribute("popover", "manual");
      Object.assign(el.style, PLAIN, look);
      doc.body.appendChild(el);
      return el;
    };
    /** The browser's top layer is stacked in the order things joined it, so joining again goes over whatever opened since. */
    const raise = (el: HTMLElement) => {
      if (typeof el.showPopover !== "function") return;
      if (el.matches(":popover-open")) el.hidePopover();
      el.showPopover();
    };
    const under = () => doc.elementFromPoint(x, y);
    const draw = () => {
      if (!cursor || !box) return;
      x = Math.min(Math.max(x, 1), win.innerWidth - 2);
      y = Math.min(Math.max(y, 1), win.innerHeight - 2);
      cursor.style.transform = `translate(${x - SIZE / 2}px, ${y - SIZE / 2}px)`;
      const target = under()?.closest(PRESSABLE);
      box.style.opacity = target ? "1" : "0";
      if (!target) return;
      const { left, top, width, height } = target.getBoundingClientRect();
      Object.assign(box.style, { transform: `translate(${left - 4}px, ${top - 4}px)`, width: `${width + 8}px`, height: `${height + 8}px` });
    };
    const hide = () => {
      cursor?.remove();
      box?.remove();
      cursor = box = slide = undefined;
    };
    const show = () => {
      if (!cursor?.isConnected || !box?.isConnected) {
        hide();
        box = make("gemini-helper-pad-box", { border: "4px solid #35e07f", borderRadius: "10px", boxShadow: "0 0 0 2px rgba(0, 0, 0, 0.7)" });
        cursor = make("gemini-helper-pad-cursor", {
          width: `${SIZE}px`, height: `${SIZE}px`, border: "4px solid #ffb000", borderRadius: "50%", boxShadow: "0 0 0 2px rgba(0, 0, 0, 0.7)",
          background: "radial-gradient(circle, #ffb000 0 5px, rgba(0, 0, 0, 0.7) 5px 7px, rgba(255, 176, 0, 0.3) 7px)",
        });
      }
      raise(box);
      raise(cursor);
      draw();
    };

    /** The same steps a finger makes, one after the other, on whatever is under the cursor. */
    const press = () => {
      const target = under();
      if (!target) return;
      const at = { bubbles: true, cancelable: true, composed: true, view: win, clientX: x, clientY: y, button: 0, detail: 1 };
      const pointer = { ...at, pointerId: 1, pointerType: "mouse", isPrimary: true };
      target.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, buttons: 1 }));
      const free = target.dispatchEvent(new MouseEvent("mousedown", { ...at, buttons: 1 }));
      const field = target.closest<HTMLElement>("input, textarea, select, button, a, [contenteditable='true'], [tabindex]");
      if (free) {
        if (field) field.focus({ preventScroll: true });
        else (doc.activeElement as HTMLElement | null)?.blur?.();
      }
      target.dispatchEvent(new PointerEvent("pointerup", pointer));
      target.dispatchEvent(new MouseEvent("mouseup", at));
      target.dispatchEvent(new MouseEvent("click", at));
      // Whatever the tap opened goes under the cursor again.
      win.setTimeout(() => { if (on) show(); }, 250);
    };
    const scroll = (dx: number, dy: number) => {
      for (let el = under(); el; el = el.parentElement) {
        const { overflowX, overflowY } = win.getComputedStyle(el);
        const tall = el.scrollHeight > el.clientHeight && /auto|scroll/.test(overflowY);
        const wide = el.scrollWidth > el.clientWidth && /auto|scroll/.test(overflowX);
        if (!(Math.abs(dy) >= Math.abs(dx) ? tall : wide)) continue;
        el.scrollBy(wide ? dx : 0, tall ? dy : 0);
        return;
      }
    };

    const mine = (event: Event) => on && !(event.target as Element | null)?.closest?.(LEAVE_ALONE);
    const follow = (event: TouchEvent) => {
      if (!mine(event)) return;
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
      const fingers = Array.from(event.touches);
      const middle = {
        x: fingers.reduce((sum, { clientX }) => sum + clientX, 0) / (fingers.length || 1),
        y: fingers.reduce((sum, { clientY }) => sum + clientY, 0) / (fingers.length || 1),
      };
      if (event.type === "touchstart") {
        if (!slide) show();
        slide = { ...(slide ?? { moved: 0, most: 0, began: win.performance.now() }), ...middle };
        slide.most = Math.max(slide.most, fingers.length);
        return;
      }
      if (!slide) return;
      if (event.type === "touchmove") {
        const dx = middle.x - slide.x, dy = middle.y - slide.y;
        slide.moved += Math.hypot(dx, dy);
        slide.x = middle.x;
        slide.y = middle.y;
        // A wobble during a tap leaves the cursor where it is.
        if (slide.moved <= WOBBLE) return;
        if (fingers.length === 1 && slide.most === 1) { x += dx * REACH; y += dy * REACH; }
        else if (fingers.length === 2) scroll(-dx * REACH, -dy * REACH);
        draw();
        return;
      }
      if (fingers.length && event.type === "touchend") {
        // One finger left, one stayed: carry on from where the rest are, without a jump.
        slide.x = middle.x;
        slide.y = middle.y;
        return;
      }
      const { moved, most, began } = slide;
      slide = undefined;
      if (event.type === "touchcancel" || moved > WOBBLE || win.performance.now() - began > TAP_MS) return;
      if (most === 1) press();
      else if (most === 3) {
        turn(false);
        new Notice("Touch pad: off.");
      }
    };
    // Otherwise a thumb landing anywhere would count as touching what's really under it.
    const quiet = (event: PointerEvent) => { if (event.pointerType === "touch" && mine(event)) event.stopImmediatePropagation(); };
    const turned = () => { if (on) draw(); };

    // The window hears a touch before anything on the page can act on it.
    const touches = ["touchstart", "touchmove", "touchend", "touchcancel"] as const;
    const pointers = ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const;
    for (const type of touches) win.addEventListener(type, follow, { capture: true, passive: false });
    for (const type of pointers) win.addEventListener(type, quiet, { capture: true });
    win.addEventListener("resize", turned);
    const page = { show, hide };
    pages.add(page);
    if (on) show();
    return () => {
      for (const type of touches) win.removeEventListener(type, follow, { capture: true });
      for (const type of pointers) win.removeEventListener(type, quiet, { capture: true });
      win.removeEventListener("resize", turned);
      pages.delete(page);
      hide();
    };
  };
  plugin.register(() => { turn(false); });
  return { isOn: () => on, watch, toggle: () => {
    turn(!on);
    if (on) new Notice("Slide your thumb to steer. Tap to press. Two fingers scroll. Three fingers, one tap, turns it off.", 10_000);
  } };
}
