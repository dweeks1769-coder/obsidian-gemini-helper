import { Component, MarkdownRenderer, Menu, Modal, normalizePath, Notice, TFile, type App, type Plugin } from "obsidian";
import { PEOPLE, personFiles } from "../rooms/peopleFiles";
import { MOVES, openPeopleStage, type MoveId } from "../rooms/peopleStage";
import { claudeFolder } from "./phoneMap";
import { parseCards, readSpots, spotFor, toPixels, writeSpots, type Card, type Spot } from "./tableCore";

const TABLE = "Workspace/Table.md";
const SPOTS = "Workspace/Table Layout.json";
/** Farther than this and a tap was really a drag. */
const WOBBLE = 8;
const SAVE_MS = 1500;

interface Shown { card: Card; spot: Spot; box: HTMLElement; title: HTMLElement; body: HTMLElement; shrink: HTMLElement; toss: HTMLElement; /** Notes and pictures this card draws from. */ from: Set<string>; life: Component; turn: number }

/** The table, full screen. Claude puts cards up through his note, and they change here as the note syncs in. */
class TableScreen extends Modal {
  private readonly life = new Component();
  private readonly cards = new Map<string, Shown>();
  private spots = new Map<string, Spot>();
  private table!: HTMLElement;
  private status!: HTMLElement;
  private awayButton!: HTMLElement;
  private saving = 0;
  private reading: Promise<void> = Promise.resolve();
  private top = 1;
  private opened = false;
  private lastLift = 0;

  constructor(app: App, private readonly plugin: Plugin) { super(app); }

  private path(name: string): string { return normalizePath(`${claudeFolder(this.app)}/${name}`); }

  onOpen(): void {
    const { modalEl, contentEl, containerEl, app, life } = this;
    containerEl.addClass("gemini-helper-room-page");
    modalEl.addClasses(["gemini-helper-room", "gemini-helper-table"]);
    const bar = contentEl.createDiv({ cls: "gemini-helper-table-bar" });
    this.status = bar.createSpan({ text: "Setting the table..." });
    this.awayButton = bar.createEl("button");
    this.awayButton.addEventListener("click", () => { this.showAway(); });
    this.countAway();
    bar.createEl("button", { text: "Shrink all" }).addEventListener("click", () => { this.shrinkAll(); });
    bar.createEl("button", { text: "Leave" }).addEventListener("click", () => { this.close(); });
    this.table = contentEl.createDiv({ cls: "gemini-helper-table-top" });
    // Obsidian's own swipes would pull a side panel over the table.
    for (const type of ["touchstart", "touchmove", "touchend"] as const) {
      containerEl.addEventListener(type, event => { event.stopPropagation(); }, { passive: true });
    }
    life.load();
    const changed = (file: { path: string }) => {
      if (file.path === this.path(TABLE)) this.refresh();
      else for (const shown of this.cards.values()) if (shown.from.has(file.path)) this.fill(shown);
    };
    life.registerEvent(app.vault.on("create", changed));
    life.registerEvent(app.vault.on("modify", changed));
    life.registerDomEvent(this.table.ownerDocument.defaultView ?? window, "resize", () => { for (const shown of this.cards.values()) this.place(shown); });
    this.refresh();
  }

  onClose(): void {
    if (this.saving) { window.clearTimeout(this.saving); this.save(); }
    for (const { life } of this.cards.values()) life.unload();
    this.cards.clear();
    this.life.unload();
    this.contentEl.empty();
  }

  /** One look at a time, so two quick syncs can't deal the same card twice. */
  private refresh(): void {
    this.reading = this.reading.then(() => this.deal()).catch((error: unknown) => {
      console.error("Couldn't read the table", error);
      this.status.setText("The table couldn't be read. Tell Claude.");
    });
  }

