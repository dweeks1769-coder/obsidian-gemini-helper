/** The FRESH CHAT line flashes on every screen he's on, settings and the Workbench too, "so it just prepares me" (Darren, Dec 30, 2026). It never takes a tap away from what's under it. */
export const freshLine = (lines: string[]): string => lines.find(line => line.startsWith("FRESH CHAT:")) ?? "";

/** One for each page. Plain browser calls only: a page of its own may lack Obsidian's helpers. */
export function addFreshChat(doc: Document, color: string): { show: (line: string) => void; remove: () => void } {
  const box = doc.createElement("div");
  box.className = "gemini-helper-home-fresh";
  box.setAttribute("popover", "manual");
  box.setAttribute("role", "status");
  box.style.setProperty("--flash", color);
  return {
    show: line => {
      if (!line) { box.remove(); return; }
      const words = `❗ ${line}`;
      if (box.textContent !== words) {
        box.textContent = words;
        box.setAttribute("data-words", words);
      }
      if (!box.isConnected) doc.body.appendChild(box);
      if (typeof box.showPopover === "function" && !box.matches(":popover-open")) box.showPopover();
    },
    remove: () => { box.remove(); },
  };
}
