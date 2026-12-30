import { describe, expect, it } from "vitest";
import { besideThis, saveBeside, type PhoneFiles } from "../vaultSaveCore";

const bytes = (text: string) => new TextEncoder().encode(text);
const COPY = { "Tweaker/Dashboard.md": bytes("home"), "Tweaker/Claude/Workspace/Café.md": bytes("a note"), "Tweaker/.obsidian/community-plugins.json": bytes('["fallout"]') };

function phone(breaksAt = Infinity) {
  const files = new Map<string, Uint8Array>([["Documents/Fallout/Dashboard.md", bytes("the real one")]]), folders = new Set(["Documents", "Documents/Fallout"]);
  let writes = 0;
  const fake: PhoneFiles = {
    exists: path => Promise.resolve(files.has(path) || folders.has(path)),
    mkdir: path => { if (!folders.has(path.slice(0, path.lastIndexOf("/")))) return Promise.reject(new Error("no folder")); folders.add(path); return Promise.resolve(); },
    writeBinary: (path, data) => { if (++writes > breaksAt) return Promise.reject(new Error("full")); files.set(path, new Uint8Array(data)); return Promise.resolve(); },
    readBinary: path => Promise.resolve((files.get(path) ?? bytes("")).slice().buffer as ArrayBuffer),
    rename: (from, to) => {
      for (const [path, data] of [...files]) if (path.startsWith(`${from}/`)) { files.delete(path); files.set(to + path.slice(from.length), data); }
      for (const path of [...folders]) if (path === from || path.startsWith(`${from}/`)) { folders.delete(path); folders.add(to + path.slice(from.length)); }
      return Promise.resolve();
    },
  };
  return { fake, files, folders };
}

describe("saving the copy beside the vault", () => {
  it("lands next to this vault, never in it", () => {
    expect(besideThis("Documents/Fallout/x.md", "x.md", "Tweaker")).toBe("Documents/Tweaker");
    expect(besideThis("Fallout/x.md", "x.md", "Tweaker")).toBe("Tweaker");
    expect(() => besideThis("Documents/Fallout/x.md", "x.md", "fallout")).toThrow();
    expect(() => besideThis("x.md", "x.md", "Tweaker")).toThrow();
    expect(() => besideThis("Documents/Fallout/x.md", "x.md", "../Fallout")).toThrow();
  });
  it("saves every file, and leaves the real vault alone", async () => {
    const { fake, files, folders } = phone();
    await saveBeside(fake, "Documents/Tweaker", "Tweaker", COPY);
    expect([...files.keys()].sort()).toEqual(["Documents/Fallout/Dashboard.md", ...Object.keys(COPY).map(path => `Documents/${path}`)].sort());
    expect(files.get("Documents/Fallout/Dashboard.md")).toEqual(bytes("the real one"));
    expect([...folders].some(path => path.includes("not finished"))).toBe(false);
  });
  it("stops when there's already one", async () => {
    const { fake, files, folders } = phone();
    folders.add("Documents/Tweaker");
    await expect(saveBeside(fake, "Documents/Tweaker", "Tweaker", COPY)).rejects.toThrow("already");
    expect(files.size).toBe(1);
  });
  it("never lets half a copy pass for a whole one, and can try again", async () => {
    const broken = phone(2);
    await expect(saveBeside(broken.fake, "Documents/Tweaker", "Tweaker", COPY)).rejects.toThrow("full");
    expect(broken.folders.has("Documents/Tweaker")).toBe(false);
  });
  it("won't write outside the copy's own folder", async () => {
    const { fake, files } = phone();
    await expect(saveBeside(fake, "Documents/Tweaker", "Tweaker", { "Fallout/a.md": bytes("x") })).rejects.toThrow();
    await expect(saveBeside(fake, "Documents/Tweaker", "Tweaker", { "Tweaker/../Fallout/a.md": bytes("x") })).rejects.toThrow();
    expect(files.size).toBe(1);
  });
});
