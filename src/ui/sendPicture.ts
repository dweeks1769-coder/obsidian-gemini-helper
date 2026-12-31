import { normalizePath, Notice, TFile, type App } from "obsidian";
import { dueWhileScrolling, holdFor, isExtra, NUDGE, PAUSE_MS, placeOf, SETTLE_MS, toTop } from "./lookNow";
import { cameraIs } from "./camera";
import { twice, whatFailed } from "./cameraCore";
import { claudeFolder } from "./phoneMap";
import { snapshot } from "./snapshot";

const FOLDER = "Workspace/From Darren";
/** Long enough to read the one banner. */
const BANNER_MS = 4000;
/** Big enough to read small print in a screenshot, small enough to send on a weak signal. */
export const LONGEST = 1600;

/** The same shape, with its longest side cut down. Small pictures stay as they are. */
export function fit(width: number, height: number, longest = LONGEST): { width: number; height: number } {
  const by = Math.min(1, longest / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * by)), height: Math.max(1, Math.round(height * by)) };
}

/** A name that sorts by time and has nothing in it a file name can't hold. */
export function pictureName(when: Date, index: number): string {
  const two = (number: number) => String(number).padStart(2, "0");
  return `${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())} ${two(when.getHours())}${two(when.getMinutes())}${two(when.getSeconds())}${index ? ` ${index + 1}` : ""}.jpg`;
}

/** Drawn again, which also drops the place and time a phone hides inside its photos. */
async function redraw(doc: Document, file: File, type: string): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const picture = doc.createElement("img");
    await new Promise<void>((resolve, reject) => {
      picture.onload = () => { resolve(); };
      picture.onerror = () => { reject(new Error("the phone couldn't open that picture")); };
      picture.src = url;
    });
    const canvas = doc.createElement("canvas");
    Object.assign(canvas, fit(picture.naturalWidth, picture.naturalHeight));
    canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => { canvas.toBlob(resolve, type, 0.85); });
    if (!blob) throw new Error("the picture came out empty");
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

async function shrink(doc: Document, file: File): Promise<ArrayBuffer> { return (await redraw(doc, file, "image/jpeg")).arrayBuffer(); }

/** Puts finished pictures in the folder Claude looks in, and sends them. Quiet: says nothing when they went, only when they still need a tap. */
async function deliver(app: App, pictures: (() => Promise<ArrayBuffer>)[], sync: () => boolean, one: string, quiet = false): Promise<boolean> {
  const folder = normalizePath(`${claudeFolder(app)}/${FOLDER}`);
  if (!await app.vault.adapter.exists(folder)) await app.vault.createFolder(folder);
  const when = new Date();
  for (const [index, picture] of pictures.entries()) await app.vault.createBinary(`${folder}/${pictureName(when, index)}`, await picture());
  const what = pictures.length === 1 ? `Your ${one} is` : `${pictures.length} pictures are`;
  const sent = sync();
  if (sent && quiet) return true;
  new Notice(sent ? `✅ ${what} on the way to Claude. Tell Claude: I sent a ${one}.` : `✅ ${what} saved. Tap Sync and update to send.`, 10_000);
  return sent;
}

let snapping = false;
/** Two taps on the eye: a picture of the screen he's on, taken right then. */
export function sendSnapshot(app: App, doc: Document, sync: () => boolean): void {
  if (snapping) return;
  snapping = true;
  // Taken before anything is said, so no message covers the top of the screen.
  window.setTimeout(() => {
    const taken = snapshot(doc);
    taken.then(() => { new Notice("📸 Snapshot taken. Sending it…"); }, () => { /* said below */ });
    deliver(app, [() => taken], sync, "snapshot")
      .then(sent => { cameraIs(app, sent ? "ready" : "noSend"); })
      .catch(async (error: unknown) => { cameraIs(app, await whatFailed([taken])); new Notice(`❌ That snapshot didn't work: ${error instanceof Error ? error.message : String(error)}`, 15_000); })
      .finally(() => { snapping = false; });
  }, 200);
}

