import { MarkdownRenderChild, normalizePath, TFile, type Plugin } from "obsidian";
import { drawMeter } from "./meters";
import { readJobs } from "./metersCore";
import { claudeFolder } from "./phoneMap";

const NOTE = "Apply List.md";

/** Turns a ```load-bars block into the Dashboard's own load bars, so they can sit on a card on the table and move by themselves (Darren, Thursday, Dec 31, 2026: "put the load bars in the work table as well"). */
export function registerLoadBars(plugin: Plugin): void {
  const { app } = plugin;
  plugin.registerMarkdownCodeBlockProcessor("load-bars", (_source, el, ctx) => {
    const box = el.createDiv({ cls: "gemini-helper-meter" });
    const said = el.createDiv();
    const fill = drawMeter(box);
    // Asked for each time, since the Claude folder isn't known until the notes are read.
    const path = () => normalizePath(`${claudeFolder(app)}/${NOTE}`);
    const draw = async () => {
      try {
        const file = app.vault.getAbstractFileByPath(path());
        const jobs = file instanceof TFile ? readJobs(await app.vault.read(file)) : [];
        fill(jobs);
        said.setText(jobs.length ? "" : "No jobs on the list right now.");
      } catch (error) {
        console.error("Couldn't read the load bars", error);
        said.setText("The load bars couldn't be read. Tell Claude.");
      }
    };
    const child = new MarkdownRenderChild(box);
    const changed = (file: { path: string }) => { if (file.path === path()) void draw(); };
    child.registerEvent(app.vault.on("create", changed));
    child.registerEvent(app.vault.on("modify", changed));
    ctx.addChild(child);
    void draw();
  });
}
