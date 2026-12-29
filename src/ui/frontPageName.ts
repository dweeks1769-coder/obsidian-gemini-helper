import { type App } from "obsidian";
import { rename, type Pages } from "./frontPageNameCore";

const HOMEPAGE = "simple-homepage";

interface Plugins { enabledPlugins?: Set<string>; disablePlugin?: (id: string) => Promise<void>; enablePlugin?: (id: string) => Promise<void> }

/** Gives the vault's front page a new name, and tells the homepage plugin, which only knows it by its old one. */
export function nameFrontPage(app: App, name: string): Promise<void> {
  const { plugins } = app as App & { plugins?: Plugins };
  const { adapter, configDir } = app.vault;
  const data = `${configDir}/plugins/${HOMEPAGE}/data.json`;
  const pages: Pages = {
    list: () => app.vault.getMarkdownFiles().map(file => file.path),
    move: async (from, to) => {
      const file = app.vault.getFileByPath(from);
      if (!file) throw new Error(`Couldn't find ${from}.`);
      await app.fileManager.renameFile(file, to);
    },
    readSetting: async () => await adapter.exists(data) ? await adapter.read(data) : undefined,
    // The plugin is switched off while its setting changes, or it would save the old one back.
    writeSetting: async text => {
      const on = plugins?.enabledPlugins?.has(HOMEPAGE) ?? false;
      if (on && (!plugins?.disablePlugin || !plugins.enablePlugin)) throw new Error("Couldn't restart Simple Homepage.");
      if (on) await plugins?.disablePlugin?.(HOMEPAGE);
      try {
        await adapter.write(data, text);
      } finally {
        if (on) await plugins?.enablePlugin?.(HOMEPAGE);
      }
    },
  };
  return rename(name, pages);
}
