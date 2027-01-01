import { Menu, Notice, Platform, setIcon, type App, type Plugin, type TFile, type WorkspaceLeaf } from "obsidian";
import { BUTTON, GAP, HOUSE, isDrag, opensUp, pointToSpot, readSpot, spotToPixels, topEdge } from "./homeButtonPosition";
import { keepTouches } from "./keepTouches";
import { tapCounter } from "./tapCounter";
import { registerHomeLock, type HomeLock } from "./homeLock";
import { updateSelf } from "./selfUpdate";
import { registerNoteStamp, type Toggle } from "./noteStamp";
import { registerHomeReturn } from "./homeReturn";
import { registerAutoSync } from "./autoSync";
import { registerBars } from "./bars";
import { registerSyncMemory } from "./syncMemory";
import { registerPhoneMap } from "./phoneMap";
import { registerApplyList } from "./applyList";
import { findHomePath } from "./homePath";
import { registerWantedUpdate } from "./wantedUpdate";
import { openVaultMenu } from "./vaultBoxes";
import { pickSymbolSet, symbolSet, watchSymbolSet } from "./symbolStyle";
import { addFreshChat } from "./freshChat";
import { YELLOW } from "./versionLine";
import { ALL_SETS, buttonName, isPicture } from "./buttonSymbols";
import { registerWorkbench } from "./workbench";
import { registerLoadBars } from "./loadBars";
import { registerTable } from "./tableScreen";
import { registerThumbDot } from "./thumbDot";
import { registerTouchPad } from "./touchPad";
import { registerScreenWatch } from "./screenWatch";
import { registerSteward } from "./stewardDesk";
import { openStewardTalk } from "./stewardTalk";
import { registerCamera } from "./camera";
import { sendLook, sendPicture, sendShot, sendSnapshot } from "./sendPicture";
import { registerRooms, type Door } from "../rooms/roomScreen";
import { testOnce } from "./settings/companionSettings";
import { addChoices, type Choice } from "./cameraChoice";

export { findHomePath };

/** Prefers a tab already on the home note, then a note tab, so an open chat is never replaced. */
function pickLeaf(app: App, home: TFile): WorkspaceLeaf {
  const noteLeaves = app.workspace.getLeavesOfType("markdown");
  const onHome = noteLeaves.find(leaf => leaf.getViewState().state?.file === home.path);
  if (onHome) return onHome;
  const recent = app.workspace.getMostRecentLeaf();
  if (recent && noteLeaves.includes(recent)) return app.workspace.getLeaf(false);
  if (recent?.view.getViewType() === "empty") return recent;
  return app.workspace.getLeaf("tab");
}

const pause = (ms: number) => new Promise<void>(resolve => { window.setTimeout(resolve, ms); });

/** Makes sure no side panel is left covering home, and says which one is if it won't close. */
async function closePanels(app: App): Promise<void> {
  const { commands } = app as App & { commands?: { executeCommandById?: (id: string) => boolean } };
  const panels = [
    { split: app.workspace.leftSplit, name: "left", toggle: "app:toggle-left-sidebar" },
    { split: app.workspace.rightSplit, name: "right", toggle: "app:toggle-right-sidebar" },
  ];
  for (const { split } of panels) split.collapse();
  await pause(400);
  for (const { split, toggle } of panels) if (!split.collapsed) commands?.executeCommandById?.(toggle);
  await pause(400);
  const stuck = panels.filter(({ split }) => !split.collapsed).map(({ name }) => name);
  if (stuck.length) new Notice(`Home is open, but the ${stuck.join(" and ")} panel wouldn't close. Tell Claude.`);
}

export async function openHome(app: App, unlocked = false): Promise<void> {
  const files = app.vault.getMarkdownFiles();
  const path = findHomePath(files.map(file => file.path));
  const home = files.find(file => file.path === path);
  if (!home) {
    new Notice("No home note found. Name one Home, or end its name with Dashboard or Workshop, outside any folder.");
    return;
  }
  // On a phone the side panels cover the note, so close them first.
  if (Platform.isMobile) {
    app.workspace.leftSplit.collapse();
    app.workspace.rightSplit.collapse();
  }
  const leaf = pickLeaf(app, home);
  await leaf.openFile(home, unlocked ? { active: true } : { active: true, state: { mode: "preview" } });
  await app.workspace.revealLeaf(leaf);
  if (Platform.isMobile) await closePanels(app);
}

