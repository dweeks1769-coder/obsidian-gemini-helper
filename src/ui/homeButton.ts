import { Notice, Platform, setIcon, type App, type Plugin, type TFile, type WorkspaceLeaf } from "obsidian";
import { BUTTON, isDrag, pointToSpot, readSpot, spotToPixels, stackHeight } from "./homeButtonPosition";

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

const SPOT_KEY = "gemini-helper-home-button-spot";

/** House, gear and folder in one stack that floats over every screen. Tap one to use it, drag to move them all. */
export function registerHomeButton(plugin: Plugin): void {
  const { app } = plugin;
  const run = (name: string, action: () => void | Promise<void>) => () => {
    Promise.resolve().then(action).catch((error: unknown) => {
      new Notice(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    });
  };
  const goHome = run("Home button", () => openHome(app));
  plugin.addCommand({ id: "go-home", name: "Go home", icon: "house", callback: goHome });
  plugin.addRibbonIcon("house", "Go home", goHome);
  const buttons = [
    { icon: "house", label: "Go home", act: goHome },
    { icon: "settings", label: "Open settings", act: run("Settings button", () => openSettings(app)) },
    { icon: "folder", label: "Show files", act: run("Files button", () => toggleFiles(app)) },
  ];

  app.workspace.onLayoutReady(() => {
    const doc = app.workspace.containerEl.ownerDocument;
    const win = doc.defaultView ?? window;
    const stack = doc.body.createDiv({ cls: "gemini-helper-home-stack" });
    plugin.register(() => stack.remove());
    const tall = stackHeight(buttons.length);

    let spot = readSpot(app.loadLocalStorage(SPOT_KEY));
    const place = () => {
      const { left, top } = spotToPixels(spot, win.innerWidth, win.innerHeight, tall);
      stack.setCssStyles({ left: `${left}px`, top: `${top}px` });
    };
    place();
    plugin.registerDomEvent(win, "resize", place);

    // Where the finger grabbed the stack, measured from its center, so it doesn't jump when a drag starts.
    let grab: { x: number; y: number; dx: number; dy: number } | undefined;
    let dragged = false;
    plugin.registerDomEvent(stack, "pointerdown", event => {
      const { left, top } = spotToPixels(spot, win.innerWidth, win.innerHeight, tall);
      grab = {
        x: event.clientX,
        y: event.clientY,
        dx: event.clientX - (left + BUTTON / 2),
        dy: event.clientY - (top + tall / 2),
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

    for (const { icon, label, act } of buttons) {
      const button = stack.createEl("button", {
        cls: "gemini-helper-home-button",
        attr: { type: "button", "aria-label": label },
      });
      setIcon(button, icon);
      plugin.registerDomEvent(button, "click", () => {
        // Letting go after a drag can also fire a click; that one only moved the stack.
        if (dragged) {
          dragged = false;
          return;
        }
        closePopups(doc);
        act();
      });
    }
  });
}
