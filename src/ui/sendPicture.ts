import { normalizePath, Notice, type App } from "obsidian";
import { claudeFolder } from "./phoneMap";

const FOLDER = "Workspace/From Darren";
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

/** Drawn again as a plain JPEG, which also drops the place and time a phone hides inside its photos. */
async function shrink(doc: Document, file: File): Promise<ArrayBuffer> {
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
    const blob = await new Promise<Blob | null>(resolve => { canvas.toBlob(resolve, "image/jpeg", 0.85); });
    if (!blob) throw new Error("the picture came out empty");
    return await blob.arrayBuffer();
  } finally { URL.revokeObjectURL(url); }
}

/** Opens his photos, and puts what he picks where Claude can see it. Nothing is sent until he picks. */
export function sendPicture(app: App, doc: Document, sync: () => boolean): void {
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
    if (!files.length) return;
    const send = async () => {
      const folder = normalizePath(`${claudeFolder(app)}/${FOLDER}`);
      if (!await app.vault.adapter.exists(folder)) await app.vault.createFolder(folder);
      const when = new Date();
      for (const [index, file] of files.entries()) await app.vault.createBinary(`${folder}/${pictureName(when, index)}`, await shrink(doc, file));
      const what = files.length === 1 ? "Your picture is" : `${files.length} pictures are`;
      new Notice(sync() ? `✅ ${what} on the way to Claude. Tell Claude: I sent a picture.` : `✅ ${what} saved. Tap Sync and update to send.`, 10_000);
    };
    send().catch((error: unknown) => { new Notice(`❌ That picture didn't go: ${error instanceof Error ? error.message : String(error)}`, 15_000); });
  });
  input.click();
}