interface SettingWindow { open?: () => void; close?: () => void; onHistoryBack?: () => void; containerEl?: HTMLElement; modalEl?: HTMLElement }

/** Whether settings is showing on a live page. A page that has closed can leave its pieces behind. */
function settingsOpen(setting: SettingWindow | undefined): boolean {
  return [setting?.containerEl, setting?.modalEl].some(element => element?.isConnected && element.ownerDocument.defaultView);
}

/** One failed close must never stop the job the finger asked for. */
function attempt(action: () => void): void {
  try {
    action();
  } catch (error) {
    console.error("Couldn't close what was in the way", error);
  }
}

/** Closes settings and any pop-ups on every page. Settings can be several screens deep, and a close may only go back one. */
async function closePopups(app: App, tappedOn: Document): Promise<void> {
  const { setting } = app as App & { setting?: SettingWindow };
  const inSettings = [setting?.containerEl, setting?.modalEl].some(element => element?.ownerDocument === tappedOn)
    && tappedOn !== app.workspace.containerEl.ownerDocument;
  for (const doc of openDocuments(app)) {
    const open = Array.from(doc.querySelectorAll<HTMLElement>(".modal-container")).reverse();
    for (const popup of open) {
      const close = popup.querySelector<HTMLElement>(".modal-close-button") ?? popup.querySelector<HTMLElement>(".modal-bg");
      attempt(() => { close?.click(); });
    }
  }
  if (settingsOpen(setting)) attempt(() => { setting?.close?.(); });
  // Every other try goes back a screen instead, for when close alone doesn't take.
  for (let tries = 1; tries < 9 && settingsOpen(setting); tries++) {
    await pause(120);
    if (!settingsOpen(setting)) return;
    attempt(() => { if (tries % 2) setting?.onHistoryBack?.(); else setting?.close?.(); });
  }
  if (inSettings && settingsOpen(setting)) new Notice("Settings wouldn't close. Tell Claude which page you were on.");
}

/** Obsidian's native phone interface gives the side panels and settings a page of their own, so find every page in use. */
export function openDocuments(app: App): Set<Document> {
  const { setting } = app as App & { setting?: SettingWindow };
  const { workspace } = app;
  const parts = [workspace, workspace.leftSplit, workspace.rightSplit] as unknown as { containerEl?: HTMLElement }[];
  const elements = [...parts.map(part => part.containerEl), setting?.containerEl, setting?.modalEl];
  const docs = new Set<Document>([workspace.containerEl.ownerDocument]);
  for (const element of elements) {
    if (element?.isConnected && element.ownerDocument.defaultView) docs.add(element.ownerDocument);
  }
  return docs;
}

/** A page of its own may not carry the plugin's styles, so copy the few the house needs. */
function borrowStyles(from: Document, to: Document): void {
  const rules: string[] = [];
  for (const sheet of Array.from(from.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) if (rule.cssText.includes("gemini-helper-home")) rules.push(rule.cssText);
    } catch {
      // Sheets from another site can't be read, and none of them are ours.
    }
  }
  const style = to.createElement("style");
  style.dataset.geminiHelperHome = "";
  style.textContent = rules.join("\n");
  to.head.appendChild(style);
}

/** Opens Obsidian's own settings. The settings window isn't in the public plugin API, so check before calling it. */
function openSettings(app: App): void {
  const { setting } = app as App & { setting?: SettingWindow };
  if (setting?.open) setting.open();
  else new Notice("Settings can't be opened from here. Swipe in from the left and tap the gear.");
}

/** Opens the file list, or closes it when it is already showing. */
async function toggleFiles(app: App): Promise<void> {
  const files = app.workspace.getLeavesOfType("file-explorer")[0];
  if (!files) {
    new Notice("The file list is turned off. Turn on Files in Settings, Core plugins.");
    return;
  }
  if (!app.workspace.leftSplit.collapsed && files.view.containerEl.isShown()) {
    app.workspace.leftSplit.collapse();
    return;
  }
  if (Platform.isMobile) app.workspace.rightSplit.collapse();
  await app.workspace.revealLeaf(files);
}

