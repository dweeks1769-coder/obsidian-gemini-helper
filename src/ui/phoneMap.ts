import { apiVersion, normalizePath, Notice, Platform, TFolder, type App, type Menu, type Plugin } from "obsidian";
import { checkWebGL2, checkWebGPU, sentence, type Gpu } from "./graphicsCheckCore";
import { scrub, settingLine, skipPage, tidy, type Control } from "./phoneMapCore";

interface SettingPage { id: string; name: string; containerEl: HTMLElement }
interface Internals {
  setting?: { open?: () => void; close?: () => void; openTabById?: (id: string) => unknown; settingTabs?: SettingPage[]; pluginTabs?: SettingPage[] };
  plugins?: { manifests?: Record<string, { id: string; name: string; version: string }>; enabledPlugins?: Set<string> };
}

export interface MapTools {
  documents: () => Set<Document>;
  openMenu: () => Menu;
  sync: () => boolean;
}

const pause = (ms: number) => new Promise<void>(resolve => { window.setTimeout(resolve, ms); });
const all = (root: ParentNode, selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector));
const words = (element: Element | null | undefined) => element?.textContent ?? "";
const label = (element: HTMLElement) => element.getAttribute("aria-label") || words(element) || element.getAttribute("title") || "";

/** The folder Claude reads, however its name is capitalized. */
export function claudeFolder(app: App): string {
  const folder = app.vault.getRoot().children.find(file => file instanceof TFolder && /^claude$/i.test(file.name));
  if (!folder) throw new Error("Couldn't find the Claude folder.");
  return folder.path;
}

async function save(app: App, folder: string, name: string, text: string): Promise<string> {
  const { adapter } = app.vault;
  const home = normalizePath(`${claudeFolder(app)}/${folder}`);
  if (!await adapter.exists(home)) await app.vault.createFolder(home);
  const path = `${home}/${name}`;
  await adapter.write(path, text);
  return path;
}

function readControls(item: HTMLElement): Control[] {
  const found: Control[] = [];
  for (const element of all(item, ".checkbox-container, select, input, textarea, button, .clickable-icon")) {
    const tag = element.tagName;
    if (element.matches(".checkbox-container")) found.push({ kind: "switch", on: element.matches(".is-enabled") });
    else if (element.closest(".checkbox-container")) continue;
    else if (tag === "SELECT") {
      const list = element as HTMLSelectElement;
      found.push({ kind: "list", label: words(list.selectedOptions[0]), choices: Array.from(list.options).map(option => words(option)) });
    } else if (tag === "INPUT" || tag === "TEXTAREA") found.push({ kind: element.getAttribute("type") === "range" ? "slider" : "box" });
    else found.push({ kind: "button", label: label(element) });
  }
  return found;
}

/** Names, headings, switches and buttons on one settings page, in order. Nothing is tapped or changed. */
export function readPage(root: ParentNode): string[] {
  const lines: string[] = [];
  for (const element of all(root, ".setting-item, h1, h2, h3, h4, h5, h6, summary, button, a")) {
    const item = element.closest(".setting-item");
    if (item && item !== element) continue;
    if (element.matches(".setting-item-heading")) lines.push(`**${scrub(words(element.querySelector(".setting-item-name")))}**`);
    else if (item) lines.push(settingLine(words(element.querySelector(".setting-item-name")), readControls(element)));
    else if (/^H\d$/.test(element.tagName)) lines.push(`**${scrub(words(element))}**`);
    else if (element.tagName === "SUMMARY") lines.push(`- opens and closes: ${scrub(words(element))}`);
    else lines.push(`- ${element.tagName === "A" ? "link" : "button"}: ${scrub(label(element), 60) || "no name"}`);
  }
  return tidy(lines);
}

function onScreen(element: HTMLElement): boolean {
  const box = element.getBoundingClientRect();
  const view = element.ownerDocument.defaultView;
  return !!view && box.width > 0 && box.height > 0 && box.bottom > 0 && box.right > 0 && box.top < view.innerHeight && box.left < view.innerWidth
    && view.getComputedStyle(element).visibility !== "hidden";
}

async function readMenu(tools: MapTools): Promise<string[]> {
  const menu = tools.openMenu();
  await pause(500);
  const lines: string[] = [];
  for (const doc of tools.documents()) for (const box of all(doc, ".menu")) {
    const items = all(box, ".menu-item");
    if (!items.length) continue;
    lines.push(...items.map((item, index) => `${index + 1}. ${scrub(words(item))}${onScreen(item) ? "" : " (off the screen until he scrolls)"}`));
    const list = box.querySelector<HTMLElement>(".menu-scroll") ?? box;
    lines.push("", list.scrollHeight > list.clientHeight + 4 ? "The menu is taller than the screen, so it scrolls." : "The whole menu fits.");
  }
  menu.hide();
  await pause(200);
  return lines.length ? lines : ["The phone draws this menu itself, so it couldn't be read."];
}

function readButtons(doc: Document): string[] {
  return tidy(all(doc, "button, .clickable-icon, .view-action, .mobile-navbar-action, .side-dock-ribbon-action, [role='button'], [role='tab']")
    .filter(onScreen).map(element => scrub(label(element), 80)).filter(Boolean).map(name => `- ${name}`));
}

