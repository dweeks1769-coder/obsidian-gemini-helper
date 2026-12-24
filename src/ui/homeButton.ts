import { Notice, Platform, setIcon, type App, type Plugin, type TFile, type WorkspaceLeaf } from "obsidian";
import { isDrag, pointToSpot, readSpot, spotToPixels } from "./homeButtonPosition";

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

const SPOT_KEY = "gemini-helper-home-button-spot";

/** A small house that floats over every screen. Tap it to go home, drag it to move it. */
export function registerHomeButton(plugin: Plugin): void {
  const { app } = plugin;
  const go = () => {
    openHome(app).catch((error: unknown) => {
      new Notice(`Home button: ${error instanceof Error ? error.message : String(error)}`);
    });
  };
  plugin.addCommand({ id: "go-home", name: "Go home", icon: "house", callback: go });
  plugin.addRibbonIcon("house", "Go home", go);
  app.workspace.onLayoutReady(() => {
    const doc = app.workspace.containerEl.ownerDocument;
    const win = doc.defaultView ?? window;
    const button = doc.body.createEl("button", {
      cls: "gemini-helper-home-button",
      attr: { type: "button", "aria-label": "Go home" },
    });
    setIcon(button, "house");
    plugin.register(() => button.remove());

    let spot = readSpot(app.loadLocalStorage(SPOT_KEY));
    const place = () => {
      const { left, top } = spotToPixels(spot, win.innerWidth, win.innerHeight);
      button.setCssStyles({ left: `${left}px`, top: `${top}px` });
    };
    place();
    plugin.registerDomEvent(win, "resize", place);

    let start: { x: number; y: number } | undefined;
    let dragged = false;
    plugin.registerDomEvent(button, "pointerdown", event => {
      start = { x: event.clientX, y: event.clientY };
      dragged = false;
      button.setPointerCapture(event.pointerId);
    });
    plugin.registerDomEvent(button, "pointermove", event => {
      if (!start) return;
      if (!dragged && !isDrag(event.clientX - start.x, event.clientY - start.y)) return;
      dragged = true;
      spot = pointToSpot(event.clientX, event.clientY, win.innerWidth, win.innerHeight);
      place();
    });
    const drop = () => {
      if (start && dragged) app.saveLocalStorage(SPOT_KEY, spot);
      start = undefined;
    };
    plugin.registerDomEvent(button, "pointerup", drop);
    plugin.registerDomEvent(button, "pointercancel", drop);
    plugin.registerDomEvent(button, "click", () => {
      // Letting go after a drag also fires a click; that one only moved the house.
      if (dragged) {
        dragged = false;
        return;
      }
      closePopups(doc);
      go();
    });
  });
}
