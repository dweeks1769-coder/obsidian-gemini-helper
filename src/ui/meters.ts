import { filled, summary, type Job } from "./metersCore";

/** One bar for everything going on, cut into a piece for each job. Pieces keep their place, so a change slides instead of blinking. */
export function drawMeter(box: HTMLElement): (jobs: Job[]) => void {
  let parts: { words: HTMLElement; left: HTMLElement; right: HTMLElement; bar: HTMLElement; list: HTMLElement } | undefined;
  let open = false;
  const pieces = new Map<string, { piece: HTMLElement; fill: HTMLElement; number: HTMLElement }>();

  const build = () => {
    const words = box.createDiv({ cls: "gemini-helper-meter-words" });
    const left = words.createSpan(), right = words.createSpan();
    const bar = box.createDiv({ cls: "gemini-helper-meter-bar", attr: { role: "button", tabindex: "0", "aria-expanded": "false" } });
    // Sits right under the middle of the bar, so anyone can see there's more under it.
    const arrow = box.createDiv({ cls: "gemini-helper-meter-arrow" });
    arrow.createSpan({ text: "QUEUE" });
    const point = arrow.createSpan({ text: "▼" });
    const list = box.createDiv({ cls: "gemini-helper-meter-list" });
    // Names don't fit inside twelve little pieces, so a tap lists them.
    const flip = () => {
      open = !open;
      list.toggleClass("is-open", open);
      point.setText(open ? "▲" : "▼");
      bar.setAttribute("aria-expanded", String(open));
    };
    for (const part of [words, bar, arrow]) part.addEventListener("click", flip);
    bar.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(); } });
    return { words, left, right, bar, list };
  };

  return jobs => {
    if (!jobs.length) { box.empty(); parts = undefined; open = false; pieces.clear(); return; }
    parts ??= build();
    const { left, right, bar, list } = parts;
    const said = summary(jobs);
    left.setText(said.left);
    right.setText(said.right);
    bar.setAttribute("aria-label", `${said.left}, ${said.right}. Tap for the list`);
    for (const [name, { piece }] of pieces) if (!jobs.some(job => job.name === name)) { piece.remove(); pieces.delete(name); }
    list.empty();
    jobs.forEach((job, index) => {
      let shown = pieces.get(job.name);
      if (!shown) {
        const piece = createDiv({ cls: "gemini-helper-meter-piece" });
        shown = { piece, fill: piece.createDiv(), number: piece.createSpan() };
        pieces.set(job.name, shown);
      }
      if (bar.children[index] !== shown.piece) bar.insertBefore(shown.piece, bar.children[index] ?? null);
      const done = job.step === job.steps;
      // The same number is on its line in the list, so he can tell which piece is which.
      shown.number.setText(String(index + 1));
      shown.piece.toggleClass("is-done", done);
      shown.fill.setCssStyles({ width: `${filled(job)}%` });
      list.createDiv({ text: `${done ? "✅" : job.step ? "🔨" : "☐"} ${index + 1}. ${job.name}: ${done ? "done" : `${job.step} of ${job.steps}`}` });
    });
  };
}
