import { going, filled, lists, moving, NOTHING, status, summary, working, WORKING, type Job } from "./metersCore";

/** One bar for each job in the bundle and one for the single track, one under the other. All of them are under QUEUE. Pieces keep their place, so a change slides instead of blinking. */
export function drawMeter(box: HTMLElement): (jobs: Job[]) => void {
  let parts: { bar: HTMLElement; list: HTMLElement } | undefined;
  let open = false;
  const pieces = new Map<string, { column: HTMLElement; state: HTMLElement; piece: HTMLElement; fill: HTMLElement; number: HTMLElement; percent: HTMLElement }>();

  const build = () => {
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
    for (const part of [row, arrow]) part.addEventListener("click", flip);
    bar.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(); } });
    return { bar, list };
  };

  return jobs => {
    if (!jobs.length) { box.empty(); parts = undefined; open = false; pieces.clear(); return; }
    parts ??= build();
    const { bar, list } = parts;
    // The numbers follow the lists, so a job has the same number on its bar and under QUEUE.
    const under = lists(jobs), order = under.flatMap(track => track.jobs);
    const now = going(jobs), said = summary(now.flatMap(track => track.jobs)), active = working(jobs);
    bar.setAttribute("aria-label", `${said.left}, ${said.right}. Tap for the list`);
    for (const [name, { column }] of pieces) if (!now.some(track => track.jobs[0].name === name)) { column.remove(); pieces.delete(name); }
    list.empty();
    now.forEach((track, index) => {
      const [job] = track.jobs, sum = summary(track.jobs);
      let shown = pieces.get(job.name);
      if (!shown) {
        const column = createDiv({ cls: "gemini-helper-meter-column" });
        const state = column.createDiv({ cls: "gemini-helper-meter-state" }), piece = column.createDiv({ cls: "gemini-helper-meter-piece" });
        shown = { column, state, piece, fill: piece.createDiv(), percent: piece.createSpan(), number: piece.createSpan({ cls: "gemini-helper-meter-number" }) };
        pieces.set(job.name, shown);
      }
      if (bar.children[index] !== shown.column) bar.insertBefore(shown.column, bar.children[index] ?? null);
      // The number this job has in the queue, big and in the middle, instead of its name (Darren, Dec 30, 2026).
      // A track says which one it is instead ("in the progression bar itself", Darren, Dec 30, 2026), and the numbers go with the names.
      shown.number.setText(track.label || String(order.indexOf(job) + 1));
      // Every section says how far along it is (Darren, Dec 30, 2026).
      shown.percent.setText(sum.right);
      const waits = job.step < job.steps ? job.wait : undefined;
      const [mark, ...words] = status(job).split(" "), flash = moving(job) ? " gemini-helper-moving" : "";
      shown.state.empty();
      shown.state.createSpan({ cls: waits === "yes" ? "gemini-helper-mark gemini-helper-ask" : `gemini-helper-mark${flash}`, text: !waits && (job === active || track.label) ? WORKING : mark });
      shown.state.createSpan({ cls: "gemini-helper-meter-words", text: words.join(" ") });
      // What the job is, in blue, to the right of "In progress" (Darren, Dec 30, 2026).
      const names = shown.state.createSpan({ cls: "gemini-helper-meter-name" });
      for (const one of track.jobs) names.createDiv({ text: track.label ? `${order.indexOf(one) + 1}. ${one.name}` : one.name });
      // Green moves, yellow is on hold or waits for his yes, red is stopped. Only the question mark is purple (Darren, Dec 30, 2026).
      shown.column.toggleClass("is-yes", waits === "yes");
      shown.column.toggleClass("is-hold", waits === "hold");
      shown.column.toggleClass("is-stopped", waits === "needs attention");
      shown.piece.toggleClass("is-done", job.step === job.steps);
      shown.fill.setCssStyles({ width: sum.right });
    });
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
