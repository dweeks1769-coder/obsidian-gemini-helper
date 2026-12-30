import { normalizePath, TFile, type Plugin } from "obsidian";
import { behind } from "./others";
import { claudeFolder } from "./phoneMap";
import { isNewer } from "./selfUpdate";
import { parseEngine } from "./wantedUpdate";

/** His pick: J, deep daffodil, off the card More yellows (Darren, Dec 30, 2026). */
export const YELLOW = "#f2dc00";

/** How long the green check shows after a new version comes on. */
export const CHECK_MS = 10_000;

/** What goes to the right of the version number. A blank box, with a green check only for a moment after a new version comes on (Darren, Dec 30, 2026). */
export function versionState(current: string, wanted: string, justIn = false): { good: boolean; words: string } {
  if (isNewer(wanted, current)) return { good: false, words: `NEEDS UPDATE to ${wanted}` };
  return { good: true, words: justIn ? "✅ Up to date" : "☐ Up to date" };
}

/** Lines for the front page from Claude's note, such as "Yellow: NEEDS YOUR YES, the Rule Book" for what needs Darren, "Purple: NEEDS YOUR YES, the update" for what waits for his yes, "Green: APPLIED, the table icon" for what's done, "Red: BROKEN, syncing" for trouble, "Doubt: WRONG PATH, two plugins at once" for when Claude has a question about where he's heading, or "Pushback: DON'T, and why" for when Claude really means it. */
export function parseFlags(note: string, color: "Red" | "Yellow" | "Green" | "Purple" | "Doubt" | "Pushback"): string[] {
  return Array.from(note.matchAll(new RegExp(`^${color}:[ \\t]*([^,\\r\\n]+),[ \\t]*(\\S.*?)[ \\t]*\\r?$`, "gm")), ([, needs, what]) => `${needs.trim().toUpperCase()}: ${what}`);
}

/** Keys that run out within two weeks, or already have, from lines such as "Ends: 2027-03-22, the GitHub key" in Claude's note. */
export function endingKeys(note: string, now = Date.now()): string[] {
  return Array.from(note.matchAll(/^Ends:[ \t]*(\d{4})-(\d\d)-(\d\d),[ \t]*(\S.*?)[ \t]*\r?$/gm)).flatMap(([, year, month, day, name]) => {
    const end = new Date(Number(year), Number(month) - 1, Number(day)), days = Math.ceil((end.getTime() - now) / 86_400_000);
    if (days > 14) return [];
    return [`KEY RUNS OUT: ${name}, ${end.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`];
  });
}

/** Green when it's up to date and red when it isn't. Real colors, because his theme turns every named color green, red included. */
export function paint(el: HTMLElement, good: boolean | undefined): void {
  if (good === undefined) el.style.removeProperty("color");
  else el.style.setProperty("color", good ? "#2ee66b" : "#ff3b3b", "important");
  el.setCssStyles({ fontWeight: good === false ? "700" : "", textShadow: good === false ? "none" : "" });
}

/** "RPG Engine 0.1.90 ✅ Up to date", under the keys. It looks again every few seconds while it's showing. */
export function addVersionLine({ app, manifest }: Plugin, parent: HTMLElement): void {
  const line = parent.createDiv({ cls: "gemini-helper-version-line" });
  line.setCssStyles({ padding: "14px 0", fontSize: "var(--font-ui-medium)" });
  line.createSpan({ text: `${manifest.name} ${manifest.version} ` });
  const state = line.createSpan(), how = line.createDiv();
  how.setCssStyles({ color: "var(--text-muted)", fontSize: "var(--font-ui-small)" });
  const others = parent.createDiv();
  others.setCssStyles({ paddingBottom: "14px", fontSize: "var(--font-ui-medium)" });
  others.createSpan({ text: "Other plugins " });
  const theirs = others.createSpan(), wait = others.createDiv({ text: "Leave these to Claude. Each one gets checked before it goes in." });
  wait.setCssStyles({ color: "var(--text-muted)", fontSize: "var(--font-ui-small)" });
  const look = async () => {
    const late = behind(app);
    others.toggle(!!late);
    wait.toggle(!!late?.length);
    theirs.setText(late?.length ? `NEEDS UPDATE: ${late.join(", ")}` : "✅ Up to date");
    paint(theirs, !late?.length);
    if (late?.length) theirs.style.setProperty("color", YELLOW, "important");
    const file = app.vault.getAbstractFileByPath(normalizePath(`${claudeFolder(app)}/Apply List.md`));
    const { good, words } = versionState(manifest.version, file instanceof TFile ? parseEngine(await app.vault.cachedRead(file)) : "");
    state.setText(words);
    paint(state, good);
    how.setText(good ? "" : "It can't go in while Settings is open. Go to the Dashboard, and it goes in by itself.");
  };
  const quietly = () => { look().catch((error: unknown) => { console.error("Couldn't check the version", error); }); };
  quietly();
  const timer = window.setInterval(() => { if (line.isConnected) quietly(); else window.clearInterval(timer); }, 4000);
}
