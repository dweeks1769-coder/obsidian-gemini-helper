import { type Plugin } from "obsidian";

/** The folder Claude writes in. Easy Git carries it both ways. */
const FOLDER = "Claude";
const RULE = ".github/**";

/**
 * Obsidian can't see folders whose names start with a dot, so Easy Git takes GitHub's own
 * .github folder for deleted and removes it there too. This adds the one line that tells it to leave it alone.
 * Returns undefined when the line is already there.
 */
export function withRule(text: string): string | undefined {
  if (text.split(/\r?\n/).some(line => line.trim() === RULE)) return undefined;
  const start = text && !text.endsWith("\n") ? `${text}\n` : text;
  return `${start}${RULE}\n`;
}

/** Runs once as the plugin loads. Easy Git reads the file at the start of each sync, and never sends it anywhere. */
export async function guardSync(plugin: Plugin): Promise<void> {
  const { adapter } = plugin.app.vault;
  const path = `${FOLDER}/.easygitignore`;
  try {
    if (!await adapter.exists(FOLDER)) return;
    const next = withRule(await adapter.exists(path) ? await adapter.read(path) : "");
    if (next !== undefined) await adapter.write(path, next);
  } catch (error) {
    console.error("Couldn't write the Easy Git ignore file", error);
  }
}