/** One with `careful` asks before it turns off, because nothing from Claude can reach the phone without it. */
interface Switch { title: string; toggle: Toggle; careful?: string }
const CAREFUL_MS = 15_000;
let warned = -Infinity;

interface RibbonItem { title?: string; icon?: string; hidden?: boolean; callback?: (event: MouseEvent) => unknown }

interface NamedCommand { id: string; name: string }

/** Long enough that a slow tap isn't a hold. */
const HOLD_MS = 500;

/** Finds BRAT's "check and update" command and Easy Git's sync command by name, so their ids can change. */
export function findSyncCommands(commands: NamedCommand[]): { update?: string; sync?: string } {
  const unsafe = /delete|reset|clear|force|restore|only check|don't/i;
  const safe = commands.filter(command => !unsafe.test(command.name));
  const git = safe.filter(command => /^easy git\b.*\bsync/i.test(command.name));
  return {
    update: safe.find(command => /^brat\b.*check for updates to all beta plugins/i.test(command.name))?.id,
    sync: (git.find(command => /sync all/i.test(command.name)) ?? git[0])?.id,
  };
}

/** Starts Easy Git's own sync. False when its command isn't there. */
function startSync(app: App): boolean {
  const { commands } = app as App & {
    commands?: { commands?: Record<string, NamedCommand>; executeCommandById?: (id: string) => boolean };
  };
  const { sync } = findSyncCommands(Object.values(commands?.commands ?? {}));
  return !!sync && !!commands?.executeCommandById?.(sync);
}

/** One tap for both: bring notes up to date, then get the newest version of this plugin and say how it went. */
function syncAndUpdate(plugin: Plugin): void {
  if (!startSync(plugin.app)) new Notice("Couldn't find Easy Git's sync command. Check that Easy Git is on.");
  updateSelf(plugin).then(message => { new Notice(message, 10_000); }, (error: unknown) => {
    new Notice(`The update didn't work: ${error instanceof Error ? error.message : String(error)}`, 15_000);
  });
}

interface MenuParts { rooms: () => Door[]; showWords: () => void; lock: HomeLock; switches: Switch[]; ready: { open: () => void; count: () => number } }

/** One tap further in. The first menu has to be all the way gone before the next one can open. */
function addGroup(menu: Menu, title: string, icon: string, at: { x: number; y: number }, fill: (to: Menu) => void): void {
  menu.addItem(entry => entry.setTitle(`${title}…`).setIcon(icon).onClick(() => {
    window.setTimeout(() => {
      const next = new Menu();
      fill(next);
      next.showAtPosition(at);
    }, 150);
  }));
}

function addSwitches(menu: Menu, { lock, switches }: MenuParts): void {
  menu.addItem(entry => entry.setTitle(lock.isUnlocked() ? "Lock home page" : "Unlock home page to edit")
    .setIcon(lock.isUnlocked() ? "lock" : "lock-open").onClick(() => { lock.toggle(); }));
  for (const { title, toggle, careful } of switches) {
    menu.addItem(entry => entry.setTitle(title).setChecked(toggle.isOn()).onClick(() => {
      if (careful && toggle.isOn() && Date.now() - warned > CAREFUL_MS) {
        warned = Date.now();
        new Notice(`${title} is on, and it stays on. ${careful}`, CAREFUL_MS);
        return;
      }
      toggle.toggle();
      new Notice(`${title}: ${toggle.isOn() ? "on" : "off"}.`);
    }));
  }
}

/** The ones that stand alone first, then the 3JS ones, since that's the engine he picked. */
function addTests(menu: Menu, { rooms }: MenuParts): void {
  const place = ({ under }: Door) => !under ? 0 : under === "3JS" ? 1 : 2;
  for (const { name, title, under, open } of [...rooms()].sort((a, b) => place(a) - place(b))) {
    menu.addItem(entry => entry.setTitle(name || title).setIcon(under ? "box" : "list-checks").onClick(open));
  }
}

