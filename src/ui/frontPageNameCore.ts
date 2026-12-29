import { findHomePath } from "./homePath";

/** No Obsidian imports here, so the whole move can be tested against a pretend vault. */
export interface Pages {
  list: () => string[];
  move: (from: string, to: string) => Promise<void>;
  /** The homepage plugin's saved settings, or undefined when it has none. */
  readSetting: () => Promise<string | undefined>;
  writeSetting: (text: string) => Promise<void>;
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9 ]{0,60}$/;

/** Renames the front page and its homepage setting together. If either one fails, both go back. */
export async function rename(name: string, pages: Pages): Promise<void> {
  const to = `${name}.md`;
  if (!NAME.test(name)) throw new Error("That name won't work for the front page.");
  const paths = pages.list();
  const from = findHomePath(paths);
  if (!from) throw new Error("Couldn't find the front page.");
  if (from !== to && paths.some(path => path.toLowerCase() === to.toLowerCase())) throw new Error(`There's already a note called ${name}.`);
  // The house finds the front page by its name, so it has to find this one too.
  if (findHomePath([...paths.filter(path => path !== from), to]) !== to) throw new Error("The house button wouldn't find the front page under that name.");

  const before = await pages.readSetting();
  let after: string | undefined;
  if (before !== undefined) {
    const setting = JSON.parse(before) as Record<string, unknown>;
    if (typeof setting.homepagePath === "string" && setting.homepagePath !== to) after = JSON.stringify({ ...setting, homepagePath: to }, null, 2);
  }
  if (from !== to) await pages.move(from, to);
  try {
    if (!pages.list().includes(to)) throw new Error("The new name didn't take.");
    if (after === undefined) return;
    await pages.writeSetting(after);
    if (await pages.readSetting() !== after) throw new Error("The homepage setting didn't take.");
  } catch (error) {
    if (after !== undefined && before !== undefined) await pages.writeSetting(before).catch(() => undefined);
    if (from !== to && pages.list().includes(to)) await pages.move(to, from);
    throw new Error(`${error instanceof Error ? error.message : String(error)} The front page was put back.`);
  }
}
