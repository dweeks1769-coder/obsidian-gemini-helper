import { describe, expect, it } from "vitest";
import { findHomePath } from "./homeButton";

describe("findHomePath", () => {
  it("finds the vault's dashboard outside any folder", () => {
    expect(findHomePath(["Claude/For Darren/The Roadmap.md", "Notes.md", "Fallout Dashboard.md"])).toBe("Fallout Dashboard.md");
  });
  it("prefers a note called Home", () => {
    expect(findHomePath(["Fallout Dashboard.md", "Home.md"])).toBe("Home.md");
  });
  it("ignores dashboards inside folders and names that only contain the word", () => {
    expect(findHomePath(["Old/Fallout Dashboard.md", "Dashboard ideas.md", "Homework.md"])).toBeUndefined();
  });
});
