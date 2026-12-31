import type { Line } from "./companions";

/** "I want them to know that when I talk to them, I'm talking to either B Gemma or L Gemma." (Darren, Dec 31, 2026). B is the big one, 31B, and L is the little one, 26B. No other AI gets a name. */
export const gemmaName = (model: string): "B-Gemma" | "L-Gemma" | undefined => /gemma-4-31b/i.test(model) ? "B-Gemma" : /gemma-4-26b/i.test(model) ? "L-Gemma" : undefined;

/** What each Gemma is told about who she is. "Big Gemma is also BG, and Little Gemma is also LG. Either name works." (yes from Darren, Dec 31, 2026). Empty for every other AI. */
export function whoSheIs(model: string): string {
  const name = gemmaName(model);
  if (!name) return "";
  const [letter, size, other] = name === "B-Gemma" ? ["B", "Big", "L-Gemma, Little Gemma or LG"] : ["L", "Little", "B-Gemma, Big Gemma or BG"];
  return `\n\nYour name is ${name}. There are two Gemmas, B-Gemma and L-Gemma. When Darren says ${name}, ${letter} Gemma, ${size} Gemma or ${letter}G, he's talking to you. When he says ${other}, he means the other one, so never answer as her. A machine may write Gemma down as Gamma.`;
}

/** The same talk, with her name added to her instructions. */
export const withName = (lines: Line[], model: string): Line[] => lines.map(line => line.role === "system" ? { ...line, content: line.content + whoSheIs(model) } : line);