/** Claude asked on the Camera lane: one picture, taken and sent right away, without a word. False when another picture is being taken. */
export async function sendShot(app: App, doc: Document, sync: () => boolean): Promise<boolean> {
  if (snapping) return false;
  snapping = true;
  cameraIs(app, "working");
  try {
    cameraIs(app, await twice(async () => {
      const picture = snapshot(doc);
      try {
        const folder = normalizePath(`${claudeFolder(app)}/${FOLDER}`);
        if (!await app.vault.adapter.exists(folder)) await app.vault.createFolder(folder);
        const when = new Date();
        await app.vault.createBinary(`${folder}/${pictureName(when, 0)}`, await picture);
        return sync() ? "ready" : "noSend";
      } catch (error) {
        console.error("Couldn't take the picture Claude asked for", error);
        return whatFailed([picture]);
      }
    }));
  } finally { snapping = false; }
  return true;
}

/** One file, drawn over each time, so these never pile up. */
const SCREEN = "screen-now.jpg";
/** The screen he just moved to, sent without a word. False when another picture is being taken. */
export function sendScreen(app: App, doc: Document, sync: () => boolean): boolean {
  if (snapping) return false;
  snapping = true;
  void twice(async () => {
    const taken = snapshot(doc);
    try {
      const picture = await taken;
      const folder = normalizePath(`${claudeFolder(app)}/${FOLDER}`);
      if (!await app.vault.adapter.exists(folder)) await app.vault.createFolder(folder);
      const old = app.vault.getAbstractFileByPath(`${folder}/${SCREEN}`);
      if (old instanceof TFile) await app.vault.modifyBinary(old, picture);
      else await app.vault.createBinary(`${folder}/${SCREEN}`, picture);
      return sync() ? "ready" : "noSend";
    } catch (error) {
      console.error("Couldn't send the new screen", error);
      return whatFailed([taken]);
    }
  }).then(state => { cameraIs(app, state); }).finally(() => { snapping = false; });
  return true;
}

/** He said "look": a picture of the screen, and another for each screenful while he scrolls, at each pause, and at the bottom. They go out together once the page is still. One banner at the start, and no more after it unless something went wrong (Darren, Dec 30, 2026). With "top", the page goes to the very top first. */
export function sendLook(app: App, doc: Document, sync: () => boolean, top = false): void {
  if (snapping) return;
  snapping = true;
  const win = doc.defaultView ?? window, taken: Promise<ArrayBuffer>[] = [], tops = new Map<Element, number>();
  /** Where each picture was taken, in the same order. */
  const spots: { page: Element | null; place: number }[] = [];
  let began = Date.now();
  let still = 0, pause = 0, scrolling = false;
  const take = (page: Element | null, place: number) => {
    spots.push({ page, place });
    const picture = snapshot(doc);
    // A picture that fails is told about once, when they go out.
    picture.catch(() => { /* said below */ });
    taken.push(picture);
  };
  const finish = () => {
    doc.removeEventListener("scroll", scrolled, true);
    win.clearTimeout(pause);
    deliver(app, taken.map(picture => () => picture), sync, "snapshot", true)
      .then(sent => { cameraIs(app, sent ? "ready" : "noSend"); })
      .catch(async (error: unknown) => { cameraIs(app, await whatFailed(taken)); new Notice(`❌ That snapshot didn't work: ${error instanceof Error ? error.message : String(error)}`, 15_000); })
      .finally(() => { snapping = false; });
  };
  const wait = () => {
    win.clearTimeout(still);
    still = win.setTimeout(finish, holdFor(Date.now() - began, scrolling));
  };
  const scrolled = ({ target }: Event) => {
    const page = target === doc ? doc.scrollingElement : target as Element | null;
    // A small list moving inside the page isn't him scrolling the page.
    if (!page || page.clientHeight < win.innerHeight * 0.4) return;
    const look = (paused: boolean) => {
      const height = page.clientHeight, full = page.scrollHeight, place = placeOf(page.scrollTop, height, full), last = tops.get(page);
      if (last === undefined) {
        tops.set(page, place);
        if (spots.length === 1) spots[0] = { page, place };
        return;
      }
      if (Math.abs(place - last) >= NUDGE) scrolling = true;
      const [before, middle] = spots.slice(-2);
      const extra = middle?.page === page && before.page === page && isExtra(before.place, middle.place, place, height);
      if (!dueWhileScrolling({ last, place, height, full, paused, taken: taken.length - (extra ? 1 : 0) })) return;
      if (extra) {
        taken.pop();
        spots.pop();
      }
      tops.set(page, place);
      take(page, place);
    };
    look(false);
    win.clearTimeout(pause);
    pause = win.setTimeout(() => { look(true); }, PAUSE_MS);
    wait();
  };
  const start = () => {
    began = Date.now();
    // Again, in case the page was still gliding from his thumb.
    if (top) toTop(doc, win.innerHeight);
    take(null, 0);
    const words = doc.createDocumentFragment();
    words.append(Object.assign(doc.createElement("span"), { className: "gemini-helper-look-words", textContent: "📸 Snapshot is being taken. Scroll slowly for more, or hold still and it sends." }));
    new Notice(words, BANNER_MS);
    doc.addEventListener("scroll", scrolled, true);
    wait();
  };
  if (top) {
    toTop(doc, win.innerHeight);
    win.setTimeout(start, SETTLE_MS);
  } else start();
}

