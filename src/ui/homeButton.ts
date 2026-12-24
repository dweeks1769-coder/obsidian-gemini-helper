import { Notice, Platform, setIcon, type App, type Plugin, type TFile, type WorkspaceLeaf } from "obsidian";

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

/** A small house that floats over every note and side panel, even while editing. */
export function registerHomeButton(plugin: Plugin): void {
  const go = () => {
    openHome(plugin.app).catch((error: unknown) => {
      new Notice(`Home button: ${error instanceof Error ? error.message : String(error)}`);
    });
  };
  plugin.addCommand({ id: "go-home", name: "Go home", icon: "house", callback: go });
  plugin.addRibbonIcon("house", "Go home", go);
  plugin.app.workspace.onLayoutReady(() => {
    const button = plugin.app.workspace.containerEl.ownerDocument.body.createEl("button", {
      cls: "gemini-helper-home-button",
      attr: { type: "button", "aria-label": "Go home" },
    });
    setIcon(button, "house");
    plugin.registerDomEvent(button, "click", go);
    plugin.register(() => button.remove());
  });
}
