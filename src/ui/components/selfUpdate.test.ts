import { describe, expect, it } from "vitest";
import type { Plugin } from "obsidian";
import { download, isNewer, untilClear, updateSelf } from "../selfUpdate";

/** A pretend GitHub that serves one version. */
function site(version: string, over: Record<string, string> = {}) {
  const asked: string[] = [];
  const get = (url: string) => {
    asked.push(url);
    const name = url.split("/").pop()?.split("?")[0] ?? "";
    const files: Record<string, string> = { "manifest.json": JSON.stringify({ id: "fallout", version }), "main.js": "x".repeat(200_000), "styles.css": "y".repeat(5000), ...over };
    return Promise.resolve(files[name]);
  };
  return { asked, get };
}

describe("self update", () => {
  it("tells newer from older by number, not by letter", () => {
    expect(isNewer("0.1.100", "0.1.27")).toBe(true);
    expect(isNewer("0.2.0", "0.1.99")).toBe(true);
    expect(isNewer("0.1.27", "0.1.27")).toBe(false);
    expect(isNewer("0.1.9", "0.1.27")).toBe(false);
    expect(isNewer("latest", "0.1.27")).toBe(false);
  });
  it("downloads the exact version it found", async () => {
    const { asked, get } = site("0.1.28");
    const { version, files } = await download(get, "fallout", "0.1.27", 5);
    expect(version).toBe("0.1.28");
    expect(files?.["main.js"].length).toBe(200_000);
    expect(asked[0]).toMatch(/latest\/download\/manifest\.json\?t=5$/);
    expect(asked.slice(1).every(url => url.includes("/download/0.1.28/"))).toBe(true);
  });
  it("downloads nothing more when it's already the newest, or newer", async () => {
    for (const current of ["0.1.28", "0.1.30"]) {
      const { asked, get } = site("0.1.28");
      expect(await download(get, "fallout", current, 5)).toEqual({ version: current });
      expect(asked).toHaveLength(1);
    }
  });
  it("stops before writing when a file is cut short, or it's some other plugin", async () => {
    await expect(download(site("0.1.28", { "main.js": "x" }).get, "fallout", "0.1.27", 5)).rejects.toThrow("all the way");
    await expect(download(site("0.1.28").get, "other", "0.1.27", 5)).rejects.toThrow("look right");
    await expect(download(site("0.1.28", { "manifest.json": "<html>" }).get, "fallout", "0.1.27", 5)).rejects.toThrow();
  });
});

describe("waiting to restart", () => {
  it("doesn't restart while something is open, even if it opened during the download", async () => {
    const answers = [false, false, true];
    let waits = 0;
    await untilClear(() => answers.shift() ?? true, () => { waits++; return Promise.resolve(); });
    expect(waits).toBe(2);
  });
});

describe("Sync and update in the new vault", () => {
  it("says which engine it's on, and never looks at the old vault's release", async () => {
    // An app with nothing in it: looking for an update, or writing anything, would throw.
    const plugin = { app: {}, manifest: { id: "rpg-engine", version: "0.2.1" } } as unknown as Plugin;
    expect(await updateSelf(plugin)).toBe("This vault's engine is 0.2.1. New ones put themselves in.");
  });
  it("still looks in the old vault", async () => {
    const plugin = { app: {}, manifest: { id: "fallout", version: "0.1.217" } } as unknown as Plugin;
    await expect(updateSelf(plugin)).rejects.toThrow();
  });
});
