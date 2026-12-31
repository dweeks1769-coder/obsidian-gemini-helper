import { MarkdownRenderChild, normalizePath, TFile, type Plugin } from "obsidian";
import { filled, NOTHING, readJobs, rows, status, stopped, type Job } from "./metersCore";
import { claudeFolder } from "./phoneMap";

const NOTE = "Apply List.md";

/** Thin bars for the table: the job's name and its percent sit inside each one. The bundle is on top, split into a bar for each job, and the single track is one bar under it. Both say their name. */
function drawThin(box: HTMLElement, jobs: Job[]): void {
  box.empty();
  const one = (row: HTMLElement, job: Job) => {
    const bar = row.createDiv({ cls: "gemini-helper-thin-bar", attr: { "aria-label": `${job.name}, ${filled(job)}%, ${status(job)}` } });
    bar.toggleClass("is-waiting", !!job.wait);
    bar.toggleClass("is-stopped", stopped(job));
    bar.createDiv({ cls: "gemini-helper-thin-fill" }).setCssStyles({ width: `${filled(job)}%` });
    bar.createSpan({ cls: "gemini-helper-thin-name", text: job.name });
    bar.createSpan({ text: `${filled(job)}%` });
  };
  for (const { label, jobs: some } of rows(jobs)) {
    box.createDiv({ cls: "gemini-helper-thin-label", text: some.length ? label : `${label}: ${NOTHING}` });
    if (!some.length) continue;
    const row = box.createDiv({ cls: "gemini-helper-thin-row" });
    for (const job of some) one(row, job);
  }
}

/** Turns a ```load-bars block into small load bars, so they can sit on a card on the table and move by themselves (Darren, Thursday, Dec 31, 2026: "Much smaller, so I have as much real estate for other work."). */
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
        drawThin(box, jobs);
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
    // A bar that sits turns red by itself, so it looks again now and then.
    child.registerInterval(window.setInterval(() => { void draw(); }, 20_000));
    ctx.addChild(child);
    void draw();
  });
}
