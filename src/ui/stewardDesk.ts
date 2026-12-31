import { normalizePath, TFile, type Plugin } from "obsidian";
import { DOORS } from "src/core/companions";
import { answeredIds, askFor, dueForSteward, gapAfter, linesFor, linesForTalk, looksUp, MOST_TRIES, onGroq, pageFor, readPage, readSlips, talks, WHO, writeAnswer, type Who } from "src/core/steward";
import { claudeFolder } from "./phoneMap";
import { post } from "./settings/companionSettings";
import { isTweaker } from "./vaultBoxes";

const SLIPS = "Workspace/Steward Slips.md";
const ANSWERS = "Workspace/Steward Answers.md";
const COUNT_KEY = "rpg-engine-steward-count";

/** Hands out the job slips, one at a time for each AI and all of the AIs side by side ("do all of them side by side", Darren, Dec 30, 2026), while Obsidian is on his screen, and writes down what she says. Nothing shows on the screen. */
export function registerSteward(plugin: Plugin, sync: () => boolean): void {
  const { app } = plugin;
  // "Claude works in the Tweaker Vault, and the Steward stays out of it." (yes from Darren, Dec 30, 2026, 4:11 PM)
  if (isTweaker(app.vault.getName())) return;
  const doc = app.workspace.containerEl.ownerDocument;
  const groq = DOORS.find(door => door.id === "groq");
  const openRouter = DOORS.find(door => door.id === "openrouter");
  const tries = new Map<string, number>();
  const lanes = WHO.map(who => ({ who, busy: false, lastAsk: 0 }));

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
  const work = async (lane: { who: Who; lastAsk: number }) => {
    const slips = await note(SLIPS);
    if (!groq || !openRouter || !slips) return;
    const done = answeredIds(await note(ANSWERS) ?? "");
    const slip = readSlips(slips).find(({ id, who }) => who === lane.who && !done.includes(id));
    const talking = talks(lane.who) || looksUp(lane.who);
    const rules = readPage(slips, pageFor(lane.who));
    if (!slip || !rules) return;
    const notes = await Promise.all(slip.reads.map(async path => ({ path, text: await note(path) ?? "This note isn't on the phone." })));
    lane.lastAsk = Date.now();
    if (onGroq(lane.who)) app.saveLocalStorage(COUNT_KEY, { day: day(), count: today() + 1 });
    const { answer, misses } = await askFor(slip.who, groq, openRouter, id => app.secretStorage.getSecret(id) ?? "", talking ? linesForTalk(rules, slip) : linesFor(rules, slip, `${plugin.manifest.name} ${plugin.manifest.version}`, notes), post, ms => new Promise(done => { window.setTimeout(done, ms); }));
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
    for (const lane of lanes) {
      if (!dueForSteward({ now: Date.now(), lastAsk: lane.lastAsk, gap: gapAfter(lane.who), today: onGroq(lane.who) ? today() : 0, visible: doc.visibilityState === "visible", busy: lane.busy })) continue;
      lane.busy = true;
      work(lane).catch((error: unknown) => { console.error("The Steward couldn't work", error); }).finally(() => { lane.busy = false; });
    }
  }, 5000));
}
