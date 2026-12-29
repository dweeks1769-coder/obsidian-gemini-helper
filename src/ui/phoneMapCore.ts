/**
 * Turns what's on the phone's screen into plain lines Claude can read.
 * It reads names and switches only. What's typed in a box is never read, because that's where keys live.
 */
const HIDDEN = "[hidden]";

/** Letters and digits jumbled together, the way a key is. A date or a file name keeps them apart. */
const looksLikeKey = (part: string) => part.length >= 6 && /\d/.test(part) && /[A-Za-z]/.test(part);

/** Emails, keys and long codes never leave the phone, even if one shows up inside a name. */
export function scrub(text: string, most = 160): string {
  const clean = text.replace(/\s+/g, " ").trim()
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, HIDDEN)
    .replace(/[A-Za-z0-9_\-+/=.]{20,}/g, word => word.split(/[-_/.+=]/).some(looksLikeKey) ? HIDDEN : word);
  return clean.length > most ? `${clean.slice(0, most)}…` : clean;
}

export interface Control { kind: "switch" | "list" | "box" | "slider" | "button"; label?: string; on?: boolean; choices?: string[] }

export function controlText({ kind, label = "", on, choices = [] }: Control): string {
  if (kind === "switch") return on ? "ON" : "OFF";
  if (kind === "list") return `list: ${scrub(label) || "nothing picked"}${choices.length ? ` (choices: ${choices.slice(0, 15).map(choice => scrub(choice, 40)).join(", ")}${choices.length > 15 ? ", and more" : ""})` : ""}`;
  if (kind === "box") return "typing box";
  if (kind === "slider") return "slider";
  return `button: ${scrub(label, 60) || "no name"}`;
}

export function settingLine(name: string, controls: Control[]): string {
  const title = scrub(name) || "(no name)";
  return `- ${title}${controls.length ? `: ${controls.map(controlText).join("; ")}` : ""}`;
}

/** Pages that hold keys or accounts are left alone. */
export function skipPage(id: string, name: string): boolean {
  return /keychain|secret|^sync$|^publish$|^account$/i.test(id) || /keychain|secret/i.test(name);
}

/** The same line twice in a row says nothing new. */
export function tidy(lines: string[]): string[] {
  return lines.filter((line, index) => line && line !== lines[index - 1]);
}