  private async deal(): Promise<void> {
    const { vault } = this.app;
    if (!this.opened) {
      const path = this.path(SPOTS);
      this.spots = readSpots(await vault.adapter.exists(path) ? await vault.adapter.read(path) : "");
    }
    const file = vault.getAbstractFileByPath(this.path(TABLE));
    const cards = file instanceof TFile ? parseCards(await vault.read(file)) : [];
    if (!this.table.isConnected) return;
    const wanted = new Set(cards.map(({ id }) => id));
    for (const [id, { box, life }] of this.cards) if (!wanted.has(id)) { life.unload(); box.remove(); this.cards.delete(id); }
    for (const card of cards) {
      const shown = this.cards.get(card.id);
      if (!shown) { this.lay(card); continue; }
      if (shown.card.source === card.source) continue;
      shown.card = card;
      shown.title.setText(card.title);
      this.fill(shown);
      this.glow(shown);
    }
    this.opened = true;
    this.countAway();
    const time = new Date(file instanceof TFile ? file.stat.mtime : Date.now()).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    this.status.setText(cards.length ? `Last change ${time}` : "The table is empty. Claude hasn't put anything up.");
  }

  /** Puts a new card on the table. */
  private lay(card: Card): void {
    const box = this.table.createDiv({ cls: `gemini-helper-card is-${card.kind}` });
    const bar = box.createDiv({ cls: "gemini-helper-card-bar" });
    const title = bar.createDiv({ cls: "gemini-helper-card-title", text: card.title });
    const shrink = bar.createEl("button", { text: "–", attr: { "aria-label": `Shrink ${card.title}` } });
    const toss = bar.createEl("button", { text: "✕", attr: { "aria-label": `Put ${card.title} away` } });
    const body = box.createDiv({ cls: "gemini-helper-card-body" });
    const corner = box.createDiv({ cls: "gemini-helper-card-corner", attr: { "aria-label": `Resize ${card.title}` } });
    const shown: Shown = { card, spot: spotFor(card, this.spots), box, title, body, shrink, toss, from: new Set(), life: new Component(), turn: 0 };
    this.cards.set(card.id, shown);
    this.lift(shown);
    box.addEventListener("pointerdown", () => { this.lift(shown); }, true);
    // Fingers are followed by hand in drag(). A click with no finger just before it comes from a keyboard or VoiceOver.
    shrink.addEventListener("click", () => { if (Date.now() - this.lastLift > 700) this.size(shown, true); });
    toss.addEventListener("click", () => { if (Date.now() - this.lastLift > 700) this.putAway(shown); });
    this.drag(shown, bar, false);
    this.drag(shown, corner, true);
    this.place(shown);
    this.fill(shown);
    if (this.opened) this.glow(shown);
  }

  private lift({ box }: Shown): void { box.style.zIndex = String(++this.top); }

  private glow({ box }: Shown): void {
    box.removeClass("is-new");
    // Reading a size makes the browser notice the class went away, so the glow plays again.
    void box.offsetWidth;
    box.addClass("is-new");
  }

  private place({ spot, box }: Shown): void {
    const { clientWidth: width, clientHeight: height } = this.table;
    if (!width || !height) return;
    const at = toPixels(spot, { width, height });
    box.toggleClass("is-small", spot.small);
    box.toggle(!spot.away);
    box.setCssStyles({ left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, maxHeight: spot.small ? "" : `${height - at.top}px` });
  }

  private size(shown: Shown, small: boolean): void {
    shown.spot = { ...shown.spot, small };
    if (!small) shown.box.removeClass("is-new");
    this.place(shown);
    this.keep(shown);
    // A person only moves while there's room to see them.
    if (shown.card.kind === "person") this.fill(shown);
  }

  /** Off the table, never gone. Claude's note isn't touched, and Put away brings it back. */
  private putAway(shown: Shown): void {
    shown.spot = { ...shown.spot, away: true };
    this.keep(shown);
    this.settle(shown);
  }

  private away(): Shown[] { return Array.from(this.cards.values()).filter(({ spot }) => spot.away); }

  private countAway(): void {
    const count = this.away().length;
    this.awayButton.setText(`Put away (${count})`);
    this.awayButton.toggle(count > 0);
  }

