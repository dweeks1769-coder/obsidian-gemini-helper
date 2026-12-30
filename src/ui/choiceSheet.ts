import { Component, MarkdownRenderer, Modal, normalizePath, TFile, type App } from "obsidian";
import { claudeFolder } from "./phoneMap";
import { parseCards } from "./tableCore";

const TABLE = "Workspace/Table.md";

/** "NEEDS YOUR YES: update 0.1.135 [update]" opens the card called update. A line with no card stays plain words. */
export function splitLine(line: string): { words: string; card?: string } {
  const found = /^(.*\S)[ \t]*\[([\w-]+)\]$/.exec(line);
  return found ? { words: found[1], card: found[2] } : { words: line };
}

/** One card from the Workbench, right over the Dashboard, with its choices ready to tap (Darren, Dec 30, 2026: "I would tap on it and then it would go into like all the bunch of choices."). */
export function openChoices(app: App, id: string): void {
  const modal = new Modal(app), life = new Component();
  const show = async () => {
    const path = normalizePath(`${claudeFolder(app)}/${TABLE}`), file = app.vault.getAbstractFileByPath(path);
    const card = file instanceof TFile ? parseCards(await app.vault.cachedRead(file)).find(one => one.id === id) : undefined;
    if (!card) { modal.contentEl.setText("This one isn't here yet. It may still be syncing, so try again in a minute."); return; }
    modal.titleEl.setText(card.title);
    await MarkdownRenderer.render(app, card.body, modal.contentEl, path, life);
  };
  modal.onOpen = () => {
    modal.modalEl.addClass("gemini-helper-choice-sheet");
    life.load();
    show().catch((error: unknown) => { modal.contentEl.setText(`This couldn't be opened: ${error instanceof Error ? error.message : String(error)}`); });
  };
  modal.onClose = () => { life.unload(); modal.contentEl.empty(); };
  modal.open();
}
