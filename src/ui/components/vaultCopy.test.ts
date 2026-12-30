import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { packCopy, proveCopy, type Reader } from "../vaultCopyCore";

const VAULT: Record<string, string> = {
  "Dashboard.md": "home",
  "Claude/Workspace/Café 🗺️.md": "a note about Easy Git",
  "Claude/Settings Backups/Settings 1.json": "{}",
  "Claude/SA Files/ConfigDeck/old.json": "{}",
  ".git/HEAD": "x",
  ".trash/old.md": "x",
  ".obsidian/appearance.json": '{"accentColor":"#ff5815","cssTheme":"Fallout"}',
  ".obsidian/community-plugins.json": '["fallout","air-sync","easy-git","obsidian42-brat"]',
  ".obsidian/plugins/fallout/manifest.json": '{"id":"fallout"}',
  ".obsidian/plugins/fallout/main.js": "code",
  ".obsidian/plugins/air-sync/manifest.json": '{"id":"air-sync"}',
  ".obsidian/plugins/air-sync/data.json": '{"key":"secret"}',
  ".obsidian/plugins/renamed/manifest.json": '{"id":"easy-git"}',
  ".obsidian/plugins/renamed/data.json": '{"token":"secret"}',
  ".obsidian/plugins/obsidian42-brat/manifest.json": '{"id":"obsidian42-brat"}',
  ".obsidian/plugins/obsidian42-brat/data.json": JSON.stringify({
    pluginList: ["dweeks1769-coder/obsidian-gemini-helper", "saiki77/Easy-Git", "takezoh/obsidian-air-sync"],
    pluginSubListFrozenVersion: [{ repo: "saiki77/Easy-Git", version: "2.0.1" }, { repo: "dweeks1769-coder/obsidian-gemini-helper", version: "latest" }],
    updateAtStartup: true, enableAfterInstall: true,
  }),
};

/** The vault as Obsidian lists it. With "hides", the top of the list leaves the hidden folders out. */
function reader(files: Record<string, string>, hides = false): Reader {
  return {
    list: folder => {
      const start = folder === "/" ? "" : `${folder}/`;
      const inside = Object.keys(files).filter(path => path.startsWith(start)).map(path => path.slice(start.length));
      const folders = [...new Set(inside.filter(path => path.includes("/")).map(path => path.split("/")[0]))];
      return Promise.resolve({
        files: inside.filter(path => !path.includes("/")).map(path => start + path),
        folders: folders.filter(name => !hides || start || !name.startsWith(".")).map(name => start + name),
      });
    },
    readBinary: path => path in files ? Promise.resolve(strToU8(files[path]).slice().buffer as ArrayBuffer) : Promise.reject(new Error("gone")),
    exists: path => Promise.resolve(path in files),
  };
}

describe("the Tweaker copy", () => {
  it.each([false, true])("leaves the syncing out and keeps the rest", async hides => {
    const { zip, count } = await packCopy(reader(VAULT, hides), ".obsidian", "Tweaker");
    proveCopy(zip, ".obsidian", "Tweaker", count);
    const out = unzipSync(zip);
    expect(Object.keys(out).sort()).toEqual([
      "Tweaker/.obsidian/appearance.json", "Tweaker/.obsidian/community-plugins.json",
      "Tweaker/.obsidian/plugins/fallout/main.js", "Tweaker/.obsidian/plugins/fallout/manifest.json",
      "Tweaker/.obsidian/plugins/obsidian42-brat/data.json", "Tweaker/.obsidian/plugins/obsidian42-brat/manifest.json",
      "Tweaker/Claude/Workspace/Café 🗺️.md", "Tweaker/Dashboard.md",
    ].sort());
    const read = (path: string): unknown => JSON.parse(strFromU8(out[`Tweaker/.obsidian/${path}`]));
    expect(read("community-plugins.json")).toEqual(["fallout", "obsidian42-brat"]);
    expect(read("appearance.json")).toEqual({ accentColor: "#2f7dff", cssTheme: "Fallout" });
    expect(read("plugins/obsidian42-brat/data.json")).toEqual({
      pluginList: ["dweeks1769-coder/obsidian-gemini-helper"],
      pluginSubListFrozenVersion: [{ repo: "dweeks1769-coder/obsidian-gemini-helper", version: "latest" }],
      updateAtStartup: false, enableAfterInstall: true,
    });
    expect(strFromU8(out["Tweaker/Claude/Workspace/Café 🗺️.md"])).toBe("a note about Easy Git");
  });

  it("stops when a file can't be read, and lets go of one a sync took away", async () => {
    const real = reader(VAULT);
    const broken = (there: boolean): Reader => ({
      ...real,
      readBinary: path => path === "Dashboard.md" ? Promise.reject(new Error("no")) : real.readBinary(path),
      exists: path => path === "Dashboard.md" ? Promise.resolve(there) : real.exists(path),
    });
    await expect(packCopy(broken(true), ".obsidian", "Tweaker")).rejects.toThrow("no");
    const { zip, count } = await packCopy(broken(false), ".obsidian", "Tweaker");
    expect(count).toBe(7);
    proveCopy(zip, ".obsidian", "Tweaker", count);
  });

  it("stops when the list of plugins makes no sense", async () => {
    await expect(packCopy(reader({ ...VAULT, ".obsidian/community-plugins.json": "{}" }), ".obsidian", "Tweaker")).rejects.toThrow();
  });

  it("refuses a copy with either one in it", () => {
    const bad = (files: Record<string, string>, count = Object.keys(files).length) => () => {
      proveCopy(zipSync(Object.fromEntries(Object.entries(files).map(([path, text]) => [`Tweaker/${path}`, strToU8(text)]))), ".obsidian", "Tweaker", count);
    };
    const fine = { ".obsidian/app.json": "{}" };
    expect(bad(fine)).not.toThrow();
    expect(bad(fine, 2)).toThrow("missing");
    expect(bad({ "a.md": "x" })).toThrow("settings folder");
    expect(bad({ ...fine, ".obsidian/plugins/easy-git/main.js": "x" })).toThrow("syncing plugin");
    expect(bad({ ...fine, ".obsidian/plugins/other/manifest.json": '{"id":"air-sync"}' })).toThrow("syncing plugin");
    expect(bad({ ...fine, ".obsidian/community-plugins.json": '["easy-git"]' })).toThrow("turned on");
    expect(bad({ ...fine, ".obsidian/plugins/obsidian42-brat/data.json": '{"updateAtStartup":true}' })).toThrow("BRAT");
    expect(bad({ ...fine, ".obsidian/plugins/obsidian42-brat/data.json": '{"updateAtStartup":false,"pluginList":["saiki77/Easy-Git"]}' })).toThrow("BRAT");
  });
});
