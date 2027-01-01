import { Component, MarkdownRenderer, Modal, normalizePath, Notice, setIcon, TFile, type App, type Plugin } from "obsidian";
import { dutchFile } from "../rooms/people";
import { PEOPLE, personFiles } from "../rooms/peopleFiles";
import { MOVES, openPeopleStage, type MoveId } from "../rooms/peopleStage";
import { openThreeRoom, type Engine } from "../rooms/threeRoom";
import { zoomable, type Zoom } from "./cardZoom";
import { claudeFolder } from "./phoneMap";
import { covered, flicked, freeTile, listed, parseCards, readSpots, SHOWS, spotFor, tidyAround, TILE, toPixels, writeSpots, type Card, type Spot, type Step } from "./tableCore";
import { addTo, archiveTo, cardBlock, takeOut } from "./myCards";
import { keepPictures } from "./sendPicture";
import { tapTwice } from "./tapTwice";

interface Place { name: string; table: string; spots: string; mine: string; old: string }
const WORK: Place = { name: "Workbench", table: "Workspace/Table.md", spots: "Workspace/Table Layout.json", mine: "Workspace/My Cards.md", old: "Workspace/My Cards Archive.md" };
/** Where he plays: the 3D picture fills the table, and character sheets float over it as little squares (Darren, Jan 1, 2027). Its cards are its own, so work never shows up in a game. */
const GAME: Place = { name: "Game Table", table: "Workspace/Game Table.md", spots: "Workspace/Game Table Layout.json", mine: "Workspace/My Game Cards.md", old: "Workspace/My Game Cards Archive.md" };
/** Where the game table's picture is seen from: past the pillars, looking at the vault door. */
const SEAT = { x: 0, z: 1.5, turn: 0, tilt: 0, bob: 0, style: 0 };
/** Farther than this and a tap was really a drag. */
const WOBBLE = 5;
/** Held this long without moving, anywhere on a card, and it lifts, the way apps do on the Home Screen. Any sooner is a scroll or a spin. */
const HOLD_MS = 220;
const STEADY = 11;
const SAVE_MS = 1500;
const PICTURES = { words: "list-checks", note: "notebook-text", person: "person-standing" } as const;

interface Shown { card: Card; spot: Spot; box: HTMLElement; title: HTMLElement; body: HTMLElement; shrink: HTMLElement; toss: HTMLElement; /** Notes and pictures this card draws from. */ from: Set<string>; life: Component; turn: number; /** A person has none, since a finger spins them. */ zoom?: Zoom }

/** The table, full screen. Claude puts cards up through his note, and they change here as the note syncs in. */
class TableScreen extends Modal {
  private readonly life = new Component();
  private readonly cards = new Map<string, Shown>();
  private spots = new Map<string, Spot>();
  private table!: HTMLElement;
  private status!: HTMLElement;
  private cardsButton!: HTMLElement;
  private list!: HTMLElement;
  /** Drawers he opened on the list stay open while the table is up. */
  private readonly openDrawers = new Set<string>();
  private sheet: HTMLElement | undefined;
  private saving = 0;
  private reading: Promise<void> = Promise.resolve();
  private top = 1;
  private opened = false;
  private lastLift = 0;
  private lastHold = 0;

  /** Turns the game table's picture off. */
  private dark = () => { /* no picture */ };

  constructor(app: App, private readonly plugin: Plugin, private readonly where: Place = WORK) { super(app); }

  private path(name: string): string { return normalizePath(`${claudeFolder(this.app)}/${name}`); }

