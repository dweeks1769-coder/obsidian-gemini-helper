import { Menu, Notice, Platform, setIcon, type App, type Plugin, type TFile, type WorkspaceLeaf } from "obsidian";
import { HOUSE, isDrag, opensUp, pointToSpot, readSpot, spotToPixels } from "./homeButtonPosition";
import { houseTaps, tapCounter } from "./tapCounter";

/**
 * Finds the vault's front door: a top-level note called "Home", or one whose
 * name ends in "Dashboard" (such as "Fallout Dashboard"). No game names here,
 * so the same button works in any vault.
 */
export function findHomePath(paths: string[]): string | undefined {
  const topLevel = paths.filter(path => !path.includes("/")).sort();
  return topLevel.find(path => /^home\.md$/i.test(path))
    ?? topLevel.find(path => /(^|\s)dashboard\.md$/i.test(path));
}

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

export async function openHome(app: App): Promise<void> {
  const files = app.vault.getMarkdownFiles();
  const path = findHomePath(files.map(file => file.path));
  const home = files.find(file => file.path === path);
  if (!home) {
    new Notice("No home note found. Name one Home, or end its name with Dashboard, outside any folder.");
    return;
  }
  // On a phone the side panels cover the note, so close them first.
  if (Platform.isMobile) {
    app.workspace.leftSplit.collapse();
    app.workspace.rightSplit.collapse();
  }
  const leaf = pickLeaf(app, home);
  await leaf.openFile(home, { active: true });
  await app.workspace.revealLeaf(leaf);
}

/** Closes settings and any pop-ups, top one first, the same way a tap on their X does. */
function closePopups(doc: Document): void {
  const open = Array.from(doc.querySelectorAll<HTMLElement>(".modal-container")).reverse();
  for (const popup of open) {
    const close = popup.querySelector<HTMLElement>(".modal-close-button") ?? popup.querySelector<HTMLElement>(".modal-bg");
    close?.click();
  }
}

