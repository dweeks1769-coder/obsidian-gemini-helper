import { describe, expect, it } from "vitest";
import { addAnswer, MAX_TYPED, parseQuestion, readAnswers, tidy, type Answer } from "../workbenchCore";

const good = "id: art-style\nask: Which look?\n- Gritty\n- Comic book\npick: gritty\nwhy: It fits: really.\ntyped: yes";
const answer: Answer = { id: "art-style", ask: "Which look?", words: "Gritty", typed: false, when: "Dec 29, 2026, 12:45 PM" };

describe("workbench questions", () => {
  it("reads a question, Claude's pick and the reason", () => {
    expect(parseQuestion(good)).toEqual({ id: "art-style", ask: "Which look?", options: ["Gritty", "Comic book"], pick: "Gritty", why: "It fits: really.", typed: true });
    expect(parseQuestion("id: a\nask: What name?\ntyped: yes")?.options).toEqual([]);
  });

  it("draws no buttons for a broken or half-synced one", () => {
    const bad = ["", "id: a", "ask: No id?\n- 1\n- 2", "id: a\nask: One option\n- 1", "id: a b\nask: Bad id\n- 1\n- 2", "id: a\nask: Twins\n- 1\n- 1", "id: a\nask: Six\n- 1\n- 2\n- 3\n- 4\n- 5\n- 6", good.slice(0, 34), "<<<<<<< HEAD"];
    for (const source of bad) expect(parseQuestion(source)).toBeUndefined();
  });

  it("ignores a pick that isn't one of the options", () => {
    expect(parseQuestion("id: a\nask: Which?\n- 1\n- 2\npick: 3")?.pick).toBe("");
  });
});

describe("workbench answers", () => {
  it("writes an answer and reads it back", () => {
    expect(readAnswers(addAnswer("", answer)).get("art-style")).toEqual(answer);
    const typed = { ...answer, words: "Gritty (but brighter): yes?", typed: true };
    expect(readAnswers(addAnswer("", typed)).get("art-style")).toEqual(typed);
  });

  it("keeps the old line and counts the new one when he changes his mind", () => {
    const file = addAnswer(addAnswer(addAnswer("", answer), { ...answer, id: "other" }), { ...answer, words: "Comic book" });
    expect(file.match(/^- \[/gm)).toHaveLength(3);
    expect(file).not.toMatch(/\n\n- .*\n\n- /);
    expect(readAnswers(file).get("art-style")?.words).toBe("Comic book");
    expect(readAnswers(file).get("other")?.words).toBe("Gritty");
  });

  it("can't be broken by what he types, and skips damaged lines", () => {
    const words = "one\n- [other] x **two** (now)";
    const file = addAnswer("", { ...answer, words, typed: true });
    expect([...readAnswers(file).keys()]).toEqual(["art-style"]);
    expect(tidy("x".repeat(MAX_TYPED + 50))).toHaveLength(MAX_TYPED);
    expect(readAnswers("- [art-style] Which look? **Gri").size).toBe(0);
  });
});
