import { Modal, normalizePath, Notice, type App, type Plugin } from "obsidian";
import { claudeFolder } from "../ui/phoneMap";
import { allLine, BEHIND, CROWD_VIEW, crowdLine, CrowdRun, type Ending } from "./crowdPlan";
import { guardAt, reportLine, SPEED, START, STYLES, walk } from "./roomPlan";
import { openBabylonRoom } from "./babylonRoom";
import { openLittleRoom } from "./littleRoom";
import { dutchFile } from "./people";
import { registerPeople } from "./peopleScreen";
import { openThreeRoom, type Engine } from "./threeRoom";

const LOG = "Workspace/Room Tests.md";
const TRIPS = 10;
const REST_MS = 15_000;
/** Writing to the log starts a sync a few seconds later. This lets it finish before anything is timed. */
const READY_MS = 10_000;
const pause = (ms: number) => new Promise<void>(resolve => { window.setTimeout(resolve, ms); });

/** Claude reads this, so nobody has to read numbers out loud. */
async function log(app: App, lines: string[]): Promise<void> {
  const { adapter } = app.vault;
  const path = normalizePath(`${claudeFolder(app)}/${LOG}`);
  const folder = path.slice(0, path.lastIndexOf("/"));
  if (!await adapter.exists(folder)) await app.vault.createFolder(folder);
  const before = await adapter.exists(path) ? await adapter.read(path) : "# ROOM TESTS\n";
  const when = new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
  await adapter.write(path, `${before.trimEnd()}\n\n**${when}**\n\n${lines.join("\n")}\n`);
}

/** The test room, full screen. Left thumb walks, right thumb looks. */
class RoomScreen extends Modal {
  private engine: Engine | undefined;
  private frame = 0;
  private stop = () => { /* nothing running yet */ };

  constructor(
    app: App,
    private readonly engineName: string,
    private readonly open3D: (canvas: HTMLCanvasElement) => Engine,
    /** False keeps the crowd test out of this room. */
    private readonly compares = true,
    /** Set when the crowd test should start and leave by itself. It hears true if he left before it was done. */
    private readonly after?: (left: boolean) => void,
  ) { super(app); }