/** Opens Obsidian's own settings. The settings window isn't in the public plugin API, so check before calling it. */
function openSettings(app: App): void {
  const { setting } = app as App & { setting?: { open?: () => void } };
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

interface RibbonItem { title?: string; icon?: string; hidden?: boolean; callback?: (event: MouseEvent) => unknown }

interface NamedCommand { id: string; name: string }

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

/** One tap for both: bring notes up to date, then look for a new version of this plugin. */
function syncAndUpdate(app: App): void {
  const { commands } = app as App & {
    commands?: { commands?: Record<string, NamedCommand>; executeCommandById?: (id: string) => boolean };
  };
  const { sync, update } = findSyncCommands(Object.values(commands?.commands ?? {}));
  if (sync) commands?.executeCommandById?.(sync);
  else new Notice("Couldn't find Easy Git's sync command. Check that Easy Git is on.");
  if (update) commands?.executeCommandById?.(update);
  else new Notice("Couldn't find BRAT's update command. Check that BRAT is on.");
}

/** The same list as Obsidian's three lines button. That list isn't in the public plugin API, so read it with care. */
function openLinesMenu(app: App, at: { x: number; y: number }, goHome: () => void): void {
  const { leftRibbon } = app.workspace as unknown as { leftRibbon?: { items?: RibbonItem[] } };
  const { commands } = app as App & { commands?: { executeCommandById?: (id: string) => boolean } };
  const menu = new Menu();
  menu.addItem(entry => entry.setTitle("Go home").setIcon("house").onClick(goHome));
  menu.addItem(entry => entry.setTitle("Sync and update").setIcon("refresh-cw").onClick(() => { syncAndUpdate(app); }));
  menu.addSeparator();
  for (const item of leftRibbon?.items ?? []) {
    const { title, icon, hidden, callback } = item;
    if (hidden || !title || !callback) continue;
    menu.addItem(entry => entry.setTitle(title).setIcon(icon ?? null).onClick(event => {
      callback(event instanceof MouseEvent ? event : new MouseEvent("click"));
    }));
  }
  menu.addSeparator();
  menu.addItem(entry => entry.setTitle("Open command palette").setIcon("terminal").onClick(() => {
    commands?.executeCommandById?.("command-palette:open");
  }));
  menu.showAtPosition(at);
}

const SPOT_KEY = "gemini-helper-home-button-spot";

export interface HomeStackActions {
  openChat: () => Promise<void>;
  openVoiceCall: () => Promise<void>;
}

/** A house that floats over every screen. One tap shows or hides the other shortcuts, two quick taps go home, a drag moves it. */
export function registerHomeButton(plugin: Plugin, actions: HomeStackActions): void {
  const { app } = plugin;
  const run = (name: string, action: () => void | Promise<void>) => () => {
    Promise.resolve().then(action).catch((error: unknown) => {
      new Notice(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    });
  };
  const goHome = run("Home button", () => openHome(app));
  plugin.addCommand({ id: "go-home", name: "Go home", icon: "house", callback: goHome });
  plugin.addCommand({ id: "sync-and-update", name: "Sync and update", icon: "refresh-cw", callback: () => { syncAndUpdate(app); } });
  plugin.addRibbonIcon("house", "Go home", goHome);
  const shortcuts: { icon: string; label: string; act: (at: { x: number; y: number }) => void; twice?: () => void }[] = [
    { icon: "settings", label: "Open settings", act: run("Settings button", () => openSettings(app)) },
    { icon: "folder", label: "Show files", act: run("Files button", () => toggleFiles(app)) },
    { icon: "menu", label: "Open menu", act: at => { openLinesMenu(app, at, goHome); } },
    {
      icon: "audio-lines",
      label: "Open chat. Tap twice for a voice call",
      act: run("Chat button", actions.openChat),
      twice: run("Voice button", actions.openVoiceCall),
    },
  ];

  app.workspace.onLayoutReady(() => {
    const doc = app.workspace.containerEl.ownerDocument;
    const win = doc.defaultView ?? window;
    const timers = { set: (fn: () => void, ms: number) => win.setTimeout(fn, ms), clear: (id: number) => { win.clearTimeout(id); } };
    const stack = doc.body.createDiv({ cls: "gemini-helper-home-stack", attr: { popover: "manual" } });
    plugin.register(() => stack.remove());

    let open = false;
    let spot = readSpot(app.loadLocalStorage(SPOT_KEY));
    // The page's own width, not the window's: the window reports a wider number when something hangs off the side.
    const size = () => ({ width: doc.documentElement.clientWidth || win.innerWidth, height: win.innerHeight });
    const place = () => {
      const { width, height } = size();
      const { left, top } = spotToPixels(spot, width, height);
      stack.setCssStyles({ left: `${left}px`, top: `${top}px` });
      stack.toggleClass("opens-up", opensUp(top, height, shortcuts.length));
    };
    const setOpen = (value: boolean) => {
      open = value;
      stack.toggleClass("is-open", open);
      place();
    };
    // The browser's top layer sits over side panels, settings and pop-ups, and doesn't slide away with them.
    const keepOnTop = () => {
      if (!stack.isConnected) doc.body.appendChild(stack);
      if (typeof stack.showPopover === "function" && !stack.matches(":popover-open")) stack.showPopover();
      place();
    };
    keepOnTop();
    plugin.registerDomEvent(win, "resize", place);
    plugin.registerDomEvent(doc, "visibilitychange", keepOnTop);
    plugin.registerEvent(app.workspace.on("layout-change", keepOnTop));
    plugin.registerEvent(app.workspace.on("active-leaf-change", keepOnTop));

    const taps = new Map<HTMLElement, () => void>();
    const addButton = (parent: HTMLElement, icon: string, label: string, tap: () => void) => {
      const button = parent.createEl("button", {
        cls: "gemini-helper-home-button",
        attr: { type: "button", "aria-label": label },
      });
      setIcon(button, icon);
      taps.set(button, tap);
      return button;
    };
    const house = addButton(stack, "house", "Show shortcuts. Tap twice to go home", houseTaps(
      () => { setOpen(!open); },
      () => {
        setOpen(false);
        closePopups(doc);
        goHome();
      },
      () => win.performance.now(),
    ));
    house.addClass("is-house");
    const extras = stack.createDiv({ cls: "gemini-helper-home-extras" });
    for (const { icon, label, act, twice } of shortcuts) {
      // Picking a shortcut closes whatever is in the way, does its job and folds the rest away again.
      const pick = (action: () => void) => () => {
        closePopups(doc);
        setOpen(false);
        action();
      };
      const once = pick(() => {
        const { left, top } = stack.getBoundingClientRect();
        act({ x: left, y: top });
      });
      addButton(extras, icon, label, twice ? tapCounter(once, pick(twice), timers) : once);
    }

    // Fingers are followed by hand: iPhones drop the browser's own click when a tap wobbles.
    let press: { id: number; x: number; y: number; dx: number; dy: number; button?: HTMLElement; dragged: boolean } | undefined;
    let lastPress = -Infinity;
    plugin.registerDomEvent(stack, "pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      const box = house.getBoundingClientRect();
      const button = (event.target as Element).closest<HTMLElement>(".gemini-helper-home-button") ?? undefined;
      press = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        // Where the finger grabbed, measured from the house, so it doesn't jump when a drag starts.
        dx: event.clientX - (box.left + HOUSE / 2),
        dy: event.clientY - (box.top + HOUSE / 2),
        button,
        dragged: false,
      };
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
    plugin.registerDomEvent(stack, "pointerup", event => {
      if (!press || event.pointerId !== press.id) return;
      const { dragged, button } = press;
      press = undefined;
      lastPress = win.performance.now();
      if (dragged) app.saveLocalStorage(SPOT_KEY, spot);
      else if (button) taps.get(button)?.();
    });
    plugin.registerDomEvent(stack, "pointercancel", () => {
      if (press?.dragged) app.saveLocalStorage(SPOT_KEY, spot);
      press = undefined;
    });
    // Stops the leftover click from landing on whatever is behind a button that just folded away.
    plugin.registerDomEvent(stack, "touchend", event => { event.preventDefault(); }, { passive: false });
    // A click with no finger behind it comes from a keyboard or VoiceOver.
    plugin.registerDomEvent(stack, "click", event => {
      if (win.performance.now() - lastPress < 700) return;
      const button = (event.target as Element).closest<HTMLElement>(".gemini-helper-home-button");
      if (button) taps.get(button)?.();
    });
  });
}
