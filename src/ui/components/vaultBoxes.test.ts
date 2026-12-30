import { describe, expect, it, vi } from "vitest";
import { nextVault, parseVaults, vaultLink } from "../vaultBoxes";

vi.mock("obsidian", () => ({ addIcon: vi.fn(), Menu: class { /* nothing to show in a test */ }, Modal: class { /* nothing to show in a test */ }, Notice: class { /* nothing to show in a test */ } }));

describe("vault boxes", () => {
  it("reads the vaults and which ones aren't made yet", () => {
    expect(parseVaults("# LIST\n\nEngine: 0.1.58\nVaults: Tweaker (not yet), Fallout, Master (not yet)\n")).toEqual([
      { name: "Tweaker", folder: "Tweaker", made: false }, { name: "Fallout", folder: "Fallout", made: true }, { name: "Master", folder: "Master", made: false },
    ]);
    expect(parseVaults("Engine: 0.1.58")).toEqual([]);
    expect(parseVaults("Vaults: , ")).toEqual([]);
  });

  it("shows his name for a vault and opens it by its folder", () => {
    expect(parseVaults("Vaults: Workshop = Fallout, Tweaker (not yet)")).toEqual([
      { name: "Workshop", folder: "Fallout", made: true }, { name: "Tweaker", folder: "Tweaker", made: false },
    ]);
  });

  it("switches back and forth, and stays away with nowhere to go", () => {
    const vaults = parseVaults("Vaults: Workshop = Fallout, Tweaker, Game Engine (not yet)");
    expect(nextVault(vaults, "Fallout")?.folder).toBe("Tweaker");
    expect(nextVault(vaults, "tweaker")?.folder).toBe("Fallout");
    expect(nextVault(parseVaults("Vaults: Workshop = Fallout, Tweaker (not yet)"), "Fallout")).toBeUndefined();
    // The copy's own list still says Tweaker isn't made, and it has to find its way home.
    expect(nextVault(parseVaults("Vaults: Workshop = Fallout, Tweaker (not yet)"), "Tweaker")?.folder).toBe("Fallout");
  });

  it("makes a safe link", () => {
    expect(vaultLink("My Game & More")).toBe("obsidian://open?vault=My%20Game%20%26%20More");
  });
});