  onOpen(): void {
    const { modalEl, contentEl, containerEl } = this;
    containerEl.addClass("gemini-helper-room-page");
    modalEl.addClass("gemini-helper-room");
    const stage = contentEl.createDiv({ cls: "gemini-helper-room-stage" });
    const bar = contentEl.createDiv({ cls: "gemini-helper-room-bar" });
    const speed = bar.createSpan({ text: this.engineName });
    let style = 0;
    const styleButton = bar.createEl("button", { text: STYLES[0] });
    styleButton.addEventListener("click", () => { style = (style + 1) % STYLES.length; styleButton.setText(STYLES[style]); });
    const tripsButton = bar.createEl("button", { text: "In and out x10" });
    const crowdButton = this.compares ? bar.createEl("button", { text: "Crowd test" }) : undefined;
    bar.createEl("button", { text: "Leave" }).addEventListener("click", () => { this.close(); });
    stage.createDiv({ cls: "gemini-helper-room-hint", text: "Left thumb walks. Right thumb looks." });

    const doc = stage.ownerDocument;
    const page = doc.defaultView ?? window;
    let me = { x: START.x, z: START.z }, turn = START.turn, tilt = 0, step = 0;
    let push = { x: 0, y: 0 };
    const fingers = new Map<number, { x: number; y: number; side: "walk" | "look" }>();
    stage.addEventListener("pointerdown", event => {
      event.preventDefault();
      const { left, width } = stage.getBoundingClientRect();
      const taken = Array.from(fingers.values()).some(({ side }) => side === "walk");
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, side: event.clientX - left < width / 2 && !taken ? "walk" : "look" });
      stage.querySelector(".gemini-helper-room-hint")?.remove();
      try { stage.setPointerCapture(event.pointerId); } catch { /* the finger is already up */ }
    });
    stage.addEventListener("pointermove", event => {
      const finger = fingers.get(event.pointerId);
      if (!finger) return;
      const dx = event.clientX - finger.x, dy = event.clientY - finger.y;
      if (finger.side === "walk") {
        const far = Math.max(1, Math.hypot(dx, dy) / 55);
        push = { x: dx / 55 / far, y: dy / 55 / far };
      } else {
        turn -= dx * 0.006;
        tilt = Math.max(-1.1, Math.min(1.1, tilt - dy * 0.005));
        finger.x = event.clientX;
        finger.y = event.clientY;
      }
    });
    const lift = (event: PointerEvent) => {
      if (fingers.get(event.pointerId)?.side === "walk") push = { x: 0, y: 0 };
      fingers.delete(event.pointerId);
    };
    for (const type of ["pointerup", "pointercancel"] as const) stage.addEventListener(type, lift);
    // Obsidian's own swipes would pull a side panel over the room.
    for (const type of ["touchstart", "touchmove", "touchend"] as const) {
      containerEl.addEventListener(type, event => { event.stopPropagation(); if (type === "touchmove") event.preventDefault(); }, { passive: false });
    }

    let started = 0, last = 0, frames = 0, slowest = 0, spent = 0, shown = 0, since = 0;
    let ready: Promise<void> | undefined;
    // The crowd test while it runs, and what to do when it's over.
    let test: { run: CrowdRun; started: number; over: () => void } | undefined;
    const begin = () => {
      const canvas = stage.createEl("canvas");
      const engine = this.open3D(canvas);
      this.engine = engine;
      // Some engines need a moment to start. Nothing counts until this one can draw.
      let awake = !engine.ready;
      ready = engine.ready?.then(() => { awake = true; });
      ready?.catch(error => { if (this.engine === engine) fail(error); });
      let size = "", opened = 0;
      last = 0;
      const loop = (now: number) => {
        if (this.engine !== engine) return;
        this.frame = page.requestAnimationFrame(loop);
        if (!started) started = now;
        if (!opened && awake) opened = now;
        const gap = last ? now - last : 0;
        last = now;
        // The first half second is loading, and a long gap means he left the app.
        if (!test && opened && gap && gap < 1000 && now - opened > 500) { frames++; spent += gap; slowest = Math.max(slowest, gap); }
        const { clientWidth: width, clientHeight: height } = stage;
        if (`${width}x${height}` !== size && width && height) { size = `${width}x${height}`; engine.resize(width, height); }
        if (test) { crowdPicture(now, engine, test); return; }
        const move = Math.min(gap, 100) / 1000 * SPEED;
        const seconds = (now - started) / 1000;
        const forward = -push.y * move, side = push.x * move;
        me = walk(me, side * Math.cos(turn) - forward * Math.sin(turn), -side * Math.sin(turn) - forward * Math.cos(turn), guardAt(seconds));
        step += Math.hypot(push.x, push.y) * move;
        engine.draw(seconds, { ...me, turn, tilt, bob: Math.sin(step * 4.2) * 0.035, style });
        shown++;
        if (now - since > 1000) { speed.setText(`${this.engineName}: ${Math.round(shown * 1000 / (now - since))} a second`); shown = 0; since = now; }
      };
      this.frame = page.requestAnimationFrame(loop);
      return () => {
        page.cancelAnimationFrame(this.frame);
        this.engine = undefined;
        const left = engine.close();
        canvas.remove();
        return left;
      };
    };
    /** One screen refresh of the crowd test. Every engine gets the same view, the same style and the same clock. */
    const crowdPicture = (now: number, engine: Engine, going: NonNullable<typeof test>) => {
      const { crowd } = engine, { run, over } = going;
      if (!crowd || run.ending) return;
      const stop = (why: Ending) => { run.end(why); over(); };
      try {
        if (!crowd.alive()) { stop("lost"); return; }
        if (!going.started) { going.started = now; crowd.fill(0, 0); }
        // When the graphics chip falls behind, the picture waits, so only finished work counts.
        const drew = crowd.behind() < BEHIND;
        if (drew) engine.draw((now - going.started) / 1000, CROWD_VIEW);
        const next = run.tick(now, drew, crowd.ready());
        if (next === "done") over();
        if (next !== "add") return;
        crowd.fill(run.guards, run.junk);
        speed.setText(`${this.engineName}: ${run.guards} guards, ${Math.round(run.rows[run.rows.length - 1].rate)} a second`);
      } catch (error) {
        console.error("The crowd test broke", error);
        stop("broke");
      }
    };
    const fail = (error: unknown) => {
      const why = error instanceof Error ? error.message : String(error);
      new Notice(`The room wouldn't open: ${why}`, 10_000);
      log(this.app, [`- ${this.engineName}: ❌ wouldn't open: ${why}`]).catch((problem: unknown) => { console.error("Couldn't write the room log", problem); });
    };
    let end: (() => string) | undefined;
    let done = false, lastLeft = "nothing";
    try { end = begin(); } catch (error) { fail(error); }

    const busy = (on: boolean) => { for (const button of [styleButton, tripsButton, crowdButton]) if (button) button.disabled = on; };
    const crowdTest = async () => {
      // A fresh room every time, so nothing from before counts for or against this engine.
      end?.();
      end = undefined;
      await pause(500);
      if (done) return;
      const run = new CrowdRun();
      end = begin();
      await ready;
      if (done) return;
      await new Promise<void>(over => { test = { run, started: 0, over }; });
      const left = end?.() ?? lastLeft;
      end = undefined;
      test = undefined;
      await log(this.app, [crowdLine(this.engineName, run, left)]);
      if (done || this.after) return;
      new Notice("The crowd test is done.");
      await pause(500);
      if (!done) end = begin();
    };
    const startCrowd = () => {
      if (!end || !crowdButton) return;
      busy(true);
      crowdButton.setText("Testing...");
      stage.querySelector(".gemini-helper-room-hint")?.remove();
      crowdTest().catch(fail).finally(() => {
        test = undefined;
        busy(false);
        crowdButton.setText("Crowd test");
        if (!this.after) return;
        const left = done;
        this.close();
        this.after(left);
      });
    };
    crowdButton?.addEventListener("click", startCrowd);
    if (this.after) { if (end) startCrowd(); else this.after(false); }

    tripsButton.addEventListener("click", () => {
      if (!end) return;
      busy(true);
      const trips = async () => {
        let made = 0;
        for (; made < TRIPS && !done; made++) {
          end?.();
          end = undefined;
          await pause(250);
          if (done) break;
          end = begin();
          await ready;
          tripsButton.setText(`${made + 1} of ${TRIPS}`);
          await pause(1200);
        }
        await log(this.app, [`- ${this.engineName}: in and out ${made} of ${TRIPS} times${made === TRIPS ? ", nothing closed" : ", stopped early"}`]);
        new Notice(`In and out ${made} of ${TRIPS} times.`);
      };
      trips().catch(fail).finally(() => { busy(false); tripsButton.setText("In and out x10"); });
    });

    this.stop = () => {
      done = true;
      const left = end?.();
      end = undefined;
      if (test) {
        lastLeft = left ?? "nothing";
        test.run.end("left");
        test.over();
      }
      if (left === undefined || spent < 2000) return;
      log(this.app, [reportLine({ engine: this.engineName, seconds: spent / 1000, frames, slowest, left })])
        .catch((error: unknown) => { console.error("Couldn't write the room log", error); });
    };
  }

  onClose(): void {
    this.stop();
    this.contentEl.empty();
  }
}

