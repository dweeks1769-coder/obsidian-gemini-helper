import { Menu, Notice, Platform, setIcon, type App, type Plugin, type TFile, type WorkspaceLeaf } from "obsidian";
import { BUTTON, isDrag, pointToSpot, readSpot, spotToPixels, stackHeight } from "./homeButtonPosition";
import { tapCounter } from "./tapCounter";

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

/** The same list as Obsidian's three lines button. That list isn't in the public plugin API, so read it with care. */
function openLinesMenu(app: App, at: { x: number; y: number }): void {
  const { leftRibbon } = app.workspace as unknown as { leftRibbon?: { items?: RibbonItem[] } };
  const { commands } = app as App & { commands?: { executeCommandById?: (id: string) => boolean } };
  const menu = new Menu();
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

/** A stack of shortcuts that floats over every screen. Tap one to use it, drag any of them to move them all. */
export function registerHomeButton(plugin: Plugin, actions: HomeStackActions): void {
  const { app } = plugin;
  const run = (name: string, action: () => void | Promise<void>) => () => {
    Promise.resolve().then(action).catch((error: unknown) => {
      new Notice(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    });
  };
  const goHome = run("Home button", () => openHome(app));
  plugin.addCommand({ id: "go-home", name: "Go home", icon: "house", callback: goHome });
  plugin.addRibbonIcon("house", "Go home", goHome);
  const settings = run("Settings button", () => openSettings(app));
  const buttons: { icon: string; label: string; act: (event: MouseEvent) => void; twice?: () => void; keepPopups?: boolean }[] = [
    { icon: "house", label: "Go home. Tap twice for more buttons", act: goHome, twice: () => { setOpen(!open); } },
    { icon: "settings", label: "Open settings", act: settings },
    { icon: "folder", label: "Show files", act: run("Files button", () => toggleFiles(app)) },
    { icon: "menu", label: "Open menu", act: event => { openLinesMenu(app, { x: event.clientX, y: event.clientY }); } },
    {
      icon: "audio-lines",
      label: "Open chat. Tap twice for a voice call",
      act: run("Chat button", actions.openChat),
      twice: run("Voice button", actions.openVoiceCall),
    },
    { icon: "x", label: "Close these buttons", act: () => { setOpen(false); }, keepPopups: true },
  ];
  // Only the house shows until it is tapped twice.
  let open = false;
  let setOpen: (value: boolean) => void = () => {};

  app.workspace.onLayoutReady(() => {
    const doc = app.workspace.containerEl.ownerDocument;
    const win = doc.defaultView ?? window;
    const stack = doc.body.createDiv({ cls: "gemini-helper-home-stack" });
    plugin.register(() => stack.remove());
    const tall = () => stackHeight(open ? buttons.length : 1);
    const extras: HTMLElement[] = [];

    let spot = readSpot(app.loadLocalStorage(SPOT_KEY));
    const place = () => {
      const { left, top } = spotToPixels(spot, win.innerWidth, win.innerHeight, tall());
      stack.setCssStyles({ left: `${left}px`, top: `${top}px` });
    };
    place();
    plugin.registerDomEvent(win, "resize", place);
    setOpen = value => {
      open = value;
      for (const extra of extras) extra.toggle(open);
      place();
    };

    // Where the finger grabbed the stack, measured from the house, so it doesn't jump when a drag starts.
    let grab: { x: number; y: number; dx: number; dy: number } | undefined;
    let dragged = false;
    plugin.registerDomEvent(stack, "pointerdown", event => {
      const { left, top } = spotToPixels(spot, win.innerWidth, win.innerHeight, tall());
      grab = {
        x: event.clientX,
        y: event.clientY,
        dx: event.clientX - (left + BUTTON / 2),
        dy: event.clientY - (top + BUTTON / 2),
      };
      dragged = false;
    });
    plugin.registerDomEvent(stack, "pointermove", event => {
      if (!grab) return;
      if (!dragged) {
        if (!isDrag(event.clientX - grab.x, event.clientY - grab.y)) return;
        dragged = true;
        // Only once it is a real drag, so a plain tap still lands on its own button.
        stack.setPointerCapture(event.pointerId);
      }
      spot = pointToSpot(event.clientX - grab.dx, event.clientY - grab.dy, win.innerWidth, win.innerHeight);
      place();
    });
    const drop = () => {
      if (grab && dragged) app.saveLocalStorage(SPOT_KEY, spot);
      grab = undefined;
    };
    plugin.registerDomEvent(stack, "pointerup", drop);
    plugin.registerDomEvent(stack, "pointercancel", drop);

    for (const [index, { icon, label, act, twice, keepPopups }] of buttons.entries()) {
      const button = stack.createEl("button", {
        cls: "gemini-helper-home-button",
        attr: { type: "button", "aria-label": label },
      });
      setIcon(button, icon);
      const isHouse = index === 0;
      if (!isHouse) {
        extras.push(button);
        button.hide();
      }
      let last: MouseEvent | undefined;
      // Picking a button does its job and folds the rest away again.
      const once = () => {
        if (!keepPopups) closePopups(doc);
        if (open) setOpen(false);
        if (last) act(last);
      };
      const tap = twice
        ? tapCounter(once, () => {
          if (!isHouse) {
            closePopups(doc);
            setOpen(false);
          }
          twice();
        }, {
          set: (fn, ms) => win.setTimeout(fn, ms),
          clear: id => win.clearTimeout(id),
        })
        : once;
      plugin.registerDomEvent(button, "click", event => {
        // Letting go after a drag can also fire a click; that one only moved the stack.
        if (dragged) {
          dragged = false;
          return;
        }
        last = event;
        tap();
      });
    }
  });
}
