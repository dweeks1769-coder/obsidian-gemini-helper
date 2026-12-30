import { Setting } from "obsidian";
import { ALL_SETS } from "../buttonSymbols";
import { pickSymbolSet, symbolSet } from "../symbolStyle";
import type { SettingsContext } from "./settingsContext";

/** First on the page, so it's quick to flip (Darren, Dec 30, 2026: "To be able to change on the fly."). */
export function displaySymbolSettings(containerEl: HTMLElement, { plugin: { app } }: SettingsContext): void {
  new Setting(containerEl).setName("Symbol style").setDesc("Changes every button right away.").addDropdown(dropdown => {
    for (const { id, name } of ALL_SETS) dropdown.addOption(id, name);
    dropdown.setValue(symbolSet(app).id).onChange(id => { pickSymbolSet(app, id); });
  });
}