  private showAway(): void {
    const menu = new Menu();
    for (const shown of this.away()) menu.addItem(item => item.setTitle(shown.card.title).setIcon("undo-2").onClick(() => {
      shown.spot = { ...shown.spot, away: false, small: false };
      this.lift(shown);
      this.keep(shown);
      this.settle(shown);
    }));
    const { left, bottom } = this.awayButton.getBoundingClientRect();
    menu.showAtPosition({ x: left, y: bottom + 4 }, this.awayButton.ownerDocument);
  }

  /** After a card leaves or comes back. A person stops moving while nobody can see them. */
  private settle(shown: Shown): void {
    this.place(shown);
    this.countAway();
    if (shown.card.kind === "person") this.fill(shown);
  }

  private shrinkAll(): void {
    const { clientWidth: width, clientHeight: height } = this.table;
    if (!width || !height) return;
    const step = 92, across = Math.max(1, Math.floor(width / step));
    Array.from(this.cards.values()).filter(({ spot }) => !spot.away).forEach((shown, i) => {
      shown.spot = { ...shown.spot, x: (i % across) * step / width, y: (height - step * (1 + Math.floor(i / across))) / height };
      this.size(shown, true);
    });
  }

  /** One finger moves a card by its bar, or resizes it by its corner. A tap on a small one opens it. */
  private drag(shown: Shown, handle: HTMLElement, resize: boolean): void {
    let grab: { id: number; x: number; y: number; from: Spot; moved: boolean; shrink: boolean; toss: boolean } | undefined;
    handle.addEventListener("pointerdown", event => {
      if (grab) return;
      event.preventDefault();
      const { clientWidth: width, clientHeight: height } = this.table;
      const { offsetLeft, offsetTop } = shown.box;
      grab = { id: event.pointerId, x: event.clientX, y: event.clientY, from: { ...shown.spot, x: offsetLeft / width, y: offsetTop / height }, moved: false, shrink: shown.shrink.contains(event.target as Node), toss: shown.toss.contains(event.target as Node) };
      try { handle.setPointerCapture(event.pointerId); } catch { /* the finger is already up */ }
    });
    handle.addEventListener("pointermove", event => {
      if (!grab || event.pointerId !== grab.id) return;
      const dx = event.clientX - grab.x, dy = event.clientY - grab.y;
      if (!grab.moved && Math.hypot(dx, dy) < WOBBLE) return;
      grab.moved = true;
      const { clientWidth: width, clientHeight: height } = this.table;
      const { from } = grab;
      shown.spot = resize ? { ...from, width: Math.max(0.3, Math.min(1, from.width + dx / width)) } : { ...from, x: from.x + dx / width, y: from.y + dy / height };
      this.place(shown);
    });
    const drop = (event: PointerEvent) => {
      if (!grab || event.pointerId !== grab.id) return;
      const { moved, shrink, toss } = grab;
      grab = undefined;
      this.lastLift = Date.now();
      if (moved) {
        // What's kept is where it really landed, not how far past the edge the finger went.
        if (!resize) shown.spot = { ...shown.spot, x: shown.box.offsetLeft / this.table.clientWidth, y: shown.box.offsetTop / this.table.clientHeight };
        this.keep(shown);
      } else if (event.type === "pointerup" && toss) this.putAway(shown);
      else if (event.type === "pointerup" && (shrink || shown.spot.small)) this.size(shown, !shown.spot.small);
    };
    for (const type of ["pointerup", "pointercancel"] as const) handle.addEventListener(type, drop);
  }

  /** His layout has a file of its own, so it can never clash with what Claude writes. */
  private keep({ card, spot }: Shown): void {
    this.spots.set(card.id, spot);
    window.clearTimeout(this.saving);
    this.saving = window.setTimeout(() => { this.save(); }, SAVE_MS);
  }

  private save(): void {
    this.saving = 0;
    this.app.vault.adapter.write(this.path(SPOTS), writeSpots(this.spots)).catch((error: unknown) => {
      console.error("Couldn't save the table", error);
      new Notice("Couldn't save where you moved things. Tell Claude.");
    });
  }

