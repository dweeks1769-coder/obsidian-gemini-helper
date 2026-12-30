import { addIcon, setIcon } from "obsidian";

const TOOLS = "rpg-engine-tools";

/** Puts words after their symbol. The hammer gives way to a hammer and wrench of our own in the color of the words, because the iPhone's hammer is dark and hard to see (Darren, Dec 30, 2026). */
export function drawMark(el: HTMLElement, mark: string): void {
  el.empty();
  if (mark !== "🔨") { el.setText(mark); return; }
  // Obsidian draws these on a square of 100.
  addIcon(TOOLS, `<g transform="scale(4.1667)"><g fill="currentColor"><g transform="rotate(45 12 12)"><rect x="10.6" y="7" width="2.8" height="16" rx="1.4"/><rect x="6.2" y="1.6" width="11.6" height="5.8" rx="1.2"/></g><g transform="rotate(-45 12 12)"><rect x="10.6" y="9" width="2.8" height="14" rx="1.4"/></g></g><g transform="rotate(-45 12 12)" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M9 1.8 A4.4 4.4 0 1 0 15 1.8"/></g></g>`);
  setIcon(el, TOOLS);
}
