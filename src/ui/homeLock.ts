import { Notice, type Plugin, type WorkspaceLeaf } from "obsidian";
import { findHomePath } from "./homeButton";

const LOCKED = "gemini-helper-home-locked";

/** Whether this tab shows the front page in a mode where a stray tap brings up the cursor. */
export function needsLock(state: { file?: unknown; mode?: unknown } | undefined, home: string | undefined, unlocked: boolean): boolean {
  return !unlocked && home !== undefined && state?.file === home && state.mode !== "preview";
}

/** Whether a note opened from the locked front page got stuck in its read-only mode. Obsidian carries the mode along when a link is tapped. */
export function needsRelease(state: { file?: unknown; mode?: unknown } | undefined, home: string | undefined, readsByDefault: boolean): boolean {
  return !readsByDefault && typeof state?.file === "string" && state.file !== home && state.mode === "preview";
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
  // Tabs this lock put in Reading view, so only those are handed back for typing.
  const held = new WeakSet<WorkspaceLeaf>();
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

  /** Whether notes are set to open in Reading view anyway. The setting isn't in the public plugin API, so read it with care. */
  const readsByDefault = () => {
    const vault = app.vault as unknown as { getConfig?: (key: string) => unknown };
    return vault.getConfig?.("defaultViewMode") === "preview";
  };

  /** Gives a note back its cursor after the front page's lock came along with the link. */
  const release = async (leaf: WorkspaceLeaf) => {
    if (busy.has(leaf)) return;
    busy.add(leaf);
    try {
      const viewState = leaf.getViewState();
      await leaf.setViewState({ ...viewState, state: { ...viewState.state, mode: "source" } });
    } catch (error) {
      console.error("Couldn't make the note editable", error);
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
      if (home !== undefined && state?.file === home) {
        if (unlocked) held.delete(leaf);
        else held.add(leaf);
        if (needsLock(state, home, unlocked)) void lock(leaf);
      } else if (held.has(leaf) && !busy.has(leaf) && typeof state?.file === "string") {
        // Once only: if he switches the note to Reading view himself, it stays that way.
        held.delete(leaf);
        if (needsRelease(state, home, readsByDefault())) void release(leaf);
      }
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
