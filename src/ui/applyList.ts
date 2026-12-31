import { getLinkpath, MarkdownRenderChild, MarkdownView, Modal, normalizePath, Notice, TFile, type App, type Plugin } from "obsidian";
import { belongsHere, markDone, parseBuffer, parseJobs, ROADMAP, waiting, type Job } from "./applyListCore";
import { describe as describeRow, hostFor, UNDO_KEY } from "./engineSettings";
import { apply, check, putBack, readChanges, type Change } from "./engineSettingsCore";
import { openChoices, splitLine } from "./choiceSheet";
import { freshLine } from "./freshChat";
import { nameFrontPage } from "./frontPageName";
import { watchCamera } from "./camera";
import { drawMeter } from "./meters";
import { backlog, type Backlog, lanes, projectPercent, readJobs, readSaved, ROLLING_NOTE, saveJobs, SHORT_NOTE, type Job as LiveJob, type Saved } from "./metersCore";
import { dueForLook, parseLook, wantsTop } from "./lookNow";
import { behind, lookAtOthers } from "./others";
import { wantsScreens } from "./screenWatchCore";
import { parseWatch, type Watched } from "./othersCore";
import { claudeFolder } from "./phoneMap";
import { parsePutIn, type PutIn } from "./putInCore";
import type { Toggle } from "./noteStamp";
import { linkTarget, roadmapVersion } from "./roadmapVersion";
import { registerSafeJobs } from "./safeJobs";
import { tapTwice } from "./tapTwice";
import { filesFor, MOVES_KEY, tidy } from "./tidyFiles";
import { blocked, readMoves } from "./tidyFilesCore";
import { drawToday } from "./today";
import { readCheats, readToday, type Today } from "./todayCore";
import { parseVaults, type Vault } from "./vaultBoxes";
import { brokenKeys } from "./settings/keyStatus";
import { DOORS } from "src/core/companions";
import { CHECK_MS, endingKeys, paint, parseFlags, versionState, YELLOW } from "./versionLine";
import { parseEngine } from "./wantedUpdate";

const NOTE = "Apply List.md";
const LOG = "Workspace/Apply Log.md";
const DONE_KEY = "rpg-engine-apply-list-done";
/** Whether he folded the Work Plan. It stays that way until he opens it. */
const FOLD_KEY = "rpg-engine-work-plan-folded";
/** Tomorrow starts folded, so today stays the main thing on the page. */
const TOMORROW_KEY = "rpg-engine-tomorrow-open";
/** The last time he said "look" that already got its picture. */
const LOOK_KEY = "rpg-engine-look-done";
/** The last version that got its green check. */
const CHECKED_KEY = "rpg-engine-version-checked";
/** A moment for the page to settle. The banner comes as soon as it can, because he's already waiting (Darren, Dec 30, 2026). */
const LOOK_WAIT_MS = 500;
const pause = (ms: number) => new Promise<void>(resolve => { window.setTimeout(resolve, ms); });
const why = (error: unknown) => error instanceof Error ? error.message : String(error);

interface Tools { homePath: () => string | undefined; sync: () => boolean; changed: () => void; /** Takes a picture of the screen and sends it, from the very top when asked. */ look: (top: boolean) => void; /** A picture of each new screen, on or off. */ screens: (on: boolean) => void; wants: (version: string, putIn: PutIn[]) => void }

/** The Roadmap the front page links to, on the page itself or in a note shown inside it. */
function findRoadmap(app: App, page: string): TFile | null {
  const cacheOf = (path: string) => app.metadataCache.getCache(path);
  const inside = (cacheOf(page)?.embeds ?? []).map(({ link }) => app.metadataCache.getFirstLinkpathDest(getLinkpath(link), page));
  for (const path of [page, ...inside.map(file => file?.path ?? "")]) {
    const link = path && cacheOf(path)?.links?.find(({ original }) => ROADMAP.test(original));
    const file = link ? app.metadataCache.getFirstLinkpathDest(linkTarget(link.original), path) : null;
    if (file) return file;
  }
  return null;
}

