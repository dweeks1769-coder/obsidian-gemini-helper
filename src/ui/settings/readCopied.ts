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
