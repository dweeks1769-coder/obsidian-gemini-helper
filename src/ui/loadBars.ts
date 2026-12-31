import { MarkdownRenderChild, normalizePath, TFile, type Plugin } from "obsidian";
import { drawLine } from "./meters";
import { NOTHING, readJobs, rows, type Job } from "./metersCore";
import { claudeFolder } from "./phoneMap";

const NOTE = "Apply List.md";

/** One line of text for each job on the table, under the Bundle or the Single track. Both always say their name. The old bars are in the vault's Notes Archive, "Old Load Bars". */
function drawLines(box: HTMLElement, jobs: Job[]): void {
  box.empty();
  for (const { label, jobs: some } of rows(jobs)) {
    box.createDiv({ cls: "gemini-helper-thin-label", text: some.length ? label : `${label}: ${NOTHING}` });
    for (const job of some) drawLine(box, job);
  }
}

/** Turns a ```load-bars block into one line of text for each job, so they can sit on a card on the table and update by themselves (Darren, Thursday, Dec 31, 2026: "Much smaller, so I have as much real estate for other work."). */
export function registerLoadBars(plugin: Plugin): void {
  const { app } = plugin;
  plugin.registerMarkdownCodeBlockProcessor("load-bars", (_source, el, ctx) => {
    const box = el.createDiv({ cls: "gemini-helper-thin" });
    const said = el.createDiv();
    // Asked for each time, since the Claude folder isn't known until the notes are read.
    const path = () => normalizePath(`${claudeFolder(app)}/${NOTE}`);
    const draw = async () => {
      try {
        const file = app.vault.getAbstractFileByPath(path());
        const jobs = file instanceof TFile ? readJobs(await app.vault.read(file)) : [];
        drawLines(box, jobs);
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
    // The time on each line moves, and one that sits turns red by itself, so it looks again now and then.
    child.registerInterval(window.setInterval(() => { void draw(); }, 20_000));
    ctx.addChild(child);
    void draw();
  });
}
