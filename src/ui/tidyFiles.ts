import type { App } from "obsidian";
import { findHomePath } from "./homePath";
import { claudeFolder } from "./phoneMap";
import { moveAll, type Files, type Move } from "./tidyFilesCore";

export const MOVES_KEY = "rpg-engine-last-moves";

export function filesFor(app: App): Files {
  const home = findHomePath(app.vault.getMarkdownFiles().map(file => file.path));
  return {
    // A phone treats "Archive" and "archive" as the same folder, so look without regard to capitals.
    exists: path => app.vault.getAllLoadedFiles().some(file => file.path.toLowerCase() === path.toLowerCase()),
    keep: [claudeFolder(app), ...home ? [home] : []],
  };
}

/** Obsidian does the moving, so links to a moved file are kept right. */
export async function tidy(app: App, moves: Move[]): Promise<void> {
  await moveAll(moves, filesFor(app), async (from, to) => {
    const file = app.vault.getAbstractFileByPath(from);
    if (!file) throw new Error(`${from} isn't there.`);
    const parts = to.split("/").slice(0, -1);
    for (let i = 1; i <= parts.length; i++) {
      const folder = parts.slice(0, i).join("/");
      if (!await app.vault.adapter.exists(folder)) await app.vault.createFolder(folder);
    }
    await app.fileManager.renameFile(file, to);
  });
}
