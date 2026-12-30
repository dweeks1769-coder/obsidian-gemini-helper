import type { Meter } from "./metersCore";

/** Bars that fill in by themselves. Each keeps its place on the page, so a change slides instead of blinking. */
export function drawMeters(box: HTMLElement): (meters: Meter[]) => void {
  const rows = new Map<string, { row: HTMLElement; label: HTMLElement; note: HTMLElement; bar: HTMLElement; fill: HTMLElement }>();
  return meters => {
    for (const [id, { row }] of rows) if (!meters.some(meter => meter.id === id)) { row.remove(); rows.delete(id); }
    for (const meter of meters) {
      let shown = rows.get(meter.id);
      if (!shown) {
        const row = createDiv({ cls: `gemini-helper-meter is-${meter.id}` });
        // The job in hand is always on top.
        if (meter.id === "now") box.prepend(row); else box.append(row);
        const words = row.createDiv({ cls: "gemini-helper-meter-words" });
        const label = words.createSpan(), note = words.createSpan();
        const bar = row.createDiv({ cls: "gemini-helper-meter-bar", attr: { role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100" } });
        shown = { row, label, note, bar, fill: bar.createDiv() };
        rows.set(meter.id, shown);
      }
      shown.label.setText(meter.label);
      shown.note.setText(meter.note);
      shown.bar.setAttribute("aria-label", meter.label);
      shown.bar.setAttribute("aria-valuenow", String(meter.percent));
      shown.fill.setCssStyles({ width: `${meter.percent}%` });
      shown.row.toggleClass("is-moving", meter.id === "now" && meter.percent < 100);
    }
  };
}
