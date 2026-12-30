import { drawMark } from "./tools";
import { MARKS, type Today } from "./todayCore";

export interface Fold { title: string; isFolded: () => boolean; fold: (value: boolean) => void }

/** A day's to-do list on the front page. A tap on its top folds it down to one line. What's left stands out in the open, and what's done waits behind one tap. */
export function drawToday(box: HTMLElement, { title, isFolded, fold }: Fold): (today: Today) => void {
  let open = false;
  const draw = ({ day, items }: Today) => {
    box.empty();
    if (!items.length) return;
    const done = items.filter(({ mark }) => mark === "done"), left = items.filter(({ mark }) => mark !== "done");
    const folded = isFolded();
    box.toggleClass("is-folded", folded);
    const head = box.createEl("button", { cls: "gemini-helper-today-head", attr: { "aria-expanded": String(!folded), "aria-label": `${folded ? "Open" : "Fold"} ${title}, ${day}` } });
    // The date on top, and the name under it in bigger letters, with the same arrow as the queue.
    const above = head.createDiv({ cls: "gemini-helper-today-day" });
    above.createSpan({ text: day });
    if (folded) above.createSpan({ text: done.length ? `${done.length} of ${items.length} done` : `${items.length} to do` });
    const name = head.createDiv({ cls: "gemini-helper-today-name" });
    name.createSpan({ text: title });
    name.createSpan({ cls: "gemini-helper-today-fold", text: folded ? "▼" : "▲" });
    head.addEventListener("click", () => { fold(!folded); draw({ day, items }); });
    if (folded) return;
    const add = (to: HTMLElement, { name, mark }: Today["items"][number]) => {
      const row = to.createDiv({ cls: `gemini-helper-today-row is-${mark}` });
      drawMark(row.createSpan({ cls: "gemini-helper-mark" }), MARKS[mark]);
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
  return draw;
}
