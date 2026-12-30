import { MARKS, type Today } from "./todayCore";

/** Today's to-do list on the front page. What's left stands out in the open, and what's done waits behind one tap. */
export function drawToday(box: HTMLElement): (today: Today) => void {
  let open = false;
  return ({ day, items }) => {
    box.empty();
    if (!items.length) return;
    const done = items.filter(({ mark }) => mark === "done"), left = items.filter(({ mark }) => mark !== "done");
    const head = box.createDiv({ cls: "gemini-helper-today-head" });
    head.createSpan({ text: "WORK PLAN" });
    head.createSpan({ text: day });
    const add = (to: HTMLElement, { name, mark }: Today["items"][number]) => {
      const row = to.createDiv({ cls: `gemini-helper-today-row is-${mark}` });
      row.createSpan({ text: MARKS[mark] });
      row.createSpan({ text: name });
    };
    // What's being worked on goes first.
    for (const item of [...left.filter(({ mark }) => mark === "now"), ...left.filter(({ mark }) => mark === "next")]) add(box, item);
    if (!done.length) return;
    const flip = box.createEl("button", { cls: "gemini-helper-today-done" });
    // The same big arrow as the one under the progress bar.
    const count = flip.createSpan(), arrow = flip.createDiv({ cls: "gemini-helper-meter-arrow" });
    const drawer = box.createDiv();
    for (const item of done) add(drawer, item);
    const show = () => {
      drawer.toggle(open);
      count.setText(`✅ ${done.length} of ${items.length} done`);
      arrow.setText(open ? "▲" : "▼");
      flip.setAttribute("aria-expanded", String(open));
    };
    flip.addEventListener("click", () => { open = !open; show(); });
    show();
  };
}