  onOpen(): void {
    const { modalEl, contentEl, containerEl, app, life } = this;
    containerEl.addClass("gemini-helper-room-page");
    modalEl.addClasses(["gemini-helper-room", "gemini-helper-table"]);
    const bar = contentEl.createDiv({ cls: "gemini-helper-table-bar" });
    this.cardsButton = bar.createEl("button", { attr: { "aria-expanded": "false" } });
    this.cardsButton.addEventListener("click", () => { this.showList(!this.list.hasClass("is-open")); });
    bar.createEl("button", { cls: "gemini-helper-table-close", text: "+", attr: { "aria-label": "Add a card of your own" } }).addEventListener("click", () => { this.addCard(); });
    bar.createEl("button", { text: "Tidy up" }).addEventListener("click", () => { this.tidyUp(); });
    bar.createEl("button", { text: "Shrink all" }).addEventListener("click", () => { this.shrinkAll(); });
    // The X on the right end closes it, the way other apps do.
    bar.createEl("button", { cls: "gemini-helper-table-close", text: "✕", attr: { "aria-label": `Close the ${this.where.name}` } }).addEventListener("click", () => { this.close(); });
    this.table = contentEl.createDiv({ cls: "gemini-helper-table-top" });
    // Only speaks up when there's nothing to see.
    this.status = contentEl.createDiv({ cls: "gemini-helper-table-status", text: `Setting up the ${this.where.name}...` });
    this.list = contentEl.createDiv({ cls: "gemini-helper-table-list" });
    // A tap anywhere else puts the list away.
    contentEl.addEventListener("pointerdown", event => {
      const on = event.target as Node;
      if (this.list.hasClass("is-open") && !this.list.contains(on) && !this.cardsButton.contains(on)) this.showList(false);
    }, true);
    this.countCards();
    // Obsidian's own swipes would pull a side panel over the table.
    for (const type of ["touchstart", "touchmove", "touchend"] as const) {
      containerEl.addEventListener(type, event => {
        event.stopPropagation();
        // Left alone, the phone takes a drag for one of its own halfway through, and the card stops dead.
        if (event.cancelable && (event.target as Element).closest?.(".gemini-helper-card-bar, .gemini-helper-card-grip, .gemini-helper-card-corner, .gemini-helper-card-person, .gemini-helper-card.is-held")) event.preventDefault();
      }, { passive: false });
    }
    life.load();
    const changed = (file: { path: string }) => {
      if (file.path === this.path(this.where.table) || file.path === this.path(this.where.mine)) this.refresh();
      else for (const shown of this.cards.values()) if (shown.from.has(file.path)) this.fill(shown);
    };
    life.registerEvent(app.vault.on("create", changed));
    life.registerEvent(app.vault.on("modify", changed));
    life.registerDomEvent(this.table.ownerDocument.defaultView ?? window, "resize", () => { for (const shown of this.cards.values()) this.place(shown); });
    if (this.where === GAME) this.light();
    this.refresh();
  }

  /** The moving 3D picture, under every card. Fingers go through it to the table. */
  private light(): void {
    const canvas = this.table.createEl("canvas", { cls: "gemini-helper-table-scene" });
    const page = canvas.ownerDocument.defaultView ?? window;
    const person = dutchFile(this.plugin);
    person.catch((error: unknown) => { console.error("The game table's person couldn't come, so the stand-in is walking", error); });
    let engine: Engine;
    try { engine = openThreeRoom(canvas, person); } catch (error) {
      canvas.remove();
      new Notice(`The 3D picture wouldn't open: ${error instanceof Error ? error.message : String(error)}`, 10_000);
      return;
    }
    let frame = 0, started = 0, size = "";
    const loop = (now: number) => {
      frame = page.requestAnimationFrame(loop);
      started ||= now;
      const { clientWidth: width, clientHeight: height } = this.table;
      if (!width || !height) return;
      if (`${width}x${height}` !== size) { size = `${width}x${height}`; engine.resize(width, height); }
      engine.draw((now - started) / 1000, SEAT);
    };
    frame = page.requestAnimationFrame(loop);
    this.dark = () => { page.cancelAnimationFrame(frame); engine.close(); canvas.remove(); };
  }

