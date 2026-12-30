import { normalizePath, TFile, type Plugin } from "obsidian";
import { claudeFolder } from "./phoneMap";
import { isNewer } from "./selfUpdate";
import { parseEngine } from "./wantedUpdate";

/** What goes to the right of the version number. */
export function versionState(current: string, wanted: string): { good: boolean; words: string } {
  return isNewer(wanted, current) ? { good: false, words: `NEEDS UPDATE to ${wanted}` } : { good: true, words: "✅ Up to date" };
}

/** Green when it's up to date and red when it isn't, whatever the theme. */
export function paint(el: HTMLElement, good: boolean | undefined): void {
  el.setCssStyles({ color: good === undefined ? "" : good ? "var(--color-green, #44cf6e)" : "var(--color-red, #fb464c)", fontWeight: good === false ? "700" : "" });
}

/** "RPG Engine 0.1.90 ✅ Up to date", under the keys. It looks again every few seconds while it's showing. */
export function addVersionLine({ app, manifest }: Plugin, parent: HTMLElement): void {
  const line = parent.createDiv({ cls: "gemini-helper-version-line" });
  line.setCssStyles({ padding: "14px 0", fontSize: "var(--font-ui-medium)" });
  line.createSpan({ text: `${manifest.name} ${manifest.version} ` });
  const state = line.createSpan(), how = line.createDiv();
  how.setCssStyles({ color: "var(--text-muted)", fontSize: "var(--font-ui-small)" });
  const look = async () => {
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
