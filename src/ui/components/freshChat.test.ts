import { expect, it } from "vitest";
import { freshLine } from "../freshChat";

it("finds the fresh chat line and nothing else", () => {
  expect(freshLine(["PICK: the symbols", "FRESH CHAT: this chat is getting long"])).toBe("FRESH CHAT: this chat is getting long");
  expect(freshLine(["PICK: the symbols"])).toBe("");
});