/** Everything Claude has ready, on the front page, with one button for all of it. */
export function registerApplyList(plugin: Plugin, { homePath, sync, changed, look: takePicture, screens, wants }: Tools): { open: () => void; count: () => number; fresh: () => string; safeJobs: Toggle; vaults: () => Vault[] } {
  const { app } = plugin;
  const cards = new Set<() => void>();
  /** Only the job lines, so "updated 2 minutes ago" keeps up without drawing the whole page again. */
  const ticks = new Set<() => void>();
  let jobs: Job[] = [];
  let problem = "";
  let buffer = "";
  let vaults: Vault[] = [];
  /** The jobs going on now, for the bar on the front page. */
  let live: LiveJob[] = [];
  let liveText = "";
  /** When the Rolling Save lane last saved. */
  let saved: Saved | undefined;
  /** How many jobs are waiting on both lists. */
  let count: Backlog | undefined;
  /** The Short Term list, for the boxes under each AI. */
  let shortText = "";
  /** Today's to-do list, under the bar and over the Roadmap. */
  let today: Today = { day: "", items: [] };
  let tomorrow: Today = { day: "", items: [] };
  /** His own cheat sheet, first on the front page (Darren, Dec 30, 2026). */
  let cheats: string[] = [];
  let watch: Watched[] = [];
  /** On the front page: trouble in red, a heads up in yellow, and what's done in green (Darren, Dec 30, 2026). */
  let red: string[] = [], pushback: string[] = [], doubt: string[] = [], purple: string[] = [], yellow: string[] = [], green: string[] = [], ending: string[] = [];
  /** The engine version Claude has ready. */
  let wanted = "";
  /** The green check for a new version shows until then. */
  let checkUntil = 0;
  let busy = false;
  /** The rename a job just started, so the job can wait and see whether it worked. */
  let naming: Promise<void> | undefined;
  let frontPage = "";
  /** How the last run went, shown on the front page until he puts it away. */
  let result = "";
  const redraw = () => {
    for (const draw of cards) draw();
    changed();
  };
  const notePath = () => normalizePath(`${claudeFolder(app)}/${NOTE}`);
  const readRolling = async () => {
    try {
      const file = app.vault.getAbstractFileByPath(normalizePath(`${claudeFolder(app)}/${ROLLING_NOTE}`));
      saved = file instanceof TFile ? readSaved(await app.vault.read(file)) : undefined;
    } catch (error) {
      console.error("Couldn't read the Rolling Save note", error);
    }
  };
  const left = () => waiting(jobs, app.loadLocalStorage(DONE_KEY));

  const read = async () => {
    // Lets the house finish being built first, since it shows the number.
    await Promise.resolve();
    problem = "";
    await readRolling();
    try {
      const file = app.vault.getAbstractFileByPath(notePath());
      const text = file instanceof TFile ? await app.vault.read(file) : "";
      buffer = parseBuffer(text);
      wanted = parseEngine(text);
      vaults = parseVaults(text);
      liveText = text;
      live = readJobs(text);
      const later = app.vault.getAbstractFileByPath(normalizePath(`${claudeFolder(app)}/${SHORT_NOTE}`));
      const shorter = later instanceof TFile ? await app.vault.read(later) : undefined;
      shortText = shorter ?? "";
      count = backlog(text, shorter);
      today = readToday(text);
      tomorrow = readToday(text, "Tomorrow");
      cheats = readCheats(text);
      watch = parseWatch(text);
      wants(wanted, parsePutIn(text, watch));
      screens(wantsScreens(text));
      const asked = parseLook(text);
      if (dueForLook({ asked, done: app.loadLocalStorage(LOOK_KEY), now: Date.now(), visible: app.workspace.containerEl.ownerDocument.visibilityState === "visible" })) {
        app.saveLocalStorage(LOOK_KEY, asked);
        const top = wantsTop(text);
        const soon = window.setTimeout(() => { takePicture(top); }, LOOK_WAIT_MS);
        plugin.register(() => { window.clearTimeout(soon); });
      }
      red = parseFlags(text, "Red");
      ending = endingKeys(text);
      pushback = parseFlags(text, "Pushback");
      doubt = parseFlags(text, "Doubt");
      purple = parseFlags(text, "Purple");
      yellow = parseFlags(text, "Yellow");
      green = parseFlags(text, "Green");
      jobs = parseJobs(text);
    } catch (error) {
      jobs = [];
      problem = why(error);
    }
    redraw();
  };

  /** Only a look, now and then. An outside update waits for Claude to check it. */
  const lookOutside = () => { lookAtOthers(app, watch).then(redraw, (error: unknown) => { console.error("Couldn't look for outside updates", error); }); };

  /** Claude reads this to see how it went, so nobody has to read a message out loud. */
  const log = async (lines: string[]) => {
    const { adapter } = app.vault;
    const path = normalizePath(`${claudeFolder(app)}/${LOG}`);
    const folder = path.slice(0, path.lastIndexOf("/"));
    if (!await adapter.exists(folder)) await app.vault.createFolder(folder);
    const before = await adapter.exists(path) ? await adapter.read(path) : "# APPLY LOG\n";
    await adapter.write(path, `${before.trimEnd()}\n\n${lines.join("\n")}\n`);
  };

  const run = async (picked: Job[], byItself = false) => {
    if (busy || !picked.length) return;
    busy = true;
    for (const draw of cards) draw();
    const lines = [`**${new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}**`, ""];
    const changes: Change[] = [];
    let good = 0;
    try {
      for (const job of picked) {
        try {
          const host = hostFor(app, claudeFolder(app));
          // All of a job or none of it: one step that isn't allowed stops that job before it starts.
          const stopped = check(job.request, host).filter(row => row.status === "blocked").map(describeRow);
          if (stopped.length) throw new Error(stopped.join("; "));
          ({ frontPage } = job);
          naming = undefined;
          const { changed, ran } = await apply(job.request, host);
          changes.push(...changed);
          await naming;
          if (job.moves.length) {
            await tidy(app, job.moves);
            app.saveLocalStorage(MOVES_KEY, job.moves);
          }
          app.saveLocalStorage(DONE_KEY, markDone(app.loadLocalStorage(DONE_KEY), job.id, jobs));
          good += 1;
          lines.push(`- ✅ ${job.title} (${job.id}): settings changed ${changed.length}, commands run ${ran.length}, files moved ${job.moves.length}`);
        } catch (error) {
          lines.push(`- ❌ ${job.title} (${job.id}): ${why(error)}`);
        }
        frontPage = "";
        await pause(400);
      }
      if (changes.length) app.saveLocalStorage(UNDO_KEY, changes);
      await log(lines).catch((error: unknown) => { console.error("Couldn't write the apply log", error); });
      result = good === picked.length ? `Done. ${good} of ${picked.length} worked.` : `${good} of ${picked.length} worked. Claude will see what went wrong.`;
      new Notice(result, 10_000);
      // Nobody tapped anything, so leave nothing behind to put away.
      if (byItself) result = "";
      sync();
    } finally {
      busy = false;
      redraw();
    }
  };

  const button = (box: HTMLElement, text: string, action: () => void, main = false, twice = false) => {
    const element = box.createEl("button", { text, cls: main ? "mod-cta" : "" });
    element.disabled = busy;
    if (twice) tapTwice(element, action);
    else element.addEventListener("click", action);
  };

  /** Puts the last settings change back, if there is one. With a gap above it, so a thumb can't hit it by mistake. */
  const undoButton = (box: HTMLElement, gap = false) => {
    const undo = readChanges(app.loadLocalStorage(UNDO_KEY));
    const moved = readMoves(app.loadLocalStorage(MOVES_KEY));
    if (!undo.length && !moved.length) return;
    if (gap) box.createDiv({ cls: "gemini-helper-apply-buffer", text: buffer });
    if (moved.length) button(box, `Put the last ${moved.length} moved back`, () => {
      tidy(app, moved.map(({ from, to }) => ({ from: to, to: from })).reverse()).then(() => {
        app.saveLocalStorage(MOVES_KEY, null);
        result = "Put back where they were.";
      }, (error: unknown) => { result = why(error); }).finally(() => { new Notice(result); redraw(); });
    }, false, true);
    if (!undo.length) return;
    button(box, "Undo the last settings change", () => {
      try {
        const stuck = putBack(undo, hostFor(app, claudeFolder(app)));
        app.saveLocalStorage(UNDO_KEY, null);
        result = stuck.length ? `Put back, except these, which changed since: ${stuck.join(", ")}` : "Put back the way it was.";
      } catch (error) {
        result = why(error);
      }
      new Notice(result);
      redraw();
    }, false, true);
  };

  const drawInto = (el: HTMLElement, whenEmpty: string) => {
    el.empty();
    const list = left();
    if (!list.length && !problem && !whenEmpty && !result) return;
    const box = el.createDiv({ cls: "gemini-helper-engine-settings gemini-helper-apply-list" });
    if (result) {
      box.createEl("p", { cls: "gemini-helper-apply-title", text: result });
      button(box, "OK, put this away", () => { result = ""; redraw(); });
    }
    drawJobs(box, list, whenEmpty);
    // Always last, under everything else.
    if (result) undoButton(box, true);
  };

  const drawJobs = (box: HTMLElement, list: Job[], whenEmpty: string) => {
    if (problem || !list.length) {
      if (problem || !result) box.createEl("p", { text: problem || whenEmpty });
      return;
    }
    box.createEl("p", { cls: "gemini-helper-apply-title", text: `CLAUDE HAS ${list.length} ${list.length === 1 ? "THING" : "THINGS"} READY` });
    button(box, busy ? "Working…" : list.length === 1 ? "Apply it" : `Apply all ${list.length}`, () => { void run(list); }, true);
    for (const job of list) {
      const more = box.createEl("details");
      more.createEl("summary", { text: job.title });
      const lines = more.createEl("ul");
      try {
        for (const row of check(job.request, hostFor(app, claudeFolder(app)))) {
          const reason = job.request.reasons[row.key];
          lines.createEl("li", { text: reason ? `${describeRow(row)}. ${reason}` : describeRow(row) });
        }
        const files = job.moves.length ? filesFor(app) : undefined;
        for (const move of job.moves) {
          const problem = files && blocked(move, files);
          lines.createEl("li", { text: problem ? `Can't move ${move.from}: ${problem}` : `Move ${move.from} to ${move.to.split("/")[0]}` });
        }
      } catch (error) {
        lines.createEl("li", { text: why(error) });
      }
      for (const text of job.pros) lines.createEl("li", { text: `Pro: ${text}` });
      for (const text of job.cons) lines.createEl("li", { text: `Con: ${text}` });
      if (job.pick) more.createEl("p", { text: `Claude says: ${job.pick}` });
      if (list.length > 1) button(more, "Apply only this one", () => { void run([job]); });
    }
  };

  const open = () => {
    const modal = new Modal(app);
    const draw = () => {
      drawInto(modal.contentEl, "Nothing is waiting on you.");
      if (!result) undoButton(modal.contentEl.createDiv({ cls: "gemini-helper-engine-settings" }));
    };
    modal.onOpen = () => { cards.add(draw); draw(); };
    modal.onClose = () => { cards.delete(draw); modal.contentEl.empty(); };
    modal.open();
  };

  // The front page itself is never edited. The list is drawn right under its Roadmap link, or on top if it has none.
  plugin.registerMarkdownPostProcessor((el, ctx) => {
    if (ctx.sourcePath !== homePath() || el.querySelector(".gemini-helper-apply-spot") || el.closest(".gemini-helper-apply-spot")) return;
    const section = ctx.getSectionInfo(el);
    if (!section || !belongsHere(section.text, section.lineStart, section.lineEnd)) return;
    const spot = el.createDiv({ cls: "gemini-helper-apply-spot" });
    if (!ROADMAP.test(section.text)) el.prepend(spot);
    // The engine's version goes right under the page's title, and the Roadmap's right above the Roadmap link.
    const head = createDiv({ cls: "gemini-helper-front-version", text: `${plugin.manifest.name} ${plugin.manifest.version} ` });
    const state = head.createSpan();
    const others = createDiv({ cls: "gemini-helper-front-version" });
    const showState = () => {
      const late = behind(app);
      const broken = brokenKeys(app, { "gemini-helper-google-api-key": "Google", ...Object.fromEntries(DOORS.map(({ secretId, name }) => [secretId, name])) });
      const needs = [...red, ...broken.length ? [`KEY NEEDS REPLACING: ${broken.join(", ")}`] : [], ...ending];
      // An outside plugin's update is a heads up. It isn't trouble.
      const notes = [...yellow, ...late?.length ? [`NEEDS UPDATE: ${late.join(", ")}`] : []];
      others.empty();
      for (const text of needs) others.createDiv({ text });
      // A line with a card behind it is a box he can tap anywhere, and its choices open.
      const row = (card: string | undefined, color: string) => {
        const line = card ? others.createEl("button", { cls: "gemini-helper-front-tap", attr: { type: "button" } }) : others.createDiv();
        if (card) line.addEventListener("click", () => { openChoices(app, card); });
        line.style.setProperty("color", color, "important");
        return line;
      };
      // Only the mark has a color of its own. "The coloring shouldn't, the wording shouldn't have changed." Red asks whether he's on the wrong path, two exclamation points push back, and purple waits for his yes (Darren, Dec 30, 2026).
      for (const [lines, mark, cls] of [[pushback, "‼️", "gemini-helper-ask"], [doubt, "?", "gemini-helper-ask is-doubt"], [purple, "?", "gemini-helper-ask"]] as const) {
        for (const { words: text, card } of lines.map(splitLine)) {
          const line = row(card, YELLOW);
          line.createSpan({ cls, text: mark });
          line.createSpan({ text: ` ${text}` });
        }
      }
      // Real colors, because his theme turns every named one green.
      for (const [lines, color] of [[notes, YELLOW], [green, "#2ee66b"]] as const) {
        for (const { words: text, card } of lines.map(splitLine)) row(card, color).setText(lines === notes ? `❗ ${text}` : text);
      }
      others.toggle(needs.length + pushback.length + doubt.length + purple.length + notes.length + green.length > 0);
      paint(others, false);
      const { version } = plugin.manifest;
      // Only counts once he can see it.
      if (app.loadLocalStorage(CHECKED_KEY) !== version && head.isConnected && head.ownerDocument.visibilityState === "visible") {
        app.saveLocalStorage(CHECKED_KEY, version);
        checkUntil = Date.now() + CHECK_MS;
        const over = window.setTimeout(redraw, CHECK_MS + 100);
        plugin.register(() => { window.clearTimeout(over); });
      }
      const { good, words } = versionState(version, wanted, Date.now() < checkUntil);
      state.setText(words);
      paint(state, good);
    };
    el.prepend(head);
    const box = createDiv({ cls: "gemini-helper-meter" });
    head.after(others);
    others.after(box);
    const cheatBox = createDiv({ cls: "gemini-helper-today" });
    others.after(cheatBox);
    const fillCheats = () => {
      cheatBox.empty();
      if (!cheats.length) return;
      cheatBox.createDiv({ cls: "gemini-helper-cheat-name", text: "DARREN'S CHEAT SHEET" });
      cheats.forEach((text, index) => {
        const row = cheatBox.createDiv({ cls: "gemini-helper-today-row" });
        row.createSpan({ text: `${index + 1}.` });
        row.createSpan({ text });
      });
    };
    const fill = drawMeter(box);
    const list = createDiv({ cls: "gemini-helper-today" });
    box.after(list);
    const fillToday = drawToday(list, { title: "WORK PLAN", isFolded: () => app.loadLocalStorage(FOLD_KEY) === true, fold: value => { app.saveLocalStorage(FOLD_KEY, value || null); } });
    const after = createDiv({ cls: "gemini-helper-today" });
    list.after(after);
    const fillTomorrow = drawToday(after, { title: "TOMORROW", isFolded: () => app.loadLocalStorage(TOMORROW_KEY) !== "1", fold: value => { app.saveLocalStorage(TOMORROW_KEY, value ? null : "1"); } });
    const showMeter = () => { fillCheats(); fill(live, lanes(liveText, shortText), saved, count, saveJobs(liveText, shortText)); fillToday(today); fillTomorrow(tomorrow); };
    const line = createDiv({ cls: "gemini-helper-front-version" });
    spot.after(line);
    const showVersion = () => {
      const roadmap = findRoadmap(app, ctx.sourcePath);
      if (!roadmap) return;
      app.vault.cachedRead(roadmap).then(text => {
        const version = roadmapVersion(text);
        const far = projectPercent(text);
        line.setText(version ? `Roadmap ${version}${far && `, ${far} done`}` : "");
      }, (error: unknown) => { console.error("Couldn't read the Roadmap's version", error); });
    };
    showVersion();
    const top = new MarkdownRenderChild(head);
    top.registerEvent(app.vault.on("modify", file => { if (file.path === findRoadmap(app, ctx.sourcePath)?.path) showVersion(); }));
    // Links are only known once Obsidian has read the notes, which can be after the page is drawn.
    top.registerEvent(app.metadataCache.on("resolved", showVersion));
    const tick = () => { fill(live, lanes(liveText, shortText), saved, count, saveJobs(liveText, shortText)); };
    top.onunload = () => { cards.delete(showMeter); cards.delete(showState); ticks.delete(tick); };
    ticks.add(tick);
    cards.add(showMeter);
    showMeter();
    cards.add(showState);
    showState();
    // Once more when the page is really on the screen, so a new version gets its green check.
    const shown = window.setTimeout(showState, 1000);
    top.register(() => { window.clearTimeout(shown); });
    ctx.addChild(top);
    const draw = () => { drawInto(spot, ""); };
    const child = new MarkdownRenderChild(spot);
    child.onunload = () => { cards.delete(draw); };
    ctx.addChild(child);
    cards.add(draw);
    draw();
  });

  // A job can only do this on a version that has the command, so an older one stops instead of skipping it.
  plugin.addCommand({ id: "name-front-page", name: "Name the front page", icon: "pencil", callback: () => {
    if (frontPage) naming = nameFrontPage(app, frontPage);
    else new Notice("Claude hasn't picked a new name for the front page.");
  } });
  // A job with files to move also runs this one. An older version doesn't have it, so it stops there instead of skipping the moves.
  plugin.addCommand({ id: "ready-to-move", name: "Check that files can be moved", icon: "folder-input", callback: () => { filesFor(app); } });
  plugin.addCommand({ id: "open-apply-list", name: "What Claude has ready", icon: "list-checks", callback: open });
  app.workspace.onLayoutReady(() => {
    void read().then(lookOutside);
    plugin.registerInterval(window.setInterval(lookOutside, 30 * 60_000));
    // A job that sits turns red by itself. The rest of the page only draws again when one did.
    plugin.registerInterval(window.setInterval(() => {
      const next = readJobs(liveText);
      if (JSON.stringify(next) === JSON.stringify(live)) { for (const tick of ticks) tick(); return; }
      live = next;
      redraw();
    }, 20_000));
    // After an update the front page still shows what the old version drew, so draw it again.
    for (const { view } of app.workspace.getLeavesOfType("markdown")) {
      if (view instanceof MarkdownView && view.file?.path === homePath()) view.previewMode.rerender(true);
    }
    const look = (file: { path: string }) => { if (file.path.endsWith(`/${NOTE}`) || file.path.endsWith(`/${SHORT_NOTE}`)) void read().then(lookOutside);
      // Only its own line changes, so the rest of the page stays put.
      if (file.path.endsWith(`/${ROLLING_NOTE}`)) void readRolling().then(() => { for (const tick of ticks) tick(); });
    };
    plugin.register(watchCamera(() => { for (const tick of ticks) tick(); }));
    plugin.registerEvent(app.vault.on("modify", look));
    plugin.registerEvent(app.vault.on("create", look));
    plugin.registerEvent(app.vault.on("delete", look));
  });
  const safeJobs = registerSafeJobs(plugin, { waiting: left, atHome: () => app.workspace.getActiveFile()?.path === homePath(), run: picked => run(picked, true) });
  return { vaults: () => vaults, open, count: () => left().length, fresh: () => freshLine(yellow), safeJobs };
}
