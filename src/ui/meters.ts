import { filled, going, moving, status, summary, working, WORKING, type Job } from "./metersCore";

/** One plain bar, for the one job going. All of them are under QUEUE. Pieces keep their place, so a change slides instead of blinking. */
export function drawMeter(box: HTMLElement): (jobs: Job[]) => void {
  let parts: { words: HTMLElement; left: HTMLElement; right: HTMLElement; bar: HTMLElement; list: HTMLElement } | undefined;
  let open = false;
  const pieces = new Map<string, { column: HTMLElement; state: HTMLElement; piece: HTMLElement; fill: HTMLElement; number: HTMLElement; percent: HTMLElement; name: HTMLElement }>();

  const build = () => {
    const words = box.createDiv({ cls: "gemini-helper-meter-words" });
    // The jobs going on the left, and how much of all of them is done on the right.
    const left = words.createSpan(), right = words.createSpan();
    const row = box.createDiv({ cls: "gemini-helper-meter-row" });
    const bar = row.createDiv({ cls: "gemini-helper-meter-bar", attr: { role: "button", tabindex: "0", "aria-expanded": "false" } });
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
    const now = going(jobs), said = summary(now), active = working(jobs);
    left.setText(said.left);
    right.setText(said.right);
    bar.setAttribute("aria-label", `${said.left}, ${said.right}. Tap for the list`);
    for (const [name, { column }] of pieces) if (!now.some(job => job.name === name)) { column.remove(); pieces.delete(name); }
    list.empty();
    now.forEach((job, index) => {
      let shown = pieces.get(job.name);
      if (!shown) {
        const column = createDiv({ cls: "gemini-helper-meter-column" });
        const state = column.createDiv({ cls: "gemini-helper-meter-state" }), piece = column.createDiv({ cls: "gemini-helper-meter-piece" });
        shown = { column, state, piece, fill: piece.createDiv(), percent: piece.createSpan(), number: piece.createSpan({ cls: "gemini-helper-meter-number" }), name: piece.createSpan({ cls: "gemini-helper-meter-name" }) };
        pieces.set(job.name, shown);
      }
      if (bar.children[index] !== shown.column) bar.insertBefore(shown.column, bar.children[index] ?? null);
      // The same number is on its line in the list. One bar by itself doesn't need one.
      shown.number.setText(now.length > 1 ? String(index + 1) : "");
      // The job's name, big, inside the bar (Darren, Dec 30, 2026).
      shown.name.setText(job.name);
      // Every section says how far along it is (Darren, Dec 30, 2026).
      shown.percent.setText(`${filled(job)}%`);
      const waits = job.step < job.steps ? job.wait : undefined;
      const [mark, ...words] = status(job).split(" "), flash = moving(job) ? " gemini-helper-moving" : "";
      shown.state.empty();
      shown.state.createSpan({ cls: waits === "yes" ? "gemini-helper-mark gemini-helper-ask" : `gemini-helper-mark${flash}`, text: job === active ? WORKING : mark });
      shown.state.createSpan({ text: words.join(" ") });
      // Green moves, yellow is on hold or waits for his yes, red is stopped. Only the question mark is purple (Darren, Dec 30, 2026).
      shown.column.toggleClass("is-yes", waits === "yes");
      shown.column.toggleClass("is-hold", waits === "hold");
      shown.column.toggleClass("is-stopped", waits === "needs attention");
      shown.piece.toggleClass("is-done", job.step === job.steps);
      shown.fill.setCssStyles({ width: `${filled(job)}%` });
    });
    jobs.forEach((job, index) => {
      // The symbol has a place of its own on the left, so no words ever run under it.
      const line = list.createDiv({ cls: "gemini-helper-meter-line" });
      const mark = job === active ? WORKING : status(job).split(" ")[0];
      line.createSpan({ cls: mark === "?" ? "gemini-helper-mark gemini-helper-ask" : `gemini-helper-mark${moving(job) ? " gemini-helper-moving" : ""}`, text: mark });
      line.createSpan({ text: `${index + 1}. ${job.name}: ${filled(job)}%` });
    });
  };
}
