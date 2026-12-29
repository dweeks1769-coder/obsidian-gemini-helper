import { addIcon, Menu, Notice, type App } from "obsidian";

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

const DOOR = "rpg-engine-vault-door";

/** A round vault door of our own with a big V on it. No teeth, so nobody takes it for the settings gear beside it. */
export function vaultDoor(): string {
  const bolts = Array.from({ length: 8 }, (_, i) => `<circle cx="50" cy="13.5" r="4.5" transform="rotate(${i * 45 + 22.5} 50 50)"/>`).join("");
  addIcon(DOOR, `<g fill="none" stroke="currentColor"><circle cx="50" cy="50" r="46" stroke-width="7"/><circle cx="50" cy="50" r="27" stroke-width="5"/><path d="M38 38 L50 63 L62 38" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></g><g fill="currentColor" stroke="none">${bolts}</g>`);
  return DOOR;
}

/** The same vaults as the front page, from any screen. */
export function openVaultMenu(app: App, vaults: Vault[], at: { x: number; y: number }): void {
  const here = app.vault.getName().toLowerCase();
  const menu = new Menu();
  for (const { name, made } of vaults) {
    const current = name.toLowerCase() === here;
    menu.addItem(entry => entry.setTitle(current ? `${name} (you're here)` : made ? name : `${name} (not made yet)`)
      .setIcon(current ? "check" : null).onClick(() => {
        if (current) new Notice(`You're in ${name} now.`);
        else if (made) window.open(vaultLink(name));
        else new Notice(`${name} isn't made yet. To make it, tap its box on the front page twice.`, ASK_MS);
      }));
  }
  if (!vaults.length) menu.addItem(entry => entry.setTitle("Claude hasn't listed any vaults yet").setDisabled(true));
  menu.showAtPosition(at);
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
