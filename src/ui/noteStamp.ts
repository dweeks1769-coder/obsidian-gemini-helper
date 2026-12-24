import { MarkdownView, TFile, type Plugin } from "obsidian";

const OFF_KEY = "rpg-engine-note-stamp-off";
const STAMP = /^NOTE (\d+) - /;

/** The next number after the highest stamped note, so a deleted or renamed note never causes a repeat of a newer one. */
export function nextNoteNumber(headings: Iterable<string>): number {
  let highest = 0;
  for (const heading of headings) highest = Math.max(highest, Number(STAMP.exec(heading)?.[1] ?? 0));
  return highest + 1;
}

export function noteStamp(number: number, now: Date): string {
  const day = now.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const time = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ");
  return `# NOTE ${number} - ${day}, ${time}\n\n`;
}

/** Templates stay as they are. */
export function canStamp(path: string): boolean {
  return /\.md$/i.test(path) && !path.split("/").slice(0, -1).some(folder => /template/i.test(folder));
}

export interface Toggle { isOn: () => boolean; toggle: () => void }

/** Puts a number, day, date and time on top of a note made by hand. Notes that arrive by sync have words in them or aren't on screen, so they're left alone. */
export function registerNoteStamp(plugin: Plugin): Toggle {
  const { app } = plugin;
  const isOn = () => app.loadLocalStorage(OFF_KEY) !== "1";
  const headings = function* () {
    for (const file of app.vault.getMarkdownFiles()) {
      for (const { heading } of app.metadataCache.getFileCache(file)?.headings ?? []) yield heading;
    }
  };
  const stamp = async (file: TFile, made: Date) => {
    if (!isOn() || app.workspace.getActiveFile() !== file) return;
    const text = noteStamp(nextNoteNumber(headings()), made);
    // Only an empty note gets a stamp, checked at the moment of writing.
    const result = await app.vault.process(file, now => now === "" ? text : now);
    if (result !== text) return;
    const view = app.workspace.getActiveViewOfType(MarkdownView);
    if (view?.file === file) window.setTimeout(() => { view.editor.setCursor(view.editor.lastLine(), 0); }, 100);
  };
  // Obsidian announces every existing file as new while it starts, so wait for that to finish.
  app.workspace.onLayoutReady(() => {
    plugin.registerEvent(app.vault.on("create", file => {
      if (!(file instanceof TFile) || file.stat.size > 0 || !canStamp(file.path)) return;
      const made = new Date();
      window.setTimeout(() => { stamp(file, made).catch((error: unknown) => { console.error("Couldn't stamp the note", error); }); }, 1000);
    }));
  });
  return { isOn, toggle: () => { app.saveLocalStorage(OFF_KEY, isOn() ? "1" : null); } };
}
