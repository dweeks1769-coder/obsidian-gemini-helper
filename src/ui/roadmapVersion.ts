/** The version from a note's title, such as "# THE ROADMAP - VERSION 11.1 - DECEMBER 29, 2026". */
export function roadmapVersion(note: string): string {
  return /^#[^\n]*\bVERSION[ \t]+(\d+(?:\.\d+)*)/i.exec(note.trimStart())?.[1] ?? "";
}

/** Where a link in the page points, without the words it's shown as. */
export function linkTarget(link: string): string {
  return /\[\[([^\]|#]+)/.exec(link)?.[1].trim() ?? "";
}