/** A box on the Dashboard. One with an `under` waits in that drawer instead of standing out in the open. */
export interface Door { title: string; name: string; open: () => void; under?: string }

interface Room { id: string; title: string; name: string; open3D: (canvas: HTMLCanvasElement) => Engine; compares?: boolean; /** What its box on the Dashboard says, if not its name. */ label?: string; /** The Dashboard drawer it waits in. */ under?: string }

/** One command for each engine's room. They open the same way, so the test is fair. */
export function registerRooms(plugin: Plugin): Door[] {
  const rooms: Room[] = [
    { id: "test-room-three", title: "Test room: 3JS", name: "three.js", label: "Test room", under: "3JS", open3D: openThreeRoom },
    { id: "test-room-little", title: "Test room: LittleJS", name: "LittleJS", open3D: openLittleRoom, under: "MORE" },
    { id: "test-room-babylon", title: "Test room: Babylon Lite", name: "Babylon Lite", open3D: openBabylonRoom, under: "MORE" },
    // Kept apart from the speed tests, so all three engines are compared with the same stand-in.
    { id: "test-room-dutch", title: "Test room: the real Dutch", name: "Real Dutch", under: "3JS", compares: false, open3D: (canvas: HTMLCanvasElement) => {
      const file = dutchFile(plugin);
      file.catch((error: unknown) => { new Notice(`Dutch couldn't come, so the stand-in is walking: ${error instanceof Error ? error.message : String(error)}`, 10_000); });
      return openThreeRoom(canvas, file);
    } },
  ];
  // One tap for the whole comparison: each engine's crowd test in turn, with a rest so the next one starts cooler.
  let running = false;
  const testAll = async () => {
    if (running) return;
    running = true;
    const fair = rooms.filter(({ compares = true }) => compares);
    const { version } = plugin.manifest, tested: string[] = [];
    let stopped: string | undefined = "and it never got going";
    try {
      // Written first, so a run that takes the whole app down still leaves a mark.
      await log(plugin.app, [`- TEST ALL, RPG Engine ${version}: started`]);
      new Notice("Hands off, please. The tests start in a few seconds.", READY_MS);
      await pause(READY_MS);
      // The phone is warmer for the later ones, so a different engine goes first each time.
      const first = Math.floor(Math.random() * fair.length);
      for (let i = 0; i < fair.length; i++) {
        const { name, open3D } = fair[(first + i) % fair.length];
        if (i) { new Notice(`Resting the phone, then ${name}.`, REST_MS); await pause(REST_MS); }
        const left = await new Promise<boolean>(after => { new RoomScreen(plugin.app, name, open3D, true, after).open(); });
        if (left) { stopped = `because the room was left during ${name}`; return; }
        tested.push(name);
      }
      stopped = undefined;
    } catch (error) {
      stopped = `because it broke: ${error instanceof Error ? error.message : String(error)}`;
      throw error;
    } finally {
      running = false;
      await log(plugin.app, [allLine(version, tested, fair.length, stopped)]);
      // The house sends the log a few seconds after it changes.
      new Notice(`${stopped ? "⚠️ The tests stopped early." : "✅ All the tests are done."} The results go to Claude by themselves.`, 15_000);
    }
  };
  const openAll = () => { testAll().catch((error: unknown) => { console.error("The crowd tests broke", error); }); };
  const allTitle = "Test room: crowd test for every engine";
  plugin.addCommand({ id: "test-room-all", name: allTitle, icon: "users", callback: openAll });

  const doors = rooms.map(({ id, title, name, open3D, compares, label, under }: Room) => {
    const open = () => { new RoomScreen(plugin.app, name, open3D, compares).open(); };
    plugin.addCommand({ id, name: title, icon: "box", callback: open });
    return { title, name: label ?? name, open, under };
  });
  return [...doors, { ...registerPeople(plugin), under: "3JS" }, { title: allTitle, name: "Test all", open: openAll }];
}
