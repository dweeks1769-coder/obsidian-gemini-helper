import { filled, summary, type Job } from "./metersCore";

/** One plain bar for the job at the top of the list. He tests one thing at a time, and a row of numbered pieces was an eyesore (Darren, Dec 29, 2026). The rest wait under QUEUE. */
export function drawMeter(box: HTMLElement): (jobs: Job[]) => void {
  let parts: { words: HTMLElement; left: HTMLElement; right: HTMLElement; fill: HTMLElement; bar: HTMLElement; list: HTMLElement } | undefined;
  let open = false;

  const build = () => {
    const words = box.createDiv({ cls: "gemini-helper-meter-words" });
    const left = words.createSpan(), right = words.createSpan();
    const bar = box.createDiv({ cls: "gemini-helper-meter-bar", attr: { role: "button", tabindex: "0", "aria-expanded": "false" } });
    const fill = bar.createDiv({ cls: "gemini-helper-meter-piece" }).createDiv();
    // Sits right under the middle of the bar, so anyone can see there's more under it.
    const arrow = box.createDiv({ cls: "gemini-helper-meter-arrow" });
    arrow.createSpan({ text: "QUEUE" });
    const point = arrow.createSpan({ text: "▼" });
    const list = box.createDiv({ cls: "gemini-helper-meter-list" });
    // A tap lists every job.
    const flip = () => {
      open = !open;
      list.toggleClass("is-open", open);
      point.setText(open ? "▲" : "▼");
      bar.setAttribute("aria-expanded", String(open));
    };
    for (const part of [words, bar, arrow]) part.addEventListener("click", flip);
    bar.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(); } });
    return { words, left, right, fill, bar, list };
  };

  return jobs => {
    if (!jobs.length) { box.empty(); parts = undefined; open = false; return; }
    parts ??= build();
    const { left, right, fill, bar, list } = parts;
    const said = summary(jobs);
    left.setText(said.left);
    right.setText(said.right);
    bar.setAttribute("aria-label", `${said.left}, ${said.right}. Tap for the list`);
    fill.setCssStyles({ width: `${filled(jobs[0])}%` });
    list.empty();
    jobs.forEach((job, index) => {
      const done = job.step === job.steps;
      list.createDiv({ text: `${done ? "✅" : job.step ? "🔨" : "☐"} ${index + 1}. ${job.name}: ${done ? "done" : `${job.step} of ${job.steps}`}` });
    });
  };
}