/** Everything on Obsidian's own three lines button, and two more. That list isn't in the public plugin API, so read it with care. */
function addEverythingElse(menu: Menu, app: App, { showWords }: MenuParts): void {
  const { leftRibbon } = app.workspace as unknown as { leftRibbon?: { items?: RibbonItem[] } };
  const { commands } = app as App & { commands?: { executeCommandById?: (id: string) => boolean } };
  for (const item of leftRibbon?.items ?? []) {
    const { title, icon, hidden, callback } = item;
    // The house already does that one.
    if (hidden || !title || !callback || title === "Go home") continue;
    menu.addItem(entry => entry.setTitle(title).setIcon(icon ?? null).onClick(event => {
      callback(event instanceof MouseEvent ? event : new MouseEvent("click"));
    }));
  }
  menu.addSeparator();
  // Lighter than a snapshot, and good for reading a settings page exactly.
  menu.addItem(entry => entry.setTitle("Send Claude the words on this screen").setIcon("text").onClick(showWords));
  menu.addItem(entry => entry.setTitle("Open command palette").setIcon("terminal").onClick(() => {
    commands?.executeCommandById?.("command-palette:open");
  }));
}

/** Two lines on purpose (Darren, Dec 29, 2026): Sync and update, and More. Anything waiting on him, or switched off by accident, still shows at the top. */
function openLinesMenu(plugin: Plugin, at: { x: number; y: number }, parts: MenuParts, whole = false): Menu {
  const { app } = plugin;
  const { ready } = parts;
  const menu = new Menu();
  if (ready.count()) menu.addItem(entry => entry.setTitle(`Claude has ${ready.count()} ready`).setIcon("list-checks").onClick(ready.open));
  // Without this nothing from Claude comes in, so while it's off the way back on stays in plain sight.
  for (const { title, toggle, careful } of parts.switches) if (careful && !toggle.isOn()) {
    menu.addItem(entry => entry.setTitle(`${title} is OFF. Tap to turn it on`).setIcon("alert-triangle").onClick(() => {
      toggle.toggle();
      new Notice(`${title}: on.`);
    }));
  }
  menu.addItem(entry => entry.setTitle("Sync and update").setIcon("refresh-cw").onClick(() => { syncAndUpdate(plugin); }));
  if (whole) {
    // Claude's map of the phone reads all of it at once.
    addSwitches(menu, parts);
    addTests(menu, parts);
    addEverythingElse(menu, app, parts);
  } else addGroup(menu, "More", "more-horizontal", at, more => {
    addGroup(more, "Switches", "sliders-horizontal", at, to => { addSwitches(to, parts); });
    addGroup(more, "Tests", "list-checks", at, to => { addTests(to, parts); });
    addGroup(more, "Everything else", "layout-grid", at, to => { addEverythingElse(to, app, parts); });
  });
  menu.showAtPosition(at);
  return menu;
}

const SPOT_KEY = "gemini-helper-home-button-spot";
const VERSION_KEY = "gemini-helper-last-version";

export interface HomeStackActions {
  openChat: () => Promise<void>;
  startVoiceCall: () => Promise<void>;
}

