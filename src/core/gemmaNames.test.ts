import { describe, expect, it } from "vitest";
import { gemmaName, whoSheIs, withName } from "./gemmaNames";

describe("the two Gemmas", () => {
  it("each knows her own name, and nobody else gets one", () => {
    expect(["gemma-4-31b-it", "gemma-4-26b-a4b-it", "qwen/qwen3.8-27b", "gemini-helium"].map(gemmaName)).toEqual(["B-Gemma", "L-Gemma", undefined, undefined]);
    expect(whoSheIs("gemma-4-26b-a4b-it")).toContain("Your name is L-Gemma.");
    expect(whoSheIs("gemma-4-26b-a4b-it")).toContain("L Gemma, Little Gemma or LG, he's talking to you. When he says B-Gemma, Big Gemma or BG, he means the other one");
    expect(whoSheIs("qwen/qwen3.8-27b")).toBe("");
  });
  it("only adds to her instructions, never to what he said", () => {
    const lines = [{ role: "system" as const, content: "Rules." }, { role: "user" as const, content: "Hi." }];
    expect(withName(lines, "qwen/qwen3.8-27b")).toEqual(lines);
    const [rules, said] = withName(lines, "gemma-4-31b-it");
    expect(rules.content).toMatch(/^Rules\.\n\nYour name is B-Gemma\./);
    expect(said).toEqual(lines[1]);
  });
});
