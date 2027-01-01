import { cameraNow } from "./camera";
import { cameraFailed, cameraLight, cameraSays, cameraWhen } from "./cameraCore";
import { ANSWERS, answering, END_CALL, FAILED_SAVE, filled, going, isQuestion, lists, moving, NOTHING, openCount, questions, rolling, type Saved, SINGLE, status, STOPPING, stopped, TESTING, testing, working, WORKING, type Job } from "./metersCore";

/** Sends a question to the top. It gets the open ones too, so the note only keeps those. */
export type ToTop = (name: string, open: string[]) => Promise<void>;

/** One of his three permanent tracks: a box in the same style as the job boxes, one under the other, and always there (yes from Darren, Jan 1, 2027). Its words may take two lines, so nothing gets cut off. */
function drawKept(box: HTMLElement, name: string, light: string, state: string, more: string, look: "" | "waiting" | "stopped" | "resting", flash = false, rest = ""): HTMLElement {
  const bar = box.createDiv({ cls: "gemini-helper-thin-bar" });
  bar.addClass("is-kept");
  if (look) bar.addClass(`is-${look}`);
  const words = bar.createSpan({ text: `${name} ` });
  words.createSpan({ cls: flash ? "gemini-helper-moving" : "", text: light });
  words.appendText(rest + [state && ` ${state}`, more].filter(Boolean).join(", "));
  return bar;
}

/** The Rolling Save lane, with a steady green light while it's working, and a flashing red one when it stopped ("Some light, something.", Darren, Dec 31, 2026). */
function drawRolling(box: HTMLElement, saved: Saved | undefined): void {
  const { state, when, late: timer } = rolling(saved);
  // "When the save is complete, it should go red." (Darren, Dec 31, 2026). It was white before.
  const late = state === "resting" && saved?.closed ? "red" : timer, red = late === "red" || state === "stopped";
  const light = { working: "🟢", stopped: "🔴", resting: "⚪", yellow: "🟡" }[red ? "stopped" : late || state];
  const words = { working: "Continuous", stopped: saved?.failed ? FAILED_SAVE : "stopped", resting: saved ? STOPPING : "resting" }[state];
  // "and then under that says you should end the call" (Darren, Dec 31, 2026).
  const more = late === "red" && state === "resting" ? END_CALL : when;
  // The light goes in front of "Save", where it has always been.
  drawKept(box, "Rolling", light, words, more, red ? "stopped" : late === "yellow" ? "waiting" : state === "resting" ? "resting" : "", state === "stopped", " Save:");
}

/** The Camera lane, on top of Rolling Save ("Make another right above rolling save is the camera thing.", Darren, Dec 31, 2026). It turns red only when a picture really failed. */
function drawCamera(box: HTMLElement): void {
  const { state, last } = cameraNow(), failed = cameraFailed(state);
  drawKept(box, "Camera", cameraLight(state), cameraSays(state), cameraWhen(last), failed ? "stopped" : "", failed);
}

/** Whether his questions are open under the arrow. The bars get drawn again every few seconds, and this keeps them the way he left them. */
let unfolded = false;

/** The Q&A track, right under Rolling Save, so his permanent three are together. Its questions fold under its arrow as load bars, several at once, and each one can go to the top (Darren, Jan 1, 2027, 9:02 AM). */
function drawAnswers(box: HTMLElement, asked: Job[], saved: Saved | undefined, toTop?: ToTop): void {
  const { light, state } = answering(saved), late = asked.some(stopped), count = openCount(asked.length);
  const bar = drawKept(box, ANSWERS, light, state || count, state && count, late ? "stopped" : light === "🟡" ? "waiting" : "");
  if (!asked.length) return;
  bar.addClass("is-folder");
  bar.setAttrs({ role: "button", tabindex: "0" });
  const point = bar.createSpan({ cls: "gemini-helper-thin-point" });
  const list = box.createDiv({ cls: "gemini-helper-asked" });
  const show = () => {
    list.toggleClass("is-open", unfolded);
    point.setText(unfolded ? "▲" : "▼");
    bar.setAttribute("aria-expanded", String(unfolded));
  };
  // The bars sit inside the part that opens QUEUE, so a tap here stops here.
  const flip = (event: Event) => { event.stopPropagation(); unfolded = !unfolded; show(); };
  bar.addEventListener("click", flip);
  bar.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(event); } });
  asked.forEach((job, place) => {
    const one = drawThin(list, job);
    if (!place || !toTop) return;
    const button = one.createEl("button", { cls: "gemini-helper-thin-top", text: "⬆", attr: { type: "button", "aria-label": "Send to the top" } });
    button.addEventListener("keydown", event => { event.stopPropagation(); });
    button.addEventListener("click", event => {
      event.stopPropagation();
      button.disabled = true;
      toTop(job.name, asked.map(({ name }) => name)).catch((error: unknown) => {
        console.error("Couldn't move a question to the top", error);
        button.disabled = false;
        button.setText("❌");
      });
    });
  });
  show();
}

