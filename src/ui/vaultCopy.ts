import { Modal, type App } from "obsidian";
import { packCopy, proveCopy } from "./vaultCopyCore";

/** Makes the copy, checks it, and hands it to the iPhone to save. It never lands in this vault, or it would get synced. */
class VaultCopy extends Modal {
  private showing = false;

  constructor(app: App, private readonly name: string) { super(app); }

  onOpen(): void {
    this.showing = true;
    const { contentEl, name } = this;
    this.titleEl.setText(`Make the ${name} copy`);
    const words = contentEl.createEl("p", { text: "This only reads your real vault. Nothing in it changes. Air Sync and Easy Git get left out." });
    const button = contentEl.createEl("button", { cls: "mod-cta", text: "Make the copy" });
    let file: File | undefined;
    button.addEventListener("click", () => {
      button.disabled = true;
      void (file ? this.save(file, words) : this.make(words).then(made => {
        file = made;
        button.setText(made ? "Save it" : "Try again");
      })).finally(() => { button.disabled = false; });
    });
  }

  onClose(): void {
    this.showing = false;
    this.contentEl.empty();
  }

  private async make(words: HTMLElement): Promise<File | undefined> {
    const { app, name } = this;
    const { adapter, configDir } = app.vault;
    try {
      const { zip, count } = await packCopy(adapter, configDir, name, done => {
        if (!this.showing) throw new Error("It was closed.");
        if (done % 10 === 0) words.setText(`Copying... ${done} files so far`);
      });
      proveCopy(zip, configDir, name, count);
      words.setText(`✅ Air Sync and Easy Git are NOT in the copy. It has ${count} files. Tap Save it, then Save to Files, On My iPhone, Obsidian.`);
      return new File([zip as BlobPart], `${name}.zip`, { type: "application/zip" });
    } catch (error) {
      words.setText(`❌ No copy was made, and your real vault didn't change. ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  }

  private async save(file: File, words: HTMLElement): Promise<void> {
    const { navigator } = this.contentEl.win;
    try {
      if (!navigator.canShare?.({ files: [file] })) throw new Error("Obsidian can't hand a file to the iPhone from here.");
      await navigator.share({ files: [file] });
      words.setText(`✅ ${file.name} was handed over. Tell Claude before you open it.`);
    } catch (error) {
      // Closing the iPhone's own screen isn't trouble. The copy is still here to save.
      if (error instanceof Error && error.name === "AbortError") return;
      words.setText(`❌ It didn't save. ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

export function openVaultCopy(app: App, name: string): void { new VaultCopy(app, name).open(); }
