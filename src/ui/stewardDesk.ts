import { normalizePath, TFile, type Plugin } from "obsidian";
import { DOORS, askInOrder } from "src/core/companions";
import { answeredIds, dueForSteward, linesFor, MOST_TRIES, readRules, readSlips, stewardDoors, writeAnswer } from "src/core/steward";
import { claudeFolder } from "./phoneMap";
import { post } from "./settings/companionSettings";

const SLIPS = "Workspace/Steward Slips.md";
const ANSWERS = "Workspace/Steward Answers.md";
const COUNT_KEY = "rpg-engine-steward-count";

/** Hands the Steward one job slip at a time, while Obsidian is on his screen, and writes down what she says. Nothing shows on the screen. */
export function registerSteward(plugin: Plugin, sync: () => boolean): void {
  const { app } = plugin;
  const doc = app.workspace.containerEl.ownerDocument;
  const groq = DOORS.find(door => door.id === "groq");
  const openRouter = DOORS.find(door => door.id === "openrouter");
  const tries = new Map<string, number>();
  let busy = false, lastAsk = 0;

  const note = async (path: string): Promise<string | undefined> => {
    const file = app.vault.getAbstractFileByPath(normalizePath(`${claudeFolder(app)}/${path}`));
    return file instanceof TFile ? await app.vault.read(file) : undefined;
  };
  const day = () => new Date().toDateString();
  const today = (): number => {
    const saved = app.loadLocalStorage(COUNT_KEY) as { day?: unknown; count?: unknown } | null;
    return saved?.day === day() && typeof saved.count === "number" ? saved.count : 0;
  };
  const write = async (id: string, who: string, words: string) => {
    const path = normalizePath(`${claudeFolder(app)}/${ANSWERS}`), when = new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
    const file = app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) await app.vault.process(file, text => writeAnswer(text, id, who, when, words));
    else await app.vault.create(path, writeAnswer("", id, who, when, words));
    sync();
  };
  const work = async () => {
    const slips = await note(SLIPS);
    if (!groq || !openRouter || !slips) return;
    const done = answeredIds(await note(ANSWERS) ?? "");
    const slip = readSlips(slips).find(({ id }) => !done.includes(id));
    const rules = readRules(slips);
    if (!slip || !rules) return;
    const notes = await Promise.all(slip.reads.map(async path => ({ path, text: await note(path) ?? "This note isn't on the phone." })));
    lastAsk = Date.now();
    app.saveLocalStorage(COUNT_KEY, { day: day(), count: today() + 1 });
    const { answer, misses } = await askInOrder(stewardDoors(groq, openRouter, slip.who), id => app.secretStorage.getSecret(id) ?? "", linesFor(rules, slip, `${plugin.manifest.name} ${plugin.manifest.version}`, notes), post);
    const missed = misses.map(({ door, why }) => `${door}: ${why}`).join("; ");
    if (answer) {
      await write(slip.id, missed ? `${answer.door} (${missed})` : answer.door, answer.text);
      return;
    }
    const count = (tries.get(slip.id) ?? 0) + 1;
    tries.set(slip.id, count);
    if (count >= MOST_TRIES) await write(slip.id, "Nobody answered", missed);
  };
  plugin.registerInterval(window.setInterval(() => {
    if (!dueForSteward({ now: Date.now(), lastAsk, today: today(), visible: doc.visibilityState === "visible", busy })) return;
    busy = true;
    work().catch((error: unknown) => { console.error("The Steward couldn't work", error); }).finally(() => { busy = false; });
  }, 5000));
}
