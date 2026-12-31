import { requestUrl } from "obsidian";

/** The engine's own page on GitHub. It's public, so this needs no key and never sends one. */
const PAGE = "https://github.com/dweeks1769-coder/obsidian-gemini-helper.git/git-upload-pack";
/** How often to listen, while Obsidian is on his screen. Each time is about 65 bytes. */
export const LISTEN_MS = 5000;
/** After a miss, the wait doubles, up to this. The regular sync still runs in the meantime. */
export const LONGEST_WAIT_MS = 2 * 60_000;

/** Git's way of writing a line: how long it is, then the line. */
const line = (text: string) => (text.length + 4).toString(16).padStart(4, "0") + text;
/** Git's own question for "where is this branch now", for one branch. */
export const questionFor = (branches: string) => `${line("command=ls-refs\n")}0001${line(`ref-prefix refs/heads/${branches}\n`)}0000`;
export const QUESTION = `${line("command=ls-refs\n")}0001${line("ref-prefix refs/heads/bell\n")}0000`;

/** The bell's mark. Claude puts a new one there after each save, so a different mark means something is ready. */
export function parseBell(answer: string): string {
  return /([0-9a-f]{40}) refs\/heads\/bell\b/.exec(answer)?.[1] ?? "";
}

export const waitAfter = (misses: number, every = LISTEN_MS): number => Math.min(every * 2 ** misses, LONGEST_WAIT_MS);

/** What GitHub says back, or nothing when it won't answer. */
export async function askPage(question: string): Promise<string> {
  const { status, text } = await requestUrl({ url: PAGE, method: "POST", contentType: "application/x-git-upload-pack-request", headers: { "Git-Protocol": "version=2" }, body: question, throw: false });
  return status === 200 ? text : "";
}
const ask = async () => parseBell(await askPage(QUESTION));

/** Listens for the bell. Call it often: it only asks when it's time, and says true once for each new ring. */
export function makeListener(hear: () => Promise<string> = ask, every = LISTEN_MS): (now: number) => Promise<boolean> {
  let last = "", misses = 0, next = 0, asking = false;
  return async now => {
    if (asking || now < next) return false;
    asking = true;
    let mark = "";
    try { mark = await hear(); } catch { /* no signal, or GitHub said not now */ } finally { asking = false; }
    misses = mark ? 0 : misses + 1;
    next = now + waitAfter(misses, every);
    // The first one only says where the bell is now. Easy Git syncs by itself as Obsidian opens.
    const rang = !!mark && !!last && mark !== last;
    if (mark) last = mark;
    return rang;
  };
}
