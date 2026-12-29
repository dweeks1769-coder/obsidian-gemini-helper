import { describe, expect, it } from "vitest";
import { controlText, scrub, settingLine, skipPage, tidy } from "../phoneMapCore";

describe("phone map", () => {
  it("never lets an email or a key through", () => {
    expect(scrub("Signed in as someone@example.com")).toBe("Signed in as [hidden]");
    expect(scrub("Key AIzaSyA1234567890abcdefghij ok")).toBe("Key [hidden] ok");
    expect(scrub("token ghp_16C7e42F292c6912E7710c838347Ae178B4a")).not.toContain("ghp_");
    expect(scrub("sk-or-v1-0a1b2c3d4e5f60718293a4b5c6d7e8f9")).toBe("[hidden]");
    expect(scrub("ConfigDeck-Snapshot-2026-12-25_0740.json")).toBe("ConfigDeck-Snapshot-2026-12-25_0740.json");
    expect(scrub("Automatically update internal links")).toBe("Automatically update internal links");
  });

  it("says what each setting is, and never what's typed in a box", () => {
    expect(settingLine("Lint on save", [{ kind: "switch", on: false }])).toBe("- Lint on save: OFF");
    expect(settingLine("API key", [{ kind: "box" }, { kind: "button", label: "Save" }])).toBe("- API key: typing box; button: Save");
    expect(controlText({ kind: "list", label: "All", choices: ["All", "Errors only", "Off"] })).toBe("list: All (choices: All, Errors only, Off)");
  });

  it("skips the pages that hold keys or accounts", () => {
    expect(skipPage("keychain", "Keychain")).toBe(true);
    expect(skipPage("sync", "Sync")).toBe(true);
    expect(skipPage("air-sync", "Air Sync")).toBe(false);
    expect(skipPage("editor", "Editor")).toBe(false);
  });

  it("drops a line that repeats", () => {
    expect(tidy(["- a", "- a", "", "- b"])).toEqual(["- a", "- b"]);
  });
});