/** The testing track, under his permanent three. */
function drawTesting(box: HTMLElement, saved: Saved | undefined): void {
  const { light, name, state, when } = testing(saved), trouble = light === "🔴";
  const line = box.createDiv({ cls: "gemini-helper-job-line" });
  line.toggleClass("is-hold", light === "🟡");
  line.toggleClass("is-stopped", trouble);
  const head = line.createSpan({ cls: "gemini-helper-job-number", text: `${TESTING} ` });
  head.createSpan({ cls: trouble ? "gemini-helper-moving" : "", text: light });
  head.appendText(" ");
  if (name) line.appendText(`${name}, `);
  line.createSpan({ cls: "gemini-helper-job-state", text: state });
  if (when) line.appendText(`, ${when}`);
}

/** One thin bar: the job's name and its percent sit inside it. Green moves, yellow waits, red stopped. */
function drawThin(row: HTMLElement, job: Job): HTMLElement {
  const bar = row.createDiv({ cls: "gemini-helper-thin-bar", attr: { "aria-label": `${job.name}, ${filled(job)}%, ${status(job)}` } });
  bar.toggleClass("is-waiting", !!job.wait);
  bar.toggleClass("is-stopped", stopped(job));
  bar.createDiv({ cls: "gemini-helper-thin-fill" }).setCssStyles({ width: `${filled(job)}%` });
  bar.createSpan({ cls: "gemini-helper-thin-name", text: job.name });
  bar.createSpan({ text: `${filled(job)}%` });
  return bar;
}

/** The thin load bars, back from 0.1.181 (Darren, Jan 1, 2027), under the Camera, Rolling Save and Test and Launch lines. Jobs that run side by side share the top row, and the single track is one bar under it. Used on the Dashboard and the table. */
export function drawBars(box: HTMLElement, jobs: Job[], saved?: Saved, toTop?: ToTop, hidden: ReadonlySet<string> = new Set()): void {
  const kept = box.createDiv({ cls: "gemini-helper-thin-row" });
  drawCamera(kept);
  drawRolling(kept, saved);
  if (!hidden.has("q&a")) drawAnswers(kept, questions(jobs, saved), saved, toTop);
  if (!hidden.has(TESTING.toLowerCase())) drawTesting(box, saved);
  const tracks = going(jobs);
  for (const some of [tracks.filter(({ label }) => label !== SINGLE), tracks.filter(({ label }) => label === SINGLE)]) {
    if (!some.length) continue;
    const row = box.createDiv({ cls: "gemini-helper-thin-row" });
    for (const { jobs: [job] } of some) drawThin(row, job);
  }
}

/** The thin load bars, with every job under QUEUE. The AI lanes that were here are in the vault's Notes Archive, "The Old AI Lanes". */
export function drawMeter(box: HTMLElement, toTop?: ToTop): (jobs: Job[], saved?: Saved, hidden?: ReadonlySet<string>) => void {
  let parts: { lines: HTMLElement; arrow: HTMLElement; list: HTMLElement } | undefined;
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
    return { lines, arrow, list };
  };

  return (jobs, saved, hidden) => {
    parts ??= build();
    const { lines, arrow, list } = parts;
    // The Board does this job in the new vault, so its list stays shut and out of sight.
    const noQueue = !!hidden?.has("queue");
    arrow.toggle(!noQueue);
    list.toggle(!noQueue);
    const under = lists(jobs), order = under.flatMap(track => track.jobs), active = working(order.filter(job => !isQuestion(job)));
    lines.empty();
    drawBars(lines, jobs, saved, toTop, hidden);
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
