import { describe, expect, it } from "vitest";
import { addTo, archiveTo, cardBlock, takeOut, titleFor } from "../myCards";
import { parseCards } from "../tableCore";

const now = new Date(2026, 11, 29, 18, 0);

describe("his own cards", () => {
  it("makes a card the Workbench can read, whatever he types", () => {
    const note = addTo("", cardBlock({ text: "Groceries\n\n- milk\n````\nodd marks", pictures: ["CLAUDE/Workspace/My Pictures/a.jpg"] }, now));
    const [card] = parseCards(note);
    expect(card.title).toBe("Groceries");
    expect(card.body).toContain("- milk");
    expect(card.body).toContain("![[CLAUDE/Workspace/My Pictures/a.jpg]]");
  });

  it("names a card from its first line, or says it's a photo", () => {
    expect(titleFor("# Best Buy", "x")).toBe("Best Buy");
    expect(titleFor("Get the adapter and then find the long cable", "x")).toBe("Get the adapter and then find…");
    expect(parseCards(addTo("", cardBlock({ text: "", pictures: ["a.jpg"] }, now)))[0].title).toBe("My photo");
  });

  it("moves a card to the archive without losing a word, and leaves the others alone", () => {
    const one = cardBlock({ text: "First", pictures: [] }, now), two = cardBlock({ text: "Second\n\nmore", pictures: [] }, new Date(now.getTime() + 1));
    const note = addTo(addTo("", one), two), [first, second] = parseCards(note);
    const out = takeOut(note, first.source);
    expect(out && parseCards(out.note).map(({ title }) => title)).toEqual(["Second"]);
    expect(out && archiveTo("", out.block, now)).toContain("First");
    expect(takeOut(out?.note ?? "", second.source)?.note).toContain("# MY CARDS");
    expect(takeOut(note, "not there")).toBeUndefined();
  });
});
