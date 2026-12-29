import { Modal, Notice, type App, type Plugin } from "obsidian";
import { PEOPLE, personFiles, type Person } from "./peopleFiles";
import { MOVES, openPeopleStage, type MoveId, type PeopleStage } from "./peopleStage";
import { STYLES } from "./roomPlan";

const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Pick a person, pick a move. One finger spins them and two fingers bring them closer. */
class PeopleScreen extends Modal {
  private stage: PeopleStage | undefined;
  private frame = 0;
  private page: Window = window;

  constructor(app: App, private readonly plugin: Plugin) { super(app); }

  onOpen(): void {
    const { modalEl, contentEl, containerEl } = this;
    containerEl.addClass("gemini-helper-room-page");
    modalEl.addClasses(["gemini-helper-room", "gemini-helper-people"]);
    const view = contentEl.createDiv({ cls: "gemini-helper-people-view gemini-helper-room-stage" });
    const bar = contentEl.createDiv({ cls: "gemini-helper-room-bar" });
    const status = bar.createSpan({ text: "One finger spins. Two fingers bring them closer." });
    const styleButton = bar.createEl("button", { text: STYLES[0] });
    bar.createEl("button", { text: "Leave" }).addEventListener("click", () => { this.close(); });
    const panel = contentEl.createDiv({ cls: "gemini-helper-people-panel" });
    const who = panel.createDiv({ cls: "gemini-helper-people-who" }), what = panel.createDiv({ cls: "gemini-helper-people-what" });

    let style = 0, spin = 0.35, tilt = 0.06, close = 0;
    let move: MoveId = "idle";
    styleButton.addEventListener("click", () => { style = (style + 1) % STYLES.length; styleButton.setText(STYLES[style]); });

    const canvas = view.createEl("canvas");
    try { this.stage = openPeopleStage(canvas); } catch (error) {
      new Notice(`The people page wouldn't open: ${error instanceof Error ? error.message : String(error)}`, 10_000);
      return;
    }
    const stage = this.stage;

    const mark = (group: HTMLElement, button: HTMLElement) => {
      for (const one of Array.from(group.children)) { one.toggleClass("is-picked", one === button); one.setAttribute("aria-pressed", String(one === button)); }
    };
    let pick = 0;
    const show = async (person: Person, button: HTMLElement) => {
      const mine = ++pick;
      mark(who, button);
      status.setText(`${person.name} is on the way...`);
      try {
        const files = await personFiles(this.plugin, person);
        if (mine !== pick || this.stage !== stage) return;
        await stage.show(files);
        if (mine === pick) status.setText(person.name);
      } catch (error) {
        if (mine !== pick || this.stage !== stage) return;
        status.setText(`${person.name} couldn't come. Tap the name to try again.`);
        new Notice(`${person.name} couldn't come: ${error instanceof Error ? error.message : String(error)}`, 10_000);
      }
    };
    const people = PEOPLE.map(person => {
      const button = who.createEl("button", { text: person.name });
      button.addEventListener("click", () => { void show(person, button); });
      return { person, button };
    });
    for (const { id, label } of MOVES) {
      const button = what.createEl("button", { text: label });
      button.addEventListener("click", () => { move = id; mark(what, button); });
      if (id === move) mark(what, button);
    }
    void show(people[0].person, people[0].button);

    const fingers = new Map<number, { x: number; y: number }>();
    const apart = () => { const [a, b] = Array.from(fingers.values()); return Math.hypot(a.x - b.x, a.y - b.y); };
    view.addEventListener("pointerdown", event => {
      event.preventDefault();
      if (fingers.size < 2) fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      try { view.setPointerCapture(event.pointerId); } catch { /* the finger is already up */ }
    });
    view.addEventListener("pointermove", event => {
      const finger = fingers.get(event.pointerId);
      if (!finger) return;
      const dx = event.clientX - finger.x, dy = event.clientY - finger.y;
      const before = fingers.size === 2 ? apart() : 0;
      finger.x = event.clientX;
      finger.y = event.clientY;
      if (fingers.size === 2) close = limit(close + (apart() - before) / 260, 0, 1);
      else { spin -= dx * 0.011; tilt = limit(tilt + dy * 0.005, -0.15, 0.9); }
    });
    for (const type of ["pointerup", "pointercancel"] as const) view.addEventListener(type, event => { fingers.delete(event.pointerId); });
    view.addEventListener("wheel", event => { event.preventDefault(); close = limit(close - event.deltaY / 900, 0, 1); }, { passive: false });
    // Obsidian's own swipes would pull a side panel over the page.
    for (const type of ["touchstart", "touchmove", "touchend"] as const) {
      containerEl.addEventListener(type, event => {
        event.stopPropagation();
        if (type === "touchmove" && !panel.contains(event.target as Node)) event.preventDefault();
      }, { passive: false });
    }

    this.page = view.ownerDocument.defaultView ?? window;
    let size = "", started = 0;
    const loop = (now: number) => {
      if (this.stage !== stage) return;
      this.frame = this.page.requestAnimationFrame(loop);
      if (!started) started = now;
      const { clientWidth: width, clientHeight: height } = view;
      if (!width || !height) return;
      if (`${width}x${height}` !== size) { size = `${width}x${height}`; stage.resize(width, height); }
      stage.draw((now - started) / 1000, { spin, tilt, close, style, move });
    };
    this.frame = this.page.requestAnimationFrame(loop);
  }

  onClose(): void {
    this.page.cancelAnimationFrame(this.frame);
    const stage = this.stage;
    this.stage = undefined;
    const left = stage?.close();
    if (left && left !== "nothing") console.warn(`The people page left ${left} behind`);
    this.contentEl.empty();
  }
}

/** The command, and what the Dashboard needs to draw its button. */
export function registerPeople(plugin: Plugin): { title: string; name: string; open: () => void } {
  const title = "People", open = () => { new PeopleScreen(plugin.app, plugin).open(); };
  plugin.addCommand({ id: "people", name: title, icon: "users", callback: open });
  return { title, name: title, open };
}
