import { Notice, type Plugin, type WorkspaceLeaf } from "obsidian";
import { findHomePath } from "./homeButton";

const LOCKED = "gemini-helper-home-locked";

/** Whether this tab shows the front page in a mode where a stray tap brings up the cursor. */
export function needsLock(state: { file?: unknown; mode?: unknown } | undefined, home: string | undefined, unlocked: boolean): boolean {
  return !unlocked && home !== undefined && state?.file === home && state.mode !== "preview";
}

export interface HomeLock {
  isUnlocked: () => boolean;
  /** Lets the front page be edited until another note is opened, or locks it again. */
  toggle: () => void;
}

/** Keeps the vault's front page read only, so a resting thumb can't bring up the cursor and delete things. Links still work. */
export function registerHomeLock(plugin: Plugin): HomeLock {
  const { app } = plugin;
  const busy = new Set<WorkspaceLeaf>();
  let unlocked = false;
  const homePath = () => findHomePath(app.vault.getMarkdownFiles().map(file => file.path));

  const lock = async (leaf: WorkspaceLeaf) => {
    if (busy.has(leaf)) return;
    busy.add(leaf);
    try {
      const viewState = leaf.getViewState();
      await leaf.setViewState({ ...viewState, state: { ...viewState.state, mode: "preview" } });
      // Puts the keyboard and cursor away if they were already up.
      const { containerEl } = leaf.view;
      const focused = containerEl.ownerDocument.activeElement;
      if (focused && containerEl.contains(focused)) (focused as HTMLElement).blur();
    } catch (error) {
      console.error("Couldn't lock the front page", error);
    } finally {
      busy.delete(leaf);
    }
  };

  const check = () => {
    const home = homePath();
    const active = app.workspace.getActiveFile();
    if (active && active.path !== home) unlocked = false;
    for (const leaf of app.workspace.getLeavesOfType("markdown")) {
      const { state } = leaf.getViewState();
      // The title can be renamed even in Reading view, so the stylesheet stops taps on it while locked.
      leaf.view.containerEl.classList.toggle(LOCKED, !unlocked && home !== undefined && state?.file === home);
      if (needsLock(state, home, unlocked)) void lock(leaf);
    }
  };

  const toggle = () => {
    unlocked = !unlocked;
    check();
    new Notice(unlocked ? "Home page unlocked. It locks again when you open another note." : "Home page locked.");
  };

  plugin.addCommand({ id: "toggle-home-lock", name: "Lock or unlock the home page", icon: "lock", callback: toggle });
  app.workspace.onLayoutReady(() => {
    check();
    plugin.registerEvent(app.workspace.on("file-open", check));
    plugin.registerEvent(app.workspace.on("layout-change", check));
    plugin.registerEvent(app.workspace.on("active-leaf-change", check));
    plugin.register(() => {
      for (const leaf of app.workspace.getLeavesOfType("markdown")) leaf.view.containerEl.classList.remove(LOCKED);
    });
  });
  return { isUnlocked: () => unlocked, toggle };
}
