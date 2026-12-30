/** Tries each way of reading what was copied until one has words in it. Says how each went, but never what was copied. */
export async function readCopied(ways: [string, () => Promise<string | undefined> | undefined][]): Promise<{ text: string; tried: string[] }> {
  const tried: string[] = [];
  for (const [name, read] of ways) {
    try {
      const text = (await read())?.trim();
      if (text) return { text, tried };
      tried.push(`${name}: ${text === undefined ? "not there" : "empty"}`);
    } catch (error) {
      tried.push(`${name}: ${error instanceof Error ? error.name : "failed"}`);
    }
  }
  return { text: "", tried };
}

/** Stops waiting when the phone never answers, so a button can't sit there saying nothing. */
export function withLimit<T>(work: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => { resolve(undefined); }, ms);
    const stop = () => { window.clearTimeout(timer); };
    work.then(value => { stop(); resolve(value); }, (error: unknown) => { stop(); reject(error instanceof Error ? error : new Error(String(error))); });
  });
}

/** Obsidian's phone app is built on Capacitor, whose own clipboard works where the web page's is refused. */
async function phoneClipboard(): Promise<string | undefined> {
  const { Capacitor } = window as unknown as { Capacitor?: { Plugins?: { Clipboard?: { read?: () => Promise<{ value?: string }> } } } };
  return (await Capacitor?.Plugins?.Clipboard?.read?.())?.value;
}

/** Long enough to answer when the phone asks whether pasting is all right. */
const PASTE_WAIT_MS = 30_000;

/** What he copied, straight from the phone. Pasting into a hidden box can do nothing at all on an iPhone. */
export function readPhone(doc: Document): Promise<{ text: string; tried: string[] } | undefined> {
  return withLimit(readCopied([
    ["phone", () => phoneClipboard()],
    ["page", () => doc.defaultView?.navigator.clipboard?.readText()],
    ["app", () => window.navigator.clipboard?.readText()],
  ]), PASTE_WAIT_MS);
}