  onClose(): void {
    if (!this.contentEl.hasChildNodes()) return;
    this.dark();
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
      this.status.setText(`The ${this.where.name} couldn't be read. Tell Claude.`);
    });
  }

  private async deal(): Promise<void> {
    const { vault } = this.app;
    if (!this.opened) {
      const path = this.path(this.where.spots);
      this.spots = readSpots(await vault.adapter.exists(path) ? await vault.adapter.read(path) : "");
    }
    const cards: Card[] = [];
    for (const name of [this.where.table, this.where.mine]) {
      const file = vault.getAbstractFileByPath(this.path(name));
      if (file instanceof TFile) cards.push(...parseCards(await vault.read(file)));
    }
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
    this.countCards();
    this.status.setText(cards.length ? "" : this.where === GAME ? "" : "The Workbench is empty. Tap the plus to add a card.");
  }

  /** Puts a new card on the table. */
  private lay(card: Card): void {
    const box = this.table.createDiv({ cls: `gemini-helper-card is-${card.kind}` });
    const bar = box.createDiv({ cls: "gemini-helper-card-bar" });
    // What kind of thing it is, seen only on the little square.
    setIcon(bar.createDiv({ cls: "gemini-helper-card-icon" }), PICTURES[card.kind]);
    const title = bar.createDiv({ cls: "gemini-helper-card-title", text: card.title });
    const shrink = bar.createEl("button", { text: "–", attr: { "aria-label": `Shrink ${card.title}` } });
    const toss = bar.createEl("button", { text: "✕", attr: { "aria-label": `Put ${card.title} away` } });
    const body = box.createDiv({ cls: "gemini-helper-card-body" });
    const corner = box.createDiv({ cls: "gemini-helper-card-corner", attr: { "aria-label": `Resize ${card.title}` } });
    const shown: Shown = { card, spot: spotFor(card, this.spots), box, title, body, shrink, toss, from: new Set(), life: new Component(), turn: 0 };
    this.cards.set(card.id, shown);
    // Two fingers that just let go weren't a tap on what was under them.
    if (card.kind !== "person") shown.zoom = zoomable(body, { off: () => shown.spot.small || box.hasClass("is-held"), used: () => { this.lastHold = Date.now(); } });
    this.lift(shown);
    box.addEventListener("pointerdown", () => { this.lift(shown); }, true);
    // Fingers are followed by hand in drag(). A click with no finger just before it comes from a keyboard or VoiceOver.
    shrink.addEventListener("click", () => { if (Date.now() - this.lastLift > 700) this.size(shown, true); });
    toss.addEventListener("click", () => { if (Date.now() - this.lastLift > 700) this.putAway(shown); });
    this.drag(shown, bar, "move");
    this.drag(shown, corner, "stretch");
    this.drag(shown, box, "hold");
    // Letting go of a lifted card isn't a tap on whatever was under the finger.
    box.addEventListener("click", event => {
      if (Date.now() - this.lastHold > 400) return;
      event.preventDefault();
      event.stopPropagation();
    }, true);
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
    // A card near the bottom gets shorter instead of running off, so its corner can always be reached. Its words scroll.
    const tall = Math.min(at.tallest, height - at.top);
    box.toggleClass("is-small", spot.small);
    box.toggle(!spot.away);
    box.setCssStyles({ left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: !spot.small && spot.height ? `${tall}px` : "", maxHeight: spot.small ? "" : `${tall}px` });
  }

  private size(shown: Shown, small: boolean): void {
    // Its old place may be taken by now. A square under another one looks like it's gone (Darren, Dec 31, 2026: "Nothing's on my table.").
    if (small && (shown.spot.tileX === undefined || this.isCovered(shown))) shown.spot = { ...shown.spot, ...this.freeTile(shown) };
    shown.spot = { ...shown.spot, small };
    if (small) shown.zoom?.reset();
    if (!small) this.fitIn(shown);
    this.ease(shown);
    this.place(shown);
    this.keep(shown);
    // A person only moves while there's room to see them.
    if (shown.card.kind === "person") this.fill(shown);
  }

  /** Off the table, never gone. Claude's note isn't touched, and the list of cards brings it back. */
  private putAway(shown: Shown): void {
    shown.spot = { ...shown.spot, away: true };
    shown.zoom?.reset();
    this.keep(shown);
    this.settle(shown);
  }

  private countCards(): void {
    this.cardsButton.setText(`Cards (${this.cards.size}) ${this.list.hasClass("is-open") ? "▴" : "▾"}`);
    if (this.list.hasClass("is-open")) this.drawList();
  }

  private showList(open: boolean): void {
    this.list.toggleClass("is-open", open);
    this.cardsButton.setAttribute("aria-expanded", String(open));
    this.countCards();
  }

  /** Every card there is, on the table or put away. A tap brings one up. */
  private drawList(): void {
    const { list } = this;
    list.empty();
    const row = (shown: Shown, to: HTMLElement) => {
      const { card, spot } = shown;
      const line = to.createEl("button", { cls: "gemini-helper-table-row" });
      setIcon(line.createSpan({ cls: "gemini-helper-table-row-icon" }), PICTURES[card.kind]);
      line.createSpan({ cls: "gemini-helper-table-row-name", text: card.title });
      line.createSpan({ cls: "gemini-helper-table-row-where", text: spot.away ? "put away" : "on the bench" });
      line.addEventListener("click", () => { this.showList(false); this.bringUp(shown); });
    };
    // One tap clears the bench. Nothing is deleted, and a tap on a name brings it back (Darren, Dec 30, 2026: "How do I get rid of everything off my workbench?").
    const out = Array.from(this.cards.values()).filter(({ spot }) => !spot.away);
    if (out.length) list.createEl("button", { cls: "gemini-helper-table-row is-drawer", text: `Put all ${out.length} away` }).addEventListener("click", () => {
      this.showList(false);
      for (const shown of out) this.putAway(shown);
    });
    const { loose, drawers } = listed(Array.from(this.cards.values()));
    for (const shown of loose) row(shown, list);
    for (const [name, inside] of drawers) {
      const open = this.openDrawers.has(name);
      const head = list.createEl("button", { cls: "gemini-helper-table-row is-drawer", attr: { "aria-expanded": String(open) } });
      head.createSpan({ cls: "gemini-helper-table-row-name", text: `${name} (${inside.length})` });
      head.createSpan({ text: open ? "▴" : "▾" });
      head.addEventListener("click", () => {
        if (open) this.openDrawers.delete(name); else this.openDrawers.add(name);
        this.drawList();
      });
      if (open) for (const shown of inside) row(shown, list.createDiv({ cls: "gemini-helper-table-inside" }));
    }
    if (!this.cards.size) list.createDiv({ text: "No cards yet." });
  }

  /** Opens a card on top of the others, wherever it was. */
  private bringUp(shown: Shown): void {
    shown.spot = { ...shown.spot, away: false, small: false };
    this.fitIn(shown);
    this.lift(shown);
    this.keep(shown);
    this.settle(shown);
    this.glow(shown);
  }

  /** After a card leaves or comes back. A person stops moving while nobody can see them. */
  private settle(shown: Shown): void {
    this.place(shown);
    this.countCards();
    if (shown.card.kind === "person") this.fill(shown);
  }

  /** Where the other squares are. */
  private squares(but?: Shown): { left: number; top: number }[] {
    const table = { width: this.table.clientWidth, height: this.table.clientHeight };
    return Array.from(this.cards.values()).filter(shown => shown !== but && shown.spot.small && !shown.spot.away).map(({ spot }) => toPixels(spot, table));
  }

  private isCovered(shown: Shown): boolean {
    const table = { width: this.table.clientWidth, height: this.table.clientHeight };
    return covered(this.squares(shown), toPixels({ ...shown.spot, small: true }, table));
  }

  private freeTile(but?: Shown): { tileX: number; tileY: number } {
    return freeTile(this.squares(but), { width: this.table.clientWidth, height: this.table.clientHeight });
  }

  /** A card that opens near the bottom moves up, so all of it can be seen. */
  private fitIn(shown: Shown): void {
    const { spot, box } = shown;
    box.removeClass("is-new");
    const { width, tallest } = toPixels(spot, { width: this.table.clientWidth, height: this.table.clientHeight });
    shown.spot = { ...spot, x: Math.max(0, Math.min(spot.x, 1 - width / this.table.clientWidth)), y: Math.max(0, Math.min(spot.y, 1 - tallest / this.table.clientHeight)) };
  }

  /** Lets a card glide to its new place instead of jumping there. */
  private ease({ box }: Shown): void {
    box.addClass("is-gliding");
    window.setTimeout(() => { box.removeClass("is-gliding"); }, 240);
  }

  /** Every open card goes to a square, and all the squares line up along the bottom. */
  private shrinkAll(): void {
    if (!this.table.clientWidth || !this.table.clientHeight) return;
    const cards = Array.from(this.cards.values()).filter(({ spot }) => !spot.away);
    // Off the table first, so nobody's old place gets in the way.
    for (const shown of cards) shown.spot = { ...shown.spot, small: false };
    for (const shown of cards) {
      shown.spot = { ...shown.spot, ...this.freeTile(shown) };
      this.size(shown, true);
    }
  }

  /** Changes one of his notes, or starts it. */
  private async write(name: string, change: (text: string) => string): Promise<void> {
    const { vault } = this.app, file = vault.getAbstractFileByPath(this.path(name));
    if (file instanceof TFile) await vault.process(file, change);
    else await vault.create(this.path(name), change(""));
  }

  /** A small sheet for a card of his own: words, photos, or both. */
  private addCard(): void {
    if (this.sheet) { this.sheet.remove(); this.sheet = undefined; return; }
    this.showList(false);
    const sheet = this.sheet = this.contentEl.createDiv({ cls: "gemini-helper-table-add" });
    const close = () => { sheet.remove(); if (this.sheet === sheet) this.sheet = undefined; };
    const head = sheet.createDiv({ cls: "gemini-helper-table-add-head" });
    head.createSpan({ text: "NEW CARD" });
    head.createEl("button", { text: "✕", attr: { "aria-label": "Close without adding" } }).addEventListener("click", close);
    const box = sheet.createEl("textarea", { attr: { rows: "4", placeholder: "Type or talk. The first line is the card's name." } });
    const count = sheet.createDiv({ cls: "gemini-helper-table-add-count" });
    const row = sheet.createDiv({ cls: "gemini-helper-table-add-row" });
    const pictures: string[] = [];
    row.createEl("button", { text: "Add a photo" }).addEventListener("click", () => {
      keepPictures(this.app, sheet.ownerDocument, paths => { pictures.push(...paths); count.setText(pictures.length === 1 ? "✅ 1 photo added" : `✅ ${pictures.length} photos added`); });
    });
    row.createEl("button", { cls: "mod-cta", text: "Put it up" }).addEventListener("click", () => {
      const text = box.value.trim();
      if (!text && !pictures.length) { count.setText("Type something or add a photo first."); return; }
      const block = cardBlock({ text, pictures }, new Date());
      // The words stay in the box until the card is safely saved.
      this.write(this.where.mine, note => addTo(note, block)).then(close, (error: unknown) => { count.setText(`❌ It couldn't be saved: ${error instanceof Error ? error.message : String(error)}`); });
    });
  }

  /** Into the archive first and off the Workbench second, so a card can't get lost in between. */
  private archive(card: Card): void {
    const move = async () => {
      const { vault } = this.app, file = vault.getAbstractFileByPath(this.path(this.where.mine));
      const out = file instanceof TFile ? takeOut(await vault.read(file), card.source) : undefined;
      if (!out) throw new Error("the card wasn't in the note");
      await this.write(this.where.old, note => archiveTo(note, out.block, new Date()));
      await this.write(this.where.mine, note => takeOut(note, card.source)?.note ?? note);
      new Notice(`${card.title} is in the archive.`);
    };
    move().catch((error: unknown) => { new Notice(`❌ It couldn't be archived: ${error instanceof Error ? error.message : String(error)}`, 15_000); });
  }

  /** Lays the open cards out so none of them overlap, over a neat row of squares. Any that don't fit turn into squares too. */
  private tidyUp(): void {
    const { clientWidth: width, clientHeight: height } = this.table;
    if (!width || !height) return;
    const out = Array.from(this.cards.values()).filter(({ spot }) => !spot.away);
    // They keep the order they're in now, top to bottom.
    const open = out.filter(({ spot }) => !spot.small).sort((a, b) => a.box.offsetTop - b.box.offsetTop || a.box.offsetLeft - b.box.offsetLeft);
    const squares = out.filter(({ spot }) => spot.small);
    const { left, top } = this.table.getBoundingClientRect();
    const at = this.table.ownerDocument.querySelector(".gemini-helper-home-stack .is-house")?.getBoundingClientRect();
    const house = at?.height ? { left: at.left - left, top: at.top - top, right: at.right - left, bottom: at.bottom - top } : undefined;
    const across = Math.max(1, Math.floor((width + 6) / (TILE + 6)));
    const floor = (count: number) => height - Math.ceil(count / across) * (TILE + 6);
    let places = tidyAround(open.length, { width, height }, floor(squares.length), house);
    if (places.length < open.length) places = tidyAround(open.length, { width, height }, floor(squares.length + open.length - places.length), house);
    const extra = open.slice(places.length);
    // Off the table first, so nobody's old place gets in the way.
    for (const shown of [...squares, ...extra]) shown.spot = { ...shown.spot, small: false };
    for (const shown of [...squares, ...extra]) {
      shown.spot = { ...shown.spot, ...this.freeTile(shown) };
      this.size(shown, true);
    }
    places.forEach((place, index) => {
      const shown = open[index];
      shown.spot = { ...shown.spot, ...place };
      this.ease(shown);
      this.place(shown);
      this.keep(shown);
      if (shown.card.kind === "person") this.fill(shown);
    });
  }

  /** One finger moves a card by its bar, by the strip under a person, or by holding still on it anywhere, and resizes it by its corner. A tap on a small one opens it, and a quick flick sideways puts it away. */
  private drag(shown: Shown, handle: HTMLElement, how: "move" | "stretch" | "hold"): void {
    const { box } = shown;
    const resize = how === "stretch";
    let waiting: { id: number; x: number; y: number; timer: number } | undefined;
    const calm = () => { if (waiting) window.clearTimeout(waiting.timer); waiting = undefined; };
    let grab: { id: number; x: number; y: number; dx: number; dy: number; from: Spot; tall: number; moved: boolean; shrink: boolean; toss: boolean; trail: Step[] } | undefined;
    handle.addEventListener("pointerdown", event => {
      if (grab) return;
      if (how !== "hold") { event.preventDefault(); take(event); return; }
      calm();
      // A second finger is a pinch, not a hold.
      if (!event.isPrimary) return;
      // The other handles answer right away, and a typing box needs its own long press.
      if (shown.spot.small || (event.target as Element).closest(".gemini-helper-card-bar, .gemini-helper-card-grip, .gemini-helper-card-corner, input, textarea")) return;
      waiting = { id: event.pointerId, x: event.clientX, y: event.clientY, timer: window.setTimeout(() => {
        waiting = undefined;
        take(event);
        box.addClass("is-held");
      }, HOLD_MS) };
    });
    const take = (event: PointerEvent) => {
      const { clientWidth: width, clientHeight: height } = this.table;
      const on = (button: HTMLElement) => button.contains(event.target as Node);
      grab = {
        id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0,
        from: shown.spot.small ? { ...shown.spot, tileX: box.offsetLeft / width, tileY: box.offsetTop / height } : { ...shown.spot, x: box.offsetLeft / width, y: box.offsetTop / height },
        tall: box.offsetHeight / height,
        moved: false, shrink: on(shown.shrink), toss: on(shown.toss), trail: [{ x: event.clientX, y: event.clientY, at: event.timeStamp }],
      };
      try { handle.setPointerCapture(event.pointerId); } catch { /* the finger is already up */ }
    };
    handle.addEventListener("pointermove", event => {
      if (waiting?.id === event.pointerId && Math.hypot(event.clientX - waiting.x, event.clientY - waiting.y) > STEADY) calm();
      if (!grab || event.pointerId !== grab.id) return;
      grab.dx = event.clientX - grab.x;
      grab.dy = event.clientY - grab.y;
      grab.trail = [...grab.trail.slice(-7), { x: event.clientX, y: event.clientY, at: event.timeStamp }];
      if (!grab.moved && Math.hypot(grab.dx, grab.dy) < WOBBLE) return;
      grab.moved = true;
      if (resize) {
        shown.spot = { ...grab.from, width: Math.max(0.45, Math.min(1 - grab.from.x, grab.from.width + grab.dx / this.table.clientWidth)), height: Math.max(0.15, 112 / this.table.clientHeight, Math.min(1 - grab.from.y, grab.tall + grab.dy / this.table.clientHeight)) };
        this.place(shown);
        return;
      }
      // Sliding the finished picture of a card is light work. Laying the card out again at every step is what made it stiff.
      box.addClass("is-held");
      box.setCssStyles({ transform: `translate3d(${grab.dx}px, ${grab.dy}px, 0)` });
    });
    const drop = (event: PointerEvent) => {
      if (waiting?.id === event.pointerId) calm();
      if (!grab || event.pointerId !== grab.id) return;
      const { moved, shrink, toss, dx, dy, from, trail } = grab;
      grab = undefined;
      this.lastLift = Date.now();
      if (how === "hold") this.lastHold = this.lastLift;
      box.removeClass("is-held");
      const { clientWidth: width, clientHeight: height } = this.table;
      if (moved && !resize) {
        const flick = event.type === "pointerup" ? flicked([...trail, { x: event.clientX, y: event.clientY, at: event.timeStamp }]) : 0;
        // Dragged almost all the way off counts as putting it away. Anything less stays where he left it.
        const left = box.offsetLeft + dx, right = left + box.offsetWidth, edge = from.small ? box.offsetWidth / 2 : SHOWS / 4;
        if (flick || right < edge || left > width - edge) { this.fly(shown, flick || (right < edge ? -1 : 1), dx, dy); return; }
        const land = (x: number, y: number): Spot => from.small ? { ...from, tileX: x, tileY: y } : { ...from, x, y };
        shown.spot = land((from.small ? from.tileX ?? 0 : from.x) + dx / width, (from.small ? from.tileY ?? 0 : from.y) + dy / height);
        this.place(shown);
        box.setCssStyles({ transform: "" });
        // What's kept is where it really landed, not how far past the edge the finger went.
        shown.spot = land(box.offsetLeft / width, box.offsetTop / height);
      }
      if (moved) this.keep(shown);
      else if (how === "hold") return;
      else if (event.type !== "pointerup") return;
      else if (toss) this.putAway(shown);
      else if (shrink || shown.spot.small) this.size(shown, !shown.spot.small);
    };
    for (const type of ["pointerup", "pointercancel"] as const) handle.addEventListener(type, drop);
  }

  /** Lets him see where a flicked card went before it's put away. */
  private fly(shown: Shown, way: number, dx: number, dy: number): void {
    const { box } = shown;
    box.addClass("is-flying");
    box.setCssStyles({ transform: `translate3d(${dx + way * this.table.clientWidth}px, ${dy}px, 0)` });
    window.setTimeout(() => {
      box.removeClass("is-flying");
      box.setCssStyles({ transform: "" });
      if (this.cards.get(shown.card.id) === shown) this.putAway(shown);
    }, 200);
  }

  /** His layout has a file of its own, so it can never clash with what Claude writes. */
  private keep({ card, spot }: Shown): void {
    this.spots.set(card.id, spot);
    window.clearTimeout(this.saving);
    this.saving = window.setTimeout(() => { this.save(); }, SAVE_MS);
  }

  private save(): void {
    this.saving = 0;
    this.app.vault.adapter.write(this.path(this.where.spots), writeSpots(this.spots)).catch((error: unknown) => {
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
    let text = card.body, source = this.path(this.where.table);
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
    if (card.id.startsWith("mine-")) {
      const old = fresh.createEl("button", { cls: "gemini-helper-card-archive", text: "Archive this card" });
      tapTwice(old, () => { this.archive(card); }, 5000, "Tap again to archive it");
    }
    shown.body.replaceChildren(fresh);
    shown.zoom?.redrawn();
    shown.body.scrollTop = scrollTop;
  }

  /** One of the 3D people, moving. A finger spins them. */
  private async person(shown: Shown): Promise<void> {
    const { card, spot, body, box, life } = shown;
    body.empty();
    if (spot.small || spot.away) return;
    const person = PEOPLE.find(({ name }) => name.toLowerCase() === card.who.toLowerCase());
    if (!person) throw new Error(`there's nobody called ${card.who || "anything"}`);
    const move = (MOVES.find(({ id, label }) => [id, label.toLowerCase()].includes(card.move.toLowerCase()))?.id ?? "idle") as MoveId;
    const view = body.createDiv({ cls: "gemini-helper-card-person" });
    const wait = body.createDiv({ cls: "gemini-helper-card-wait", text: `${person.name} is on the way...` });
    // There's always a strip under a person to grab, since a finger on the person spins them.
    this.drag(shown, body.createDiv({ cls: "gemini-helper-card-grip", text: card.body || "Grab here to move" }), "move");
    const stage = openPeopleStage(view.createEl("canvas"));
    const page = view.ownerDocument.defaultView ?? window;
    let frame = 0, started = 0, size = "", spin = 0.35, finger: { id: number; x: number } | undefined;
    life.register(() => { page.cancelAnimationFrame(frame); stage.close(); });
    view.addEventListener("pointerdown", event => { finger = { id: event.pointerId, x: event.clientX }; try { view.setPointerCapture(event.pointerId); } catch { /* already up */ } });
    view.addEventListener("pointermove", event => { if (finger?.id === event.pointerId && !box.hasClass("is-held")) { spin -= (event.clientX - finger.x) * 0.011; finger.x = event.clientX; } });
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
export function registerTable(plugin: Plugin): { title: string; name: string; open: () => void; play: () => void } {
  const title = "Workbench", show = (where: Place) => {
    up?.close();
    up = new TableScreen(plugin.app, plugin, where);
    up.open();
  };
  const open = () => { show(WORK); }, play = () => { show(GAME); };
  // A table whose engine has gone can't do anything, so it never stays up without one.
  let up: TableScreen | undefined;
  plugin.register(() => { up?.close(); });
  plugin.addCommand({ id: "table", name: title, icon: "layout-dashboard", callback: open });
  plugin.addCommand({ id: "game-table", name: GAME.name, icon: "dices", callback: play });
  return { title, name: "WORKBENCH", open, play };
}
