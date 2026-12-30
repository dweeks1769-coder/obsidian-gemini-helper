/** His own cards, kept in a note of their own so they never clash with what Claude writes. The note looks just like Claude's. */
const HEAD = "# MY CARDS\n\nDarren's own cards on the Workbench. The plus puts them here. Claude reads this and never takes one out.\n";
const OLD_HEAD = "# MY CARDS ARCHIVE\n\nCards Darren took down. Nothing in here is on the Workbench, and nothing is deleted.\n";

/** Four marks would end the card early. */
const safe = (text: string) => text.replace(/\r\n?/g, "\n").replace(/`{4,}/g, "```");

/** The first line names the card, cut at a word so it fits on the strip. */
export function titleFor(text: string, fallback: string): string {
  const line = safe(text).split("\n").map(one => one.replace(/^[#>*\-\s]+/, "").trim()).find(Boolean) ?? "";
  if (!line) return fallback;
  if (line.length <= 32) return line;
  const cut = line.slice(0, 32), at = cut.lastIndexOf(" ");
  return `${(at > 12 ? cut.slice(0, at) : cut).trim()}…`;
}

export interface NewCard { text: string; pictures: string[] }

/** One card, ready to go in the note. */
export function cardBlock({ text, pictures }: NewCard, now: Date): string {
  const body = [safe(text).trim(), ...pictures.map(path => `![[${path}]]`)].filter(Boolean).join("\n\n");
  const title = titleFor(text, pictures.length > 1 ? "My photos" : "My photo");
  return `\`\`\`\`card\nid: mine-${now.getTime()}\ntitle: ${title}\nat: 6, 8\nwidth: 88\n\n${body}\n\`\`\`\``;
}

export const addTo = (note: string, block: string): string => `${(note.trim() ? note : HEAD).trimEnd()}\n\n${block}\n`;

/** Takes one card out of the note. The words come back too, so they can go in the archive first. */
export function takeOut(note: string, source: string): { note: string; block: string } | undefined {
  const block = `\`\`\`\`card\n${source}\n\`\`\`\``, clean = note.replace(/\r/g, ""), at = clean.indexOf(block);
  if (at < 0) return undefined;
  return { block, note: `${clean.slice(0, at).trimEnd()}\n${clean.slice(at + block.length).replace(/^\n+/, "\n")}`.trimEnd() + "\n" };
}

export const archiveTo = (note: string, block: string, now: Date): string =>
  `${(note.trim() ? note : OLD_HEAD).trimEnd()}\n\n**Taken down ${now.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}**\n\n${block}\n`;
