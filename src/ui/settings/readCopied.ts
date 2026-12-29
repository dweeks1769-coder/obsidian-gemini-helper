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
