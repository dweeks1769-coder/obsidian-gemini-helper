/**
 * Finds the vault's front door: a top-level note called "Home", or one whose
 * name ends in "Dashboard" or "Workshop" (such as "Game Dashboard"). No game names here,
 * so the same button works in any vault.
 */
export function findHomePath(paths: string[]): string | undefined {
  const topLevel = paths.filter(path => !path.includes("/")).sort();
  return topLevel.find(path => /^home\.md$/i.test(path))
    ?? topLevel.find(path => /(^|\s)(dashboard|workshop)\.md$/i.test(path));
}
