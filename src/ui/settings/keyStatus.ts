import type { App } from "obsidian";
import { paint } from "../versionLine";
import { keyLine, readBook, type Health } from "src/core/keyHealth";

const BOOK = "rpg-engine-key-health";
const lines = new Set<{ el: HTMLElement; draw: () => void }>();

export const healthOf = (app: App, id: string): Health | undefined => readBook(app.loadLocalStorage(BOOK))[id];

/** The keys that got a clear no the last time they were tested. A key that's been swapped since doesn't count. */
export function brokenKeys(app: App, names: Record<string, string>): string[] {
  return Object.entries(names).filter(([id]) => {
    const key = (app.secretStorage.getSecret(id) ?? "").trim(), health = healthOf(app, id);
    return !!key && health?.state === "bad" && health.tail === key.slice(-4);
  }).map(([, name]) => name);
}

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

/** The X inside a box's right end, the way other apps do it. Set here because Obsidian's rules for phones reach into settings, and they stretched it over the key. */
export function xInTheBox(input: HTMLInputElement, name: string, erase: () => void): { holder: HTMLElement; remove: HTMLElement } {
  const holder = createDiv({ cls: "gemini-helper-key-box" });
  holder.setCssStyles({ position: "relative", display: "block" });
  input.replaceWith(holder);
  holder.append(input);
  input.setCssStyles({ width: "100%", maxWidth: "100%", margin: "0", paddingRight: "44px" });
  // Not a real button, so no button style can stretch it, fill it in or push it out of the box.
  const remove = holder.createSpan({ text: "✕", attr: { role: "button", tabindex: "0", "aria-label": `Erase the ${name} key` } });
  remove.setCssStyles({
    position: "absolute", top: "0", right: "0", bottom: "0", zIndex: "2", width: "42px", display: "flex", alignItems: "center", justifyContent: "center",
    color: "var(--text-normal)", fontSize: "17px", lineHeight: "1", cursor: "pointer",
  });
  remove.addEventListener("click", erase);
  remove.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); erase(); } });
  return { holder, remove };
}

/** Puts the same check mark line on any key box. Gives back a way to draw it again after the key changes. */
export function addKeyLine(app: App, parent: HTMLElement, id: string, key: () => string): () => void {
  const el = createDiv({ cls: "gemini-helper-key-line" });
  parent.prepend(el);
  const draw = () => {
    const words = keyLine(key(), healthOf(app, id));
    el.setText(words);
    // Green for a key that works, red for one that has to be replaced. Anything in between keeps the usual color.
    paint(el, words.startsWith("❌") ? false : /It works/.test(words) ? true : undefined);
  };
  draw();
  lines.add({ el, draw });
  return draw;
}
