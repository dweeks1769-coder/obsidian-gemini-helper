import { unzipSync } from "fflate";
import { Modal, type App } from "obsidian";
import { packCopy, proveCopy } from "./vaultCopyCore";
import { besideThis, saveBeside, type PhoneFiles } from "./vaultSaveCore";

/** Any name works. The file doesn't have to be there. */
export const PROBE = "where.md";

/** Obsidian's own files on the phone, and where this vault sits in them. */
export function phoneFiles(app: App): { phone: PhoneFiles; full: string } {
  const adapter = app.vault.adapter as typeof app.vault.adapter & { fs?: Partial<PhoneFiles>; getFullPath?: (path: string) => string };
  const { fs } = adapter;
  const parts = ["exists", "mkdir", "writeBinary", "readBinary", "rename"] as const;
  if (!fs || !adapter.getFullPath || parts.some(part => typeof fs[part] !== "function")) throw new Error("This iPhone won't let Obsidian save it that way.");
  return { phone: fs as PhoneFiles, full: adapter.getFullPath(PROBE) };
}

/** Makes the copy, checks it, and saves it as a vault of its own, right beside this one. It never lands in this vault, or it would get synced. */
class VaultCopy extends Modal {
  private showing = false;

  constructor(app: App, private readonly name: string) { super(app); }

  onOpen(): void {
    this.showing = true;
    const { contentEl, name } = this;
    this.titleEl.setText(`Make the ${name} copy`);
    const words = contentEl.createEl("p", { text: "This only reads your real vault. Nothing in it changes. Air Sync and Easy Git get left out." });
    const button = contentEl.createEl("button", { cls: "mod-cta", text: "Make the copy" });
    button.addEventListener("click", () => {
      button.disabled = true;
      // The box stays blank until it's really saved. Then the box and the button both flip (Darren, Dec 30, 2026).
      void this.make(words).then(saved => {
        button.setText(saved ? "✅ Saved" : "Try again");
        button.disabled = saved;
      });
    });
  }

  onClose(): void {
    this.showing = false;
    this.contentEl.empty();
  }

  private async make(words: HTMLElement): Promise<boolean> {
    const { app, name } = this;
    const { adapter, configDir } = app.vault;
    const still = () => { if (!this.showing) throw new Error("It was closed."); };
    try {
      const { phone, full } = phoneFiles(app);
      const place = besideThis(full, PROBE, name);
      // Asked first, so he never waits for a copy that can't be saved.
      if (await phone.exists(place)) throw new Error(`There's already a ${name} on this iPhone.`);
      const { zip, count } = await packCopy(adapter, configDir, name, done => {
        still();
        if (done % 10 === 0) words.setText(`⬜ Copying... ${done} files so far`);
      });
      proveCopy(zip, configDir, name, count);
      await saveBeside(phone, place, name, unzipSync(zip), done => {
        still();
        if (done % 10 === 0) words.setText(`⬜ Saving... ${done} of ${count} files`);
      });
      words.setText(`✅ Saved. ${name} is on your iPhone, with ${count} files. Air Sync and Easy Git are NOT in it. Tell Claude before you open it.`);
      return true;
    } catch (error) {
      words.setText(`❌ It didn't save, and your real vault didn't change. ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }
}

export function openVaultCopy(app: App, name: string): void { new VaultCopy(app, name).open(); }
