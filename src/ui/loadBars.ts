import { MarkdownRenderChild, normalizePath, TFile, type Plugin } from "obsidian";
import { watchCamera } from "./camera";
import { drawBars } from "./meters";
import { ORDER_NOTE, readJobs, readSaved, ROLLING_NOTE } from "./metersCore";
import { claudeFolder } from "./phoneMap";
import { questionToTop } from "./questionOrder";

const NOTE = "Apply List.md";

/** Turns a ```load-bars block into the thin load bars, so they can sit on a card on the table and move by themselves (Darren, Thursday, Dec 31, 2026: "Much smaller, so I have as much real estate for other work."). */
export function registerLoadBars(plugin: Plugin): void {
  const { app } = plugin;
  plugin.registerMarkdownCodeBlockProcessor("load-bars", (_source, el, ctx) => {
    const box = el.createDiv({ cls: "gemini-helper-thin" });
    const said = el.createDiv();
    // Asked for each time, since the Claude folder isn't known until the notes are read.
    const path = (note = NOTE) => normalizePath(`${claudeFolder(app)}/${note}`);
    const words = async (note: string) => {
      const file = app.vault.getAbstractFileByPath(path(note));
      return file instanceof TFile ? app.vault.read(file) : "";
    };
    const draw = async () => {
      try {
        const jobs = readJobs(await words(NOTE)), saved = readSaved(await words(ROLLING_NOTE), await words(ORDER_NOTE));
        box.empty();
        drawBars(box, jobs, saved, questionToTop(app));
        said.setText(jobs.length ? "" : "No jobs on the list right now.");
      } catch (error) {
        console.error("Couldn't read the load bars", error);
        said.setText("The load bars couldn't be read. Tell Claude.");
      }
    };
    const child = new MarkdownRenderChild(box);
    const changed = (file: { path: string }) => { if (file.path === path() || file.path === path(ROLLING_NOTE) || file.path === path(ORDER_NOTE)) void draw(); };
    child.registerEvent(app.vault.on("create", changed));
    child.registerEvent(app.vault.on("modify", changed));
    // One that sits turns red by itself, so it looks again now and then.
    child.registerInterval(window.setInterval(() => { void draw(); }, 20_000));
    child.register(watchCamera(() => { void draw(); }));
    ctx.addChild(child);
    void draw();
  });
}
