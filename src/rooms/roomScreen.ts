import { Modal, normalizePath, Notice, type App, type Plugin } from "obsidian";
import { claudeFolder } from "../ui/phoneMap";
import { guardAt, reportLine, SPEED, START, STYLES, walk } from "./roomPlan";
import { openBabylonRoom } from "./babylonRoom";
import { openLittleRoom } from "./littleRoom";
import { dutchFile } from "./people";
import { openThreeRoom, type Engine } from "./threeRoom";

const LOG = "Workspace/Room Tests.md";
const TRIPS = 10;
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

  constructor(app: App, private readonly engineName: string, private readonly open3D: (canvas: HTMLCanvasElement) => Engine) { super(app); }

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
        if (opened && gap && gap < 1000 && now - opened > 500) { frames++; spent += gap; slowest = Math.max(slowest, gap); }
        const { clientWidth: width, clientHeight: height } = stage;
        if (`${width}x${height}` !== size && width && height) { size = `${width}x${height}`; engine.resize(width, height); }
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
    const fail = (error: unknown) => {
      const why = error instanceof Error ? error.message : String(error);
      new Notice(`The room wouldn't open: ${why}`, 10_000);
      log(this.app, [`- ${this.engineName}: ❌ wouldn't open: ${why}`]).catch((problem: unknown) => { console.error("Couldn't write the room log", problem); });
    };
    let end: (() => string) | undefined;
    let done = false;
    try { end = begin(); } catch (error) { fail(error); }

    tripsButton.addEventListener("click", () => {
      if (!end) return;
      tripsButton.disabled = true;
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
      trips().catch(fail).finally(() => { tripsButton.disabled = false; tripsButton.setText("In and out x10"); });
    });

    this.stop = () => {
      done = true;
      const left = end?.();
      end = undefined;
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

/** One command for each engine's room. They open the same way, so the test is fair. */
export function registerRooms(plugin: Plugin): { title: string; name: string; open: () => void }[] {
  const rooms = [
    { id: "test-room-three", title: "Test room: three.js", name: "three.js", open3D: openThreeRoom },
    { id: "test-room-little", title: "Test room: LittleJS", name: "LittleJS", open3D: openLittleRoom },
    { id: "test-room-babylon", title: "Test room: Babylon Lite", name: "Babylon Lite", open3D: openBabylonRoom },
    // Kept apart from the speed tests, so all three engines are compared with the same stand-in.
    { id: "test-room-dutch", title: "Test room: the real Dutch", name: "Real Dutch", open3D: (canvas: HTMLCanvasElement) => {
      const file = dutchFile(plugin);
      file.catch((error: unknown) => { new Notice(`Dutch couldn't come, so the stand-in is walking: ${error instanceof Error ? error.message : String(error)}`, 10_000); });
      return openThreeRoom(canvas, file);
    } },
  ];
  return rooms.map(({ id, title, name, open3D }) => {
    const open = () => { new RoomScreen(plugin.app, name, open3D).open(); };
    plugin.addCommand({ id, name: title, icon: "box", callback: open });
    return { title, name, open };
  });
}