  private fill(shown: Shown): void {
    shown.life.unload();
    shown.life = new Component();
    shown.life.load();
    const turn = ++shown.turn;
    const work = shown.card.kind === "person" ? this.person(shown) : this.words(shown, turn);
    work.catch((error: unknown) => {
      if (turn !== shown.turn) return;
      shown.body.setText(`This card couldn't be drawn: ${error instanceof Error ? error.message : String(error)}`);
    });
  }

  /** Words, pictures and questions, or a whole note from the vault. */
  private async words(shown: Shown, turn: number): Promise<void> {
    const { app } = this, { card, life } = shown;
    let text = card.body, source = this.path(TABLE);
    shown.from.clear();
    if (card.kind === "note") {
      const file = app.metadataCache.getFirstLinkpathDest(card.file, source);
      if (!file) throw new Error(`there's no note called ${card.file || "anything"}`);
      shown.from.add(file.path);
      text = await app.vault.cachedRead(file);
      source = file.path;
    }
    // Drawn off to the side first, so the old words stay up until the new ones are ready.
    const fresh = createDiv();
    await MarkdownRenderer.render(app, text, fresh, source, life);
    if (turn !== shown.turn) return;
    const { scrollTop } = shown.body;
    shown.body.replaceChildren(fresh);
    shown.body.scrollTop = scrollTop;
  }

  /** One of the 3D people, moving. A finger spins them. */
  private async person({ card, spot, body, life }: Shown): Promise<void> {
    body.empty();
    if (spot.small || spot.away) return;
    const person = PEOPLE.find(({ name }) => name.toLowerCase() === card.who.toLowerCase());
    if (!person) throw new Error(`there's nobody called ${card.who || "anything"}`);
    const move = (MOVES.find(({ id, label }) => [id, label.toLowerCase()].includes(card.move.toLowerCase()))?.id ?? "idle") as MoveId;
    const view = body.createDiv({ cls: "gemini-helper-card-person" });
    const wait = body.createDiv({ cls: "gemini-helper-card-wait", text: `${person.name} is on the way...` });
    if (card.body) body.createDiv({ text: card.body });
    const stage = openPeopleStage(view.createEl("canvas"));
    const page = view.ownerDocument.defaultView ?? window;
    let frame = 0, started = 0, size = "", spin = 0.35, finger: { id: number; x: number } | undefined;
    life.register(() => { page.cancelAnimationFrame(frame); stage.close(); });
    view.addEventListener("pointerdown", event => { finger = { id: event.pointerId, x: event.clientX }; try { view.setPointerCapture(event.pointerId); } catch { /* already up */ } });
    view.addEventListener("pointermove", event => { if (finger?.id === event.pointerId) { spin -= (event.clientX - finger.x) * 0.011; finger.x = event.clientX; } });
    for (const type of ["pointerup", "pointercancel"] as const) view.addEventListener(type, () => { finger = undefined; });
    const loop = (now: number) => {
      frame = page.requestAnimationFrame(loop);
      if (!started) started = now;
      const { clientWidth: width, clientHeight: height } = view;
      if (!width || !height) return;
      if (`${width}x${height}` !== size) { size = `${width}x${height}`; stage.resize(width, height); }
      stage.draw((now - started) / 1000, { spin, tilt: 0.06, close: 0, style: 0, move });
    };
    frame = page.requestAnimationFrame(loop);
    try {
      await stage.show(await personFiles(this.plugin, person));
      wait.remove();
    } catch (error) { wait.setText(`${person.name} couldn't come: ${error instanceof Error ? error.message : String(error)}`); }
  }
}

/** The command, and what the Dashboard needs to draw its button. */
export function registerTable(plugin: Plugin): { title: string; name: string; open: () => void } {
  const title = "The table", open = () => { new TableScreen(plugin.app, plugin).open(); };
  plugin.addCommand({ id: "table", name: title, icon: "layout-dashboard", callback: open });
  return { title, name: "TABLE", open };
}
