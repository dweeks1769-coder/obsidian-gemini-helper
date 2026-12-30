import type { App } from "obsidian";
import { keyLine, readBook, type Health } from "src/core/keyHealth";

const BOOK = "rpg-engine-key-health";
const lines = new Set<{ el: HTMLElement; draw: () => void }>();

export const healthOf = (app: App, id: string): Health | undefined => readBook(app.loadLocalStorage(BOOK))[id];

/** Kept on this phone only. It holds the last four characters of a key, never more. */
export function saveHealth(app: App, id: string, health: Health): void {
  app.saveLocalStorage(BOOK, { ...readBook(app.loadLocalStorage(BOOK)), [id]: health });
  refreshKeyLines();
}

export function refreshKeyLines(): void {
  for (const line of lines) if (line.el.isConnected) line.draw(); else lines.delete(line);
}

/** The box, then its eye at the right end of the same row, on every key. Set here because Obsidian's phone styles push the eye to a row of its own. */
export function eyeOnTheRight(control: HTMLElement, box: HTMLElement): void {
  control.setCssStyles({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", width: "100%", maxWidth: "100%" });
  box.setCssStyles({ flex: "1 1 180px", width: "auto", minWidth: "0", maxWidth: "none" });
  control.querySelector<HTMLElement>(".extra-setting-button")?.setCssStyles({ flex: "none", width: "44px", margin: "0", justifyContent: "center" });
}

/** Puts the same check mark line on any key box. Gives back a way to draw it again after the key changes. */
export function addKeyLine(app: App, parent: HTMLElement, id: string, key: () => string): () => void {
  const el = createDiv({ cls: "gemini-helper-key-line" });
  parent.prepend(el);
  const draw = () => { el.setText(keyLine(key(), healthOf(app, id))); };
  draw();
  lines.add({ el, draw });
  return draw;
}
