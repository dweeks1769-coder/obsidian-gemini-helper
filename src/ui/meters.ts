import { cameraNow } from "./camera";
import { cameraFailed, cameraLight, cameraSays, cameraWhen } from "./cameraCore";
import { AIS, END_CALL, FAILED_SAVE, filled, lists, moving, NOTHING, rolling, type Backlog, type Lane, type Saved, WORK_JOBS, sentence, status, STOPPING, stopped, TESTING, testing, working, WORKING, type Job } from "./metersCore";

/** One job, one line: "Car test, in progress, updated 30 seconds ago" (Darren, Dec 31, 2026). Only what it's doing gets a color: green moves, yellow waits, purple needs his yes, red is trouble. */
export function drawLine(box: HTMLElement, job: Job, ai: string): void {
  const { name, state, when } = sentence(job);
  const line = box.createDiv({ cls: "gemini-helper-job-line" });
  line.toggleClass("is-hold", job.wait === "hold" && job.step < job.steps);
  line.toggleClass("is-yes", job.wait === "yes" && job.step < job.steps);
  line.toggleClass("is-stopped", stopped(job));
  line.createSpan({ cls: "gemini-helper-job-number", text: `${ai}: ` });
  line.appendText(`${name}, `);
  line.createSpan({ cls: "gemini-helper-job-state", text: state });
  if (when) line.appendText(`, ${when}`);
}

/** The Rolling Save lane, with a steady green light while it's working, and a flashing red one when it stopped ("Some light, something.", Darren, Dec 31, 2026). */
function drawRolling(box: HTMLElement, saved: Saved | undefined): HTMLElement {
  const { state, when, late: timer } = rolling(saved);
  // "When the save is complete, it should go red." (Darren, Dec 31, 2026). It was white before.
  const late = state === "resting" && saved?.closed ? "red" : timer;
  const line = box.createDiv({ cls: "gemini-helper-job-line" });
  line.toggleClass("is-resting", state === "resting" && !late);
  line.toggleClass("is-hold", late === "yellow");
  line.toggleClass("is-late", late === "red");
  line.toggleClass("is-stopped", state === "stopped");
  // The light goes in front of "Save", so "Rolling" lines up with the names under it.
  const name = line.createSpan({ cls: "gemini-helper-job-number", text: "Rolling " });
  name.createSpan({ cls: state === "stopped" ? "gemini-helper-moving" : "", text: { working: "🟢", stopped: "🔴", resting: "⚪", yellow: "🟡" }[late === "red" || state === "stopped" ? "stopped" : late || state] });
  name.appendText(" Save: ");
  line.createSpan({ cls: "gemini-helper-job-state", text: { working: "Continuous", stopped: saved?.failed ? FAILED_SAVE : "stopped", resting: saved ? STOPPING : "resting" }[state] });
  if (when) line.appendText(`, ${when}`);
  // "and then under that says you should end the call" (Darren, Dec 31, 2026).
  if (late === "red" && state === "resting") line.createDiv({ cls: "gemini-helper-job-state", text: END_CALL });
  return line;
}

/** Rolling Save with its own backlog under an arrow. With nothing waiting it's only the line. */
function drawSaves(box: HTMLElement, saved: Saved | undefined, saves: Job[]): void {
  if (!saves.length) { drawRolling(box, saved); return; }
  const isOpen = opened.has(SAVES);
  const row = box.createDiv({ attr: { role: "button", tabindex: "0", "aria-expanded": String(isOpen) } });
  row.setCssStyles({ display: "flex", gap: "8px", cursor: "pointer" });
  const words = row.createDiv();
  words.setCssStyles({ flex: "1 1 0", minWidth: "0" });
  drawRolling(words, saved);
  const arrow = row.createDiv({ cls: "gemini-helper-job-line", text: isOpen ? "▲" : "▼" });
  arrow.setCssStyles({ flex: "none", minWidth: "36px", textAlign: "right" });
  const under = box.createDiv();
  under.setCssStyles({ paddingLeft: "14px", display: isOpen ? "block" : "none" });
  saves.forEach((job, index) => { drawLine(under, job, String(index + 1)); });
  makeFlip(row, arrow, under, SAVES);
}

/** A tap opens or closes one box. */
function makeFlip(row: HTMLElement, arrow: HTMLElement, under: HTMLElement, name: string): void {
  const flip = (event: Event) => {
    // Only this box. Without it the tap would open QUEUE too.
    event.stopPropagation();
    const now = !opened.has(name);
    if (now) opened.add(name);
    else opened.delete(name);
    under.setCssStyles({ display: now ? "block" : "none" });
    arrow.setText(now ? "▲" : "▼");
    row.setAttribute("aria-expanded", String(now));
  };
  row.addEventListener("click", flip);
  row.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(event); } });
}