/** A house that floats over every screen. One tap shows the other shortcuts, the next tap goes home, a drag moves it. */
export function registerHomeButton(plugin: Plugin, actions: HomeStackActions): void {
  const { app } = plugin;
  const run = (name: string, action: () => void | Promise<void>) => () => {
    Promise.resolve().then(action).catch((error: unknown) => {
      new Notice(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    });
  };
  const lock = registerHomeLock(plugin);
  const goHome = run("Home button", () => openHome(app, lock.isUnlocked()));
  const switches: Switch[] = [
    { title: "Open to home after a break", toggle: registerHomeReturn(plugin, goHome) },
    { title: "Sync by itself", toggle: registerAutoSync(plugin, () => startSync(app)), careful: "To turn it off, open this menu and tap it again. Then nothing from Claude comes in until it's back on." },
    { title: "Stamp new notes", toggle: registerNoteStamp(plugin) },
  ];
  const thumb = registerThumbDot(plugin);
  switches.push({ title: "Show my thumb, for the TV", toggle: thumb });
  const pad = registerTouchPad(plugin);
  switches.push({ title: "Touch pad with a cursor, for the TV", toggle: pad });
  registerSyncMemory(plugin);
  registerBars(plugin);
  // Filled in once the house is built.
  let showNumber = () => { /* no house yet */ };
  const table = registerTable(plugin), tests = registerRooms(plugin);
  registerWorkbench(plugin);
  registerLoadBars(plugin);
  // A room test is worth nothing until Claude can read it, so it goes out right away instead of waiting its turn.
  let sending: number | undefined;
  const send = (file: { path: string }) => {
    if (!/\/Workspace\/((Room|AI) Tests|Workbench Answers|Bars|Plugin Updates)\.md$/.test(file.path)) return;
    window.clearTimeout(sending);
    sending = window.setTimeout(() => { startSync(app); }, 3000);
  };
  app.workspace.onLayoutReady(() => {
    plugin.registerEvent(app.vault.on("create", send));
    plugin.registerEvent(app.vault.on("modify", send));
  });
  // Notes that come in with the first sync get a chance to land first.
  const check = window.setTimeout(() => {
    testOnce(app).catch((error: unknown) => { console.error("Couldn't test the AIs", error); });
  }, 20_000);
  plugin.register(() => { window.clearTimeout(sending); window.clearTimeout(check); });
  registerSteward(plugin, () => startSync(app));
  registerCamera(plugin, () => sendShot(app, activeDocument, () => startSync(app)), () => startSync(app));
  const screens = registerScreenWatch(plugin, () => startSync(app));
  const ready = registerApplyList(plugin, {
    homePath: () => findHomePath(app.vault.getMarkdownFiles().map(file => file.path)),
    sync: () => startSync(app),
    changed: () => { showNumber(); },
    look: top => { sendLook(app, activeDocument, () => startSync(app), top); },
    screens: screens.set,
    wants: registerWantedUpdate(plugin, () => openDocuments(app)),
    // The table has its own button on the house, so it goes along to every screen.
  });
  switches.push({ title: "Run safe jobs by itself", toggle: ready.safeJobs });
  const menuParts: MenuParts = { rooms: () => tests, showWords: () => { phoneMap.showScreen(); }, lock, switches, ready };
  const phoneMap = registerPhoneMap(plugin, {
    documents: () => openDocuments(app),
    openMenu: () => openLinesMenu(plugin, { x: 40, y: 200 }, menuParts, true),
    sync: () => startSync(app),
  });
  plugin.addCommand({ id: "go-home", name: "Go home", icon: "house", callback: goHome });
  plugin.addCommand({ id: "talk-to-steward", name: "Talk to the Steward", icon: "mic", callback: () => { openStewardTalk(plugin); } });
  plugin.addCommand({ id: "send-picture", name: "Send Claude a picture", icon: "image", callback: () => { sendPicture(app, activeDocument, () => startSync(app)); } });
  plugin.addCommand({ id: "send-snapshot", name: "Send Claude a snapshot of this screen", icon: "camera", callback: () => { sendSnapshot(app, activeDocument, () => startSync(app)); } });
  plugin.addCommand({ id: "sync-and-update", name: "Sync and update", icon: "refresh-cw", callback: () => { syncAndUpdate(plugin); } });
  plugin.addRibbonIcon("house", "Go home", goHome);
  const symbols = symbolSet(app).pictures;
  const shortcuts: { icon: string; label: string; act: (at: { x: number; y: number }, home: () => void, doc: Document) => void; twice?: (doc: Document) => void; stay?: boolean; /** Taps open these beside the button, and each one does its own job. */ asks?: Choice[]; /** What holding it down does. */ hold?: (doc: Document) => void; /** Stands beside the house instead of in the column under it. */ beside?: boolean }[] = [
    // Darren's order, from the house down (Dec 29, 2026). The wave may move to the front page one day.
    // These are his names for them (Dec 30, 2026). One word each, so the iPhone's Voice Control hears "Tap Menu". The gear goes by Gear and by Settings.
    { icon: "menu", label: "Menu", act: at => { openLinesMenu(plugin, at, menuParts); }, beside: true },
    // One tap for the workbench, two for the game table (Darren, Jan 1, 2027).
    { icon: symbols.Table, label: "Table", act: table.open, twice: table.play },
    { icon: symbols.Vault, label: "Vault", act: at => { openVaultMenu(app, ready.vaults(), at); } },
    // Leaves settings and pop-ups open, since those are what Claude needs to see.
    {
      icon: symbols.Camera,
      label: "Camera",
      act: () => { /* it asks which one */ },
      asks: [
        { icon: "camera", words: "Screenshot", label: "Screenshot", act: doc => { sendSnapshot(app, doc, () => startSync(app)); } },
        { icon: "image", words: "Photo", label: "Photo", act: doc => { sendPicture(app, doc, () => startSync(app)); } },
      ],
      // Held down, it goes straight to his photos.
      hold: doc => { sendPicture(app, doc, () => startSync(app)); },
      stay: true,
    },
    { icon: symbols.Gear, label: "Gear, Settings", act: run("Settings button", () => openSettings(app)) },
    { icon: symbols.Folder, label: "Folder", act: run("Files button", () => toggleFiles(app)) },
    {
      // His waveform, back in place of the chat bubble (Darren, Dec 30, 2026).
      icon: symbols.Chat,
      label: "Chat",
      act: run("Voice button", actions.startVoiceCall),
      twice: run("Chat button", actions.openChat),
      // Claude shuts off, and he talks to her ("A voice switch in the vault", Darren, Dec 30, 2026).
      hold: () => { openStewardTalk(plugin); },
    },
  ];

  app.workspace.onLayoutReady(() => {
    const mainDoc = app.workspace.containerEl.ownerDocument;
    // A house left behind by an older version would sit on top of this one and answer to nobody.
    for (const page of openDocuments(app)) for (const old of Array.from(page.querySelectorAll(".gemini-helper-home-stack"))) old.remove();
    let spot = readSpot(app.loadLocalStorage(SPOT_KEY));
    const houses = new Map<Document, { place: () => void; keepOnTop: () => void; show: () => void; remove: () => void }>();
    showNumber = () => { for (const { show } of houses.values()) show(); };
    const placeAll = () => { for (const { place } of houses.values()) place(); };
    // One answer for every page. A side page can reload between two taps, and its new house must still know the menu was open.
    let open = false;
    const showAll = (value: boolean) => {
      open = value;
      for (const { show } of houses.values()) show();
    };
    const foldAll = () => { showAll(false); };
    /** Closes whatever is in the way first, and does the job either way. */
    const clearThen = (tappedOn: Document, action: () => void) => {
      foldAll();
      void closePopups(app, tappedOn).catch((error: unknown) => { console.error("Couldn't close a pop-up", error); }).then(action);
    };

    const build = (doc: Document) => {
      const win = doc.defaultView ?? window;
      const timers = { set: (fn: () => void, ms: number) => win.setTimeout(fn, ms), clear: (id: number) => { win.clearTimeout(id); } };
      // Plain browser calls only: a page of its own may lack Obsidian's helpers.
      // First in line, so it hears a touch before the house does.
      const unpad = pad.watch(doc);
      const stack = doc.createElement("div");
      stack.className = "gemini-helper-home-stack";
      stack.setAttribute("popover", "manual");
      doc.body.appendChild(stack);
      if (doc !== mainDoc && win.getComputedStyle(stack).touchAction !== "none") borrowStyles(mainDoc, doc);

      // The page's own width, not the window's: the window reports a wider number when something hangs off the side.
      const size = () => ({ width: doc.documentElement.clientWidth || win.innerWidth, height: win.innerHeight });
      const place = () => {
        const { width, height } = size();
        const { left, top } = spotToPixels(spot, width, height, topEdge(doc));
        stack.style.left = `${left}px`;
        stack.style.top = `${top}px`;
        stack.classList.toggle("opens-up", opensUp(top, height, shortcuts.filter(({ beside }) => !beside).length));
        // To the left of the house, unless the house is too close to the left edge.
        stack.classList.toggle("sides-right", left < BUTTON + GAP);
      };
      let hideChoices = () => { /* nothing to pick yet */ };
      const fresh = addFreshChat(doc, YELLOW);
      const show = () => {
        fresh.show(ready.fresh());
        stack.classList.toggle("is-open", open);
        if (!open) hideChoices();
        // The number on the house: how many things Claude has ready.
        if (ready.count()) stack.dataset.ready = String(ready.count());
        else delete stack.dataset.ready;
        place();
      };
      // The browser's top layer sits over pop-ups on the same page, and doesn't slide away with them.
      const keepOnTop = () => {
        if (!stack.isConnected) doc.body.appendChild(stack);
        if (typeof stack.showPopover === "function" && !stack.matches(":popover-open")) stack.showPopover();
        fresh.show(ready.fresh());
        place();
      };
      keepOnTop();
      show();
      plugin.registerDomEvent(win, "resize", place);

      const taps = new Map<Element, () => void>();
      const addButton = (parent: HTMLElement, icon: string, label: string, tap: () => void) => {
        const button = doc.createElement("button");
        button.className = "gemini-helper-home-button";
        button.type = "button";
        button.setAttribute("aria-label", label);
        parent.appendChild(button);
        setFace(button, icon);
        taps.set(button, tap);
        return button;
      };
      // A picture or an emoji goes in as it is, in its own colors (Darren, Dec 30, 2026). Anything else is the name of a drawn icon.
      const setFace = (button: HTMLElement, icon: string) => {
        button.replaceChildren();
        if (isPicture(icon)) {
          const face = doc.createElement("img");
          face.className = "gemini-helper-home-picture";
          face.src = icon;
          face.alt = "";
          face.draggable = false;
          button.appendChild(face);
        } else if ((icon.codePointAt(0) ?? 0) > 127) {
          const face = doc.createElement("span");
          face.className = "gemini-helper-home-face";
          face.textContent = icon;
          button.appendChild(face);
        } else setIcon(button, icon);
      };
      // No timing here: the first tap opens the shortcuts, and the next one goes home, fast or slow.
      const house = addButton(stack, symbols.House, "House", () => {
        if (!open) {
          showAll(true);
          return;
        }
        clearThen(doc, goHome);
      });
      // Tapping anywhere else folds the shortcuts away without going home.
      plugin.registerDomEvent(doc, "pointerdown", event => {
        if (open && !stack.contains(event.target as Node)) foldAll();
      }, { capture: true });
      house.classList.add("is-house");
      const extras = doc.createElement("div");
      extras.className = "gemini-helper-home-extras";
      stack.appendChild(extras);
      const side = doc.createElement("div");
      side.className = "gemini-helper-home-side";
      stack.appendChild(side);
      const holds = new Map<Element, () => void>();
      for (const { icon, label, act, twice, stay, asks, hold, beside } of shortcuts) {
        if (asks) {
          const made = addButton(extras, icon, label, () => { choices.toggle(made); });
          const choices = addChoices(extras, asks, addButton, foldAll);
          hideChoices = choices.hide;
          if (hold) holds.set(made, () => { foldAll(); hold(doc); });
          continue;
        }
        // Picking a shortcut closes whatever is in the way, does its job and folds the rest away again.
        const pick = (action: () => void) => () => { clearThen(doc, action); };
        const once = () => {
          const { left, top } = stack.getBoundingClientRect();
          if (stay) {
            foldAll();
            act({ x: left, y: top }, goHome, doc);
            return;
          }
          clearThen(doc, () => { act({ x: left, y: top }, () => { clearThen(doc, goHome); }, doc); });
        };
        const made = addButton(beside ? side : extras, icon, label, twice ? tapCounter(once, stay ? () => { foldAll(); twice(doc); } : pick(() => { twice(doc); }), timers) : once);
        if (hold) holds.set(made, () => { foldAll(); hold(doc); });
      }

      // Hold the house, tap a style ("I need to do this on the fly." "I should like press and hold.", Darren, Dec 30, 2026).
      holds.set(house, () => {
        const { left, top } = stack.getBoundingClientRect();
        foldAll();
        const menu = new Menu(), now = symbolSet(app);
        for (const set of ALL_SETS) menu.addItem(entry => entry.setTitle(set.name).setChecked(set === now).onClick(() => {
          pickSymbolSet(app, set.id);
          // The buttons open up, so he sees the new look on all of them.
          window.setTimeout(() => { showAll(true); }, 150);
        }));
        menu.showAtPosition({ x: left, y: top }, doc);
      });
      const repaint = () => {
        const { pictures } = symbolSet(app);
        for (const button of taps.keys()) {
          const name = buttonName(button.getAttribute("aria-label") ?? "");
          if (name) setFace(button as HTMLElement, pictures[name]);
        }
      };
      const unwatchSet = watchSymbolSet(repaint);
      repaint();

      // Fingers are followed by hand: iPhones drop the browser's own click when a tap wobbles.
      let press: { id: number; x: number; y: number; dx: number; dy: number; button?: Element; dragged: boolean; held: boolean; timer: number } | undefined;
      let lastPress = -Infinity;
      const buttonAt = (target: EventTarget | null) => (target as Element | null)?.closest(".gemini-helper-home-button") ?? undefined;
      plugin.registerDomEvent(stack, "pointerdown", event => {
        if (!event.isPrimary || event.button !== 0) return;
        const box = house.getBoundingClientRect();
        press = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          // Where the finger grabbed, measured from the house, so it doesn't jump when a drag starts.
          dx: event.clientX - (box.left + HOUSE / 2),
          dy: event.clientY - (box.top + HOUSE / 2),
          button: buttonAt(event.target),
          dragged: false,
          held: false,
          timer: 0,
        };
        const { button } = press, mine = press;
        // A button that can be held lights up once it's been held long enough.
        if (button && holds.has(button)) press.timer = win.setTimeout(() => {
          if (press !== mine || mine.dragged) return;
          mine.held = true;
          button.classList.add("is-held");
        }, HOLD_MS);
        stack.setPointerCapture(event.pointerId);
      });
      plugin.registerDomEvent(stack, "pointermove", event => {
        if (!press || event.pointerId !== press.id) return;
        if (!press.dragged && !isDrag(event.clientX - press.x, event.clientY - press.y)) return;
        press.dragged = true;
        const { width, height } = size();
        spot = pointToSpot(event.clientX - press.dx, event.clientY - press.dy, width, height);
        place();
      });
      const saveSpot = () => {
        app.saveLocalStorage(SPOT_KEY, spot);
        placeAll();
      };
      plugin.registerDomEvent(stack, "pointerup", event => {
        if (!press || event.pointerId !== press.id) return;
        const { dragged, button, held, timer } = press;
        press = undefined;
        win.clearTimeout(timer);
        button?.classList.remove("is-held");
        lastPress = win.performance.now();
        if (dragged) saveSpot();
        // Waits for the finger to be fully up: closing a page any sooner lets the tap fall through to the one behind it.
        else if (button) window.setTimeout(() => { (held ? holds : taps).get(button)?.(); }, 20);
      });
      plugin.registerDomEvent(stack, "pointercancel", () => {
        if (press?.dragged) saveSpot();
        if (press) win.clearTimeout(press.timer);
        press?.button?.classList.remove("is-held");
        press = undefined;
      });
      // Stops the page from sliding along with a drag, and the leftover click from landing on whatever is behind a button that just folded away.
      keepTouches(stack, (type, handler, options) => { plugin.registerDomEvent(win, type, handler, options); });
      // A click with no finger behind it comes from a keyboard or VoiceOver.
      plugin.registerDomEvent(stack, "click", event => {
        if (win.performance.now() - lastPress < 700) return;
        const button = buttonAt(event.target);
        if (button) taps.get(button)?.();
      });
      const unwatch = thumb.watch(doc);
      return { place, keepOnTop, show, remove: () => { unpad(); unwatch(); unwatchSet(); fresh.remove(); stack.remove(); } };
    };

    const refresh = () => {
      const docs = openDocuments(app);
      for (const [doc, house] of houses) {
        if (docs.has(doc)) continue;
        house.remove();
        houses.delete(doc);
      }
      for (const doc of docs) {
        const house = houses.get(doc);
        if (house) house.keepOnTop();
        else if (doc.body) houses.set(doc, build(doc));
      }
    };
    refresh();
    // Says so when a new version is really running. BRAT can report "completed" without one.
    const { version } = plugin.manifest;
    if (app.loadLocalStorage(VERSION_KEY) !== version) {
      app.saveLocalStorage(VERSION_KEY, version);
      new Notice(`RPG Engine ${version} is on.`, 10_000);
    }
    plugin.register(() => { for (const { remove } of houses.values()) remove(); });
    plugin.registerDomEvent(mainDoc, "visibilitychange", refresh);
    plugin.registerEvent(app.workspace.on("layout-change", refresh));
    plugin.registerEvent(app.workspace.on("active-leaf-change", refresh));
    // Nothing announces settings or a side panel opening, so take a quick look now and then.
    plugin.registerInterval(window.setInterval(refresh, 700));
  });
}
