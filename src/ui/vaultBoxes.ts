import { addIcon, Menu, Notice, type App } from "obsidian";
import { openVaultCopy } from "./vaultCopy";
import { updateThenOpen } from "./vaultPush";

/** `name` is what he calls it, and `folder` is what Obsidian calls it. */
export interface Vault { name: string; folder: string; made: boolean }

/** The vaults to show, from a line such as "Vaults: Workshop = Fallout, Tweaker (not yet)" in Claude's note. The part after the equals sign is the folder, when it has another name. */
export function parseVaults(note: string): Vault[] {
  const line = /^Vaults:[ \t]*(.+)$/m.exec(note)?.[1] ?? "";
  return line.split(",").map(part => {
    const [name, folder] = part.replace(/\(not yet\)/i, "").split("=").map(word => word.trim());
    // The Tweaker has its own old copy of the note, from before the name changed. A line with an equals sign always wins (Darren, Dec 30, 2026).
    return { name: !folder && name === "Fallout" ? "Workshop" : name, folder: folder || name, made: !/\(not yet\)/i.test(part) };
  }).filter(vault => vault.name);
}

/** Obsidian's own link for opening another vault. */
export const vaultLink = (name: string) => `obsidian://open?vault=${encodeURIComponent(name)}`;

/** The one vault Claude can wreck. */
export const isTweaker = (folder: string) => folder.toLowerCase() === "tweaker";

/** Long enough to open the menu again. */
const ASK_MS = 15_000;
const asked = new Map<string, number>();

/** Obsidian's list of vaults, where a new one gets made. False when the command isn't there. */
function openVaultList(app: App): boolean {
  const { commands } = app as App & {
    commands?: { commands?: Record<string, { id: string; name: string }>; executeCommandById?: (id: string) => boolean };
  };
  const list = Object.values(commands?.commands ?? {}).find(command => /^manage vaults$/i.test(command.name));
  return !!list && !!commands?.executeCommandById?.(list.id);
}

const DOOR = "rpg-engine-vault-door";

/** A cogwheel vault door of our own with a V on it. Darren wants the cogwheel (Dec 29, 2026); the V tells it from the settings gear. */
export function vaultDoor(): string {
  const teeth = Array.from({ length: 10 }, (_, i) => `<rect x="43" y="3" width="14" height="14" rx="2" transform="rotate(${i * 36} 50 50)"/>`).join("");
  addIcon(DOOR, `<g fill="currentColor" stroke="none">${teeth}</g><g fill="none" stroke="currentColor"><circle cx="50" cy="50" r="33" stroke-width="8"/><path d="M37 38 L50 64 L63 38" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></g>`);
  return DOOR;
}

const TABLE = "rpg-engine-table";

/** A real table, seen a little from above, for the Workbench (Darren asked for one, Dec 30, 2026). */
export function tableIcon(): string {
  addIcon(TABLE, `<g fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><path d="M24 24 H76 L94 48 H6 Z"/><path d="M14 50 V88 M86 50 V88 M32 50 V72 M68 50 V72"/></g>`);
  return TABLE;
}

/** Every vault, from any screen. One that isn't made yet opens Obsidian's list of vaults, where it gets made. */
export function openVaultMenu(app: App, vaults: Vault[], at: { x: number; y: number }): void {
  const here = app.vault.getName().toLowerCase();
  const menu = new Menu();
  for (const { name, folder, made } of vaults) {
    const current = folder.toLowerCase() === here;
    menu.addItem(entry => entry.setTitle(current ? `${name} (you're here)` : made ? name : `${name} (not made yet)`)
      .setIcon(current ? "check" : null).onClick(() => {
        if (current) new Notice(`You're in ${name} now.`);
        // From the Workshop, the Tweaker gets the newest of everything first. Never the other way (Darren, Dec 30, 2026).
        else if (made && isTweaker(folder)) void updateThenOpen(app, folder, () => { window.open(vaultLink(folder)); });
        else if (made) window.open(vaultLink(folder));
        // This one starts as a copy of the vault he's in, with the syncing left out (Darren, Dec 30, 2026).
        else if (name.toLowerCase() === "tweaker") openVaultCopy(app, name);
        else if (Date.now() - (asked.get(name) ?? -Infinity) > ASK_MS) {
          asked.set(name, Date.now());
          new Notice(`${name} isn't made yet. To make it, open this menu and tap ${name} again. This vault closes, and your list of vaults opens.`, ASK_MS);
        } else if (!openVaultList(app)) new Notice("Couldn't find Obsidian's list of vaults.");
      }));
  }
  if (!vaults.length) menu.addItem(entry => entry.setTitle("Claude hasn't listed any vaults yet").setDisabled(true));
  menu.showAtPosition(at);
}
