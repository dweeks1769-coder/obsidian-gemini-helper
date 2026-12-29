/**
 * Keeps a finger that starts on our own button away from everything behind it.
 * Otherwise the page, or Obsidian's own swipes, can follow the same finger and slide the whole screen.
 * It listens at the very top, so nothing underneath hears the touch first. Buttons here run on pointer events, which still come through.
 */
export function keepTouches(stack: Node, listen: (type: "touchstart" | "touchmove" | "touchend", handler: (event: TouchEvent) => void, options: AddEventListenerOptions) => void): void {
  for (const type of ["touchstart", "touchmove", "touchend"] as const) {
    listen(type, event => {
      // A finger's events all go to where it first landed, so this holds for a whole drag.
      if (!stack.contains(event.target as Node | null)) return;
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true, passive: false });
  }
}