/** Opens his photos and hears what he picked. */
function pick(doc: Document, picked: (files: File[]) => void): void {
  const input = doc.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.multiple = true;
  // Some phones ignore a picker that isn't on the page.
  input.className = "gemini-helper-picture-picker";
  doc.body.appendChild(input);
  input.addEventListener("cancel", () => { input.remove(); });
  input.addEventListener("change", () => {
    const files = Array.from(input.files ?? []);
    input.remove();
    if (files.length) picked(files);
  });
  input.click();
}

/** Copies first, and opens Claude only once the copy is really there. A phone that never answers counts as a no. */
export async function carry(copy: () => Promise<unknown>, open: () => void, wait = 5000): Promise<boolean> {
  let timer = 0;
  try {
    await Promise.race([copy(), new Promise((_, reject) => { timer = window.setTimeout(() => { reject(new Error("no answer")); }, wait); })]);
  } catch { return false; } finally { window.clearTimeout(timer); }
  open();
  return true;
}

/** One tap copies the picture and opens the Claude app, which comes back to the chat he had open. Claude has no link that takes a picture, so he pastes it there himself. The phone only lets a page copy right after a tap, so it can't go by itself. */
async function offerChat(doc: Document, file: File, more: boolean): Promise<void> {
  const picture = await redraw(doc, file, "image/png");
  const win = doc.defaultView ?? window;
  const words = doc.createDocumentFragment();
  words.append(Object.assign(doc.createElement("div"), { textContent: `Tap the button. Then in Claude, hold the message box, tap Paste, and send.${more ? " Only the first picture gets copied." : ""}` }));
  const button = Object.assign(doc.createElement("button"), { className: "mod-cta", textContent: "Put it in my Claude chat" });
  words.append(button);
  const notice = new Notice(words, 60_000);
  button.addEventListener("click", event => {
    event.stopPropagation();
    button.disabled = true;
    void carry(
      async () => { await win.navigator.clipboard.write([new ClipboardItem({ "image/png": picture })]); },
      () => { win.open("claude://"); },
    ).then(went => {
      notice.hide();
      if (!went) new Notice("❌ The phone wouldn't copy that picture. It still went to your vault. Tell Claude: I sent a picture.", 15_000);
    });
  });
}

/** Opens his photos. What he picks goes where Claude can see it, and one more tap takes it to the chat he's in. Nothing is sent until he picks. */
export function sendPicture(app: App, doc: Document, sync: () => boolean): void {
  pick(doc, files => {
    const failed = (error: unknown) => { new Notice(`❌ That picture didn't go: ${error instanceof Error ? error.message : String(error)}`, 15_000); };
    deliver(app, files.map(file => () => shrink(doc, file)), sync, "picture", true).catch(failed);
    offerChat(doc, files[0], files.length > 1).catch(failed);
  });
}

/** Opens his photos for a card of his own. The pictures are kept in the vault, and he hears where. */
export function keepPictures(app: App, doc: Document, kept: (paths: string[]) => void): void {
  pick(doc, files => {
    const keep = async () => {
      const folder = normalizePath(`${claudeFolder(app)}/Workspace/My Pictures`);
      if (!await app.vault.adapter.exists(folder)) await app.vault.createFolder(folder);
      const when = new Date(), paths: string[] = [];
      for (const [index, file] of files.entries()) {
        const path = `${folder}/${pictureName(when, index)}`;
        await app.vault.createBinary(path, await shrink(doc, file));
        paths.push(path);
      }
      kept(paths);
    };
    keep().catch((error: unknown) => { new Notice(`❌ That picture couldn't be added: ${error instanceof Error ? error.message : String(error)}`, 15_000); });
  });
}
