import { Notice, type App } from "obsidian";

export interface Vault { name: string; made: boolean }

/** The vaults to show, from a line such as "Vaults: Tweaker (not yet), Fallout, Master (not yet)" in Claude's note. */
export function parseVaults(note: string): Vault[] {
  const line = /^Vaults:[ \t]*(.+)$/m.exec(note)?.[1] ?? "";
  return line.split(",").map(part => ({ name: part.replace(/\(not yet\)/i, "").trim(), made: !/\(not yet\)/i.test(part) })).filter(vault => vault.name);
}

/** Obsidian's own link for opening another vault. */
export const vaultLink = (name: string) => `obsidian://open?vault=${encodeURIComponent(name)}`;

const ASK_MS = 6000;

/** Obsidian's list of vaults, where a new one gets made. False when the command isn't there. */
function openVaultList(app: App): boolean {
  const { commands } = app as App & {
    commands?: { commands?: Record<string, { id: string; name: string }>; executeCommandById?: (id: string) => boolean };
  };
  const list = Object.values(commands?.commands ?? {}).find(command => /^manage vaults$/i.test(command.name));
  return !!list && !!commands?.executeCommandById?.(list.id);
}

/** One box for each vault, in a row. The one he's in is filled in, and one that isn't made yet is dashed. */
export function drawVaults(app: App, row: HTMLElement, vaults: Vault[]): void {
  row.empty();
  const here = app.vault.getName().toLowerCase();
  for (const { name, made } of vaults) {
    const current = name.toLowerCase() === here;
    const box = row.createEl("button", { text: name.toUpperCase(), cls: current ? "is-here" : made ? "" : "is-missing" });
    let asked = 0;
    box.addEventListener("click", () => {
      if (current) new Notice(`You're in ${name} now.`);
      else if (made) window.open(vaultLink(name));
      else if (Date.now() - asked > ASK_MS) {
        asked = Date.now();
        new Notice(`${name} isn't made yet. To make it, tap ${name} again, and your list of vaults opens.`, ASK_MS);
      } else if (!openVaultList(app)) new Notice("Couldn't find Obsidian's list of vaults.");
    });
  }
}