/** The Camera lane, on top of Rolling Save ("Make another right above rolling save is the camera thing.", Darren, Dec 31, 2026). It turns red only when a picture really failed. */
function drawCamera(box: HTMLElement): void {
  const { state, last } = cameraNow(), when = cameraWhen(last), failed = cameraFailed(state);
  const line = box.createDiv({ cls: "gemini-helper-job-line" });
  line.toggleClass("is-stopped", failed);
  line.createSpan({ cls: "gemini-helper-job-number", text: "Camera " }).createSpan({ cls: failed ? "gemini-helper-moving" : "", text: cameraLight(state) });
  line.appendText(" ");
  line.createSpan({ cls: "gemini-helper-job-state", text: cameraSays(state) });
  if (when) line.appendText(`, ${when}`);
}

/** The testing track, right under Rolling Save. */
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

/** The boxes he has open. The lines get drawn again every few seconds, so they're remembered here and stay open. */
const SAVES = "Rolling Save";
const opened = new Set<string>([AIS[0]]);

/** What's backed up for one AI, numbered, with the short name and its description under it. */
function drawBox(box: HTMLElement, { ai, backed, tracks }: Lane): void {
  // Under Claude: the single track for jobs that touch each other, then the bundle tracks ("the little arrow pops down and everything shows me what it's working on." Darren, Dec 31, 2026).
  if (ai === AIS[0]) {
    for (const { label, job } of tracks) drawLine(box, job, label);
    return;
  }
  if (!backed.length) box.createDiv({ cls: "gemini-helper-job-line", text: NOTHING });
  for (const { label, jobs } of backed) {
    box.createDiv({ cls: "gemini-helper-job-line" }).createSpan({ cls: "gemini-helper-job-number", text: `${label}: ${jobs.length}` });
    jobs.forEach(({ name }, index) => {
      const cut = name.indexOf(": ");
      const line = box.createDiv({ cls: "gemini-helper-job-line", text: `${index + 1}. ${cut < 0 ? name : name.slice(0, cut)}` });
      if (cut >= 0) line.createDiv({ cls: "gemini-helper-job-role", text: name.slice(cut + 2) });
    });
  }
}

/** The Camera lane, the Rolling Save lane, then the four lanes by name, each with what that AI is doing right now and an arrow for its backlog. Used on the Dashboard and the table. */
export function drawTracks(box: HTMLElement, some: Lane[], saved?: Saved, saves: Job[] = []): void {
  drawCamera(box);
  drawSaves(box, saved, saves);
  drawTesting(box, saved);
  for (const lane of some) {
    const { ai, doing, tracks } = lane, isOpen = opened.has(ai);
    const row = box.createDiv({ attr: { role: "button", tabindex: "0", "aria-expanded": String(isOpen) } });
    row.setCssStyles({ display: "flex", gap: "8px", cursor: "pointer" });
    const words = row.createDiv();
    words.setCssStyles({ flex: "1 1 0", minWidth: "0" });
    // Claude's tracks are under his arrow, so his own line is only the name.
    const own = ai === AIS[0];
    if (!own && tracks.length) tracks.forEach(({ label, job }, index) => { drawLine(words, job, index ? label : `${ai}: ${label}`); });
    else {
      const line = words.createDiv({ cls: "gemini-helper-job-line" });
      line.createSpan({ cls: "gemini-helper-job-number", text: `${ai}: ` });
      if (!own || !tracks.length) line.appendText(doing || NOTHING);
    }
    // Once for each AI, under its last line.
    if (WORK_JOBS[ai]) words.lastElementChild?.createDiv({ cls: "gemini-helper-job-role", text: WORK_JOBS[ai] });
    const arrow = row.createDiv({ cls: "gemini-helper-job-line", text: isOpen ? "▲" : "▼" });
    arrow.setCssStyles({ flex: "none", minWidth: "36px", textAlign: "right" });
    const under = box.createDiv();
    under.setCssStyles({ paddingLeft: "14px", display: isOpen ? "block" : "none" });
    drawBox(under, lane);
    makeFlip(row, arrow, under, ai);
  }
}

/** The four lanes, one line of text for each, with every job under QUEUE. The old bars are in the vault's Notes Archive, "Old Load Bars". */
export function drawMeter(box: HTMLElement): (jobs: Job[], some: Lane[], saved?: Saved, behind?: Backlog, saves?: Job[]) => void {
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

  return (jobs, some, saved, behind, saves) => {
    if (!jobs.length) { box.empty(); parts = undefined; open = false; return; }
    parts ??= build();
    const { lines, list } = parts;
    const under = lists(jobs), order = under.flatMap(track => track.jobs), active = working(order);
    lines.empty();
    drawTracks(lines, some, saved, saves);
    if (behind) {
      const row = (label: string, text: string) => {
        const line = lines.createDiv({ cls: "gemini-helper-job-line" });
        line.createSpan({ cls: "gemini-helper-job-number", text: label });
        line.appendText(text);
        return line;
      };
      row("Backlog ", behind.count);
      // Small letters, one to a line, so all of them fit without crowding the lanes.
      for (const { label, names } of behind.waiting) {
        const line = row(label, "");
        names.forEach((name, index) => { line.createDiv({ cls: "gemini-helper-job-role", text: `${index + 1}. ${name}` }); });
      }
    }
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