async function mapPhone(app: App, tools: MapTools): Promise<string> {
  const { setting, plugins } = app as App & Internals;
  const out = [
    `# PHONE MAP - ${new Date().toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" }).toUpperCase()}`, "",
    "Read straight off the phone by RPG Engine. It never reads what's typed in a box, and it skips the pages that hold keys.", "",
    "## VERSIONS", "", `- Obsidian ${apiVersion}, ${Platform.isIosApp ? "iPhone or iPad" : Platform.isMobile ? "phone" : "computer"}`,
    ...Object.values(plugins?.manifests ?? {}).map(({ id, name, version }) => `- ${name} ${version}: ${plugins?.enabledPlugins?.has(id) ? "on" : "off"}`), "",
    "## GRAPHICS", "",
    `- ${sentence(await checkWebGPU((navigator as unknown as { gpu?: Gpu }).gpu))}`,
    `- ${sentence(checkWebGL2(() => createEl("canvas").getContext("webgl2")))}`, "",
    "## BUTTONS ON THE SCREEN RIGHT NOW", "",
  ];
  for (const doc of tools.documents()) out.push(...readButtons(doc));
  const mine = `${claudeFolder(app)}/`;
  out.push("", "## FILES OUTSIDE THE CLAUDE FOLDER", "", ...app.vault.getFiles().filter(file => !file.path.startsWith(mine))
    .sort((a, b) => a.path.localeCompare(b.path)).map(file => `- ${scrub(file.path, 200)} (${Math.ceil(file.stat.size / 1024)} KB)`));
  out.push("", "## THE HOUSE'S THREE LINES MENU", "", ...await readMenu(tools), "", "## SETTINGS", "");
  const pages = [...setting?.settingTabs ?? [], ...setting?.pluginTabs ?? []];
  if (!setting?.open || !setting.openTabById || !pages.length) return [...out, "Settings couldn't be opened."].join("\n");
  setting.open();
  try {
    await pause(500);
    for (const { id, name } of pages) {
      out.push(`### ${scrub(name)}`, "");
      if (skipPage(id, name)) { out.push("Skipped on purpose.", ""); continue; }
      try {
        setting.openTabById(id);
        await pause(500);
        const page = [...setting.settingTabs ?? [], ...setting.pluginTabs ?? []].find(tab => tab.id === id);
        const lines = page ? readPage(page.containerEl) : [];
        out.push(...lines.length ? lines : ["Nothing readable on this page."], "");
      } catch (error) {
        out.push(`Couldn't be read: ${scrub(error instanceof Error ? error.message : String(error))}`, "");
      }
    }
  } finally {
    setting.close?.();
  }
  return `${out.join("\n")}\n`;
}

/** Just the words and buttons a person could see at this moment. */
function readScreen(tools: MapTools): string {
  const out = [`# WHAT'S ON THE SCREEN - ${new Date().toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" }).toUpperCase()}`, ""];
  for (const doc of tools.documents()) {
    if (all(doc, "h1, h2, h3, .setting-item-name, .vertical-tab-nav-item.is-active, .modal-title").some(element => onScreen(element) && skipPage("", words(element)))) {
      return [...out, "This page can hold keys, so nothing was read."].join("\n");
    }
    const walker = doc.createTreeWalker(doc.body, 4);
    const lines: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || parent.closest("script, style, textarea, input, select, .notice, [class*='gemini-helper-home']") || !onScreen(parent)) continue;
      lines.push(scrub(node.textContent ?? ""));
    }
    out.push("## WORDS, TOP TO BOTTOM", "", ...tidy(lines), "", "## BUTTONS", "", ...readButtons(doc), "");
  }
  return out.join("\n").slice(0, 20_000);
}

/** Lets Claude see the phone: one command for the whole map, one for the screen he's on. */
export function registerPhoneMap(plugin: Plugin, tools: MapTools): { showScreen: () => void } {
  const { app } = plugin;
  let busy = false;
  const run = (doing: string, work: () => Promise<string>) => {
    if (busy) return;
    busy = true;
    new Notice(doing);
    work().then(path => { new Notice(`Saved for Claude in ${path}${tools.sync() ? ", and sending it now." : ". Tap Sync and update to send it."}`, 10_000); })
      .catch((error: unknown) => { new Notice(`That didn't work: ${error instanceof Error ? error.message : String(error)}`, 15_000); })
      .finally(() => { busy = false; });
  };
  const showScreen = () => {
    // Gives the menu a moment to get out of the way.
    run("Showing Claude this screen…", async () => { await pause(600); return save(app, "Workspace", "Screen.md", readScreen(tools)); });
  };
  plugin.addCommand({ id: "map-phone", name: "Map this phone for Claude", icon: "map", callback: () => {
    run("Reading your menus and settings. Hands off for about 30 seconds.", async () => save(app, "UI Maps", "Phone Map.md", await mapPhone(app, tools)));
  } });
  plugin.addCommand({ id: "show-claude-screen", name: "Show Claude this screen", icon: "eye", callback: showScreen });
  return { showScreen };
}
