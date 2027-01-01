import { normalizePath, TFile, type App } from "obsidian";
import type { ToTop } from "./meters";
import { ORDER_NOTE, sendToTop } from "./metersCore";
import { claudeFolder } from "./phoneMap";

/** Writes his tap into a note of its own, the way his Workbench answers go, and the regular sync carries it to Claude. It never touches the note the questions are in. */
export const questionToTop = (app: App): ToTop => async (name, open) => {
  const path = normalizePath(`${claudeFolder(app)}/${ORDER_NOTE}`), file = app.vault.getAbstractFileByPath(path);
  if (file instanceof TFile) {
    await app.vault.process(file, text => sendToTop(text, name, open));
    return;
  }
  const folder = path.slice(0, path.lastIndexOf("/"));
  if (!app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
  await app.vault.create(path, sendToTop("", name, open));
};
