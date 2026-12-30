import { filled, going, summary, type Job } from "./metersCore";

/** One bar, cut into a section for each job going, three at most. One job is one plain bar. The rest wait under QUEUE. Pieces keep their place, so a change slides instead of blinking. */
export function drawMeter(box: HTMLElement): (jobs: Job[]) => void {
  let parts: { words: HTMLElement; left: HTMLElement; right: HTMLElement; bar: HTMLElement; list: HTMLElement } | undefined;
  let open = false;
  const pieces = new Map<string, { piece: HTMLElement; fill: HTMLElement; number: HTMLElement; percent: HTMLElement }>();

  const build = () => {
    const words = box.createDiv({ cls: "gemini-helper-meter-words" });
    const left = words.createSpan();
    const row = box.createDiv({ cls: "gemini-helper-meter-row" });
    const bar = row.createDiv({ cls: "gemini-helper-meter-bar", attr: { role: "button", tabindex: "0", "aria-expanded": "false" } });
    // How much of what's going is done, right at the end of the bar.
    const right = row.createSpan();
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
    for (const part of [words, row, arrow]) part.addEventListener("click", flip);
    bar.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(); } });
    return { words, left, right, bar, list };
  };

  return jobs => {
    if (!jobs.length) { box.empty(); parts = undefined; open = false; pieces.clear(); return; }
    parts ??= build();
    const { left, right, bar, list } = parts;
    const now = going(jobs), said = summary(now);
    left.setText(said.left);
    right.setText(said.right);
    bar.setAttribute("aria-label", `${said.left}, ${said.right}. Tap for the list`);
    for (const [name, { piece }] of pieces) if (!now.some(job => job.name === name)) { piece.remove(); pieces.delete(name); }
    list.empty();
    now.forEach((job, index) => {
      let shown = pieces.get(job.name);
      if (!shown) {
        const piece = createDiv({ cls: "gemini-helper-meter-piece" });
        shown = { piece, fill: piece.createDiv(), percent: piece.createSpan(), number: piece.createSpan({ cls: "gemini-helper-meter-number" }) };
        pieces.set(job.name, shown);
      }
      if (bar.children[index] !== shown.piece) bar.insertBefore(shown.piece, bar.children[index] ?? null);
      // The same number is on its line in the list. One bar by itself doesn't need one.
      shown.number.setText(now.length > 1 ? String(index + 1) : "");
      // Every section says how far along it is (Darren, Dec 30, 2026).
      shown.percent.setText(`${filled(job)}%`);
      shown.piece.toggleClass("is-done", job.step === job.steps);
      shown.fill.setCssStyles({ width: `${filled(job)}%` });
    });
    jobs.forEach((job, index) => {
      const done = job.step === job.steps;
      list.createDiv({ text: `${done ? "✅" : job.step ? "🔨" : "☐"} ${index + 1}. ${job.name}: ${done ? "done" : `${job.step} of ${job.steps}`}` });
    });
  };
}
