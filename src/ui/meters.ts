import { filled, heading, lists, moving, NOTHING, rows, sentence, status, stopped, working, WORKING, type Job } from "./metersCore";

/** One job, one line: "Car test, in progress, updated 30 seconds ago" (Darren, Dec 31, 2026). Only what it's doing gets a color: green moves, yellow waits, purple needs his yes, red is trouble. */
export function drawLine(box: HTMLElement, job: Job, number: string): void {
  const { name, state, when } = sentence(job);
  const line = box.createDiv({ cls: "gemini-helper-job-line" });
  line.toggleClass("is-hold", job.wait === "hold" && job.step < job.steps);
  line.toggleClass("is-yes", job.wait === "yes" && job.step < job.steps);
  line.toggleClass("is-stopped", stopped(job));
  line.createSpan({ cls: "gemini-helper-job-number", text: `${number}: ` });
  line.appendText(`${name}, `);
  line.createSpan({ cls: "gemini-helper-job-state", text: state });
  if (when) line.appendText(`, ${when}`);
}

/** The Bundle and the Single track: how many jobs are on each, then "Bundle 1", "Bundle 2" and so on. Used on the Dashboard and the table. */
export function drawTracks(box: HTMLElement, jobs: Job[]): void {
  for (const track of rows(jobs)) {
    box.createDiv({ cls: "gemini-helper-thin-label", text: heading(track) });
    track.jobs.forEach((job, index) => { drawLine(box, job, `${track.label} ${index + 1}`); });
  }
}

/** The Bundle and the Single track, one line of text for each job, with every job under QUEUE. The old bars are in the vault's Notes Archive, "Old Load Bars". */
export function drawMeter(box: HTMLElement): (jobs: Job[]) => void {
  let parts: { lines: HTMLElement; list: HTMLElement } | undefined;
  let open = false;

  const build = () => {
    const lines = box.createDiv({ cls: "gemini-helper-meter-bar", attr: { role: "button", tabindex: "0", "aria-expanded": "false" } });
    // Sits right under the middle of the lines, so anyone can see there's more under it.
    const arrow = box.createDiv({ cls: "gemini-helper-meter-arrow" });
    arrow.createSpan({ text: "QUEUE" });
    const point = arrow.createSpan({ text: "▼" });
    const list = box.createDiv({ cls: "gemini-helper-meter-list" });
    // A tap lists every job.
    const flip = () => {
      open = !open;
      list.toggleClass("is-open", open);
      point.setText(open ? "▲" : "▼");
      lines.setAttribute("aria-expanded", String(open));
    };
    for (const part of [lines, arrow]) part.addEventListener("click", flip);
    lines.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(); } });
    return { lines, list };
  };

  return jobs => {
    if (!jobs.length) { box.empty(); parts = undefined; open = false; return; }
    parts ??= build();
    const { lines, list } = parts;
    const under = lists(jobs), order = under.flatMap(track => track.jobs), active = working(jobs);
    lines.empty();
    drawTracks(lines, jobs);
    list.empty();
    for (const { label, jobs: some } of under) {
      // "bundle one and bundle two should be in line with number three", then "change the your QE over" (Darren, Dec 30, 2026): all three headings line up with the jobs' numbers.
      const over = " is-over";
      list.createDiv({ cls: `gemini-helper-meter-head${over}`, text: label });
      if (!some.length) list.createDiv({ cls: `gemini-helper-meter-line${over}`, text: NOTHING });
      for (const job of some) {
        // The symbol has a place of its own on the left, so no words ever run under it.
        const line = list.createDiv({ cls: "gemini-helper-meter-line" });
        const mark = job === active ? WORKING : status(job).split(" ")[0];
        line.createSpan({ cls: mark === "?" ? "gemini-helper-mark gemini-helper-ask" : `gemini-helper-mark${moving(job) ? " gemini-helper-moving" : ""}`, text: mark });
        line.createSpan({ text: `${order.indexOf(job) + 1}. ${job.name}: ${filled(job)}%` });
      }
    }
  };
}
