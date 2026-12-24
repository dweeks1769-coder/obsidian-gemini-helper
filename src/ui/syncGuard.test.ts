import { describe, expect, it } from "vitest";
import { withRule } from "./syncGuard";

describe("withRule", () => {
  it("starts a new file", () => { expect(withRule("")).toBe(".github/**\n"); });
  it("keeps what is already there", () => { expect(withRule("private/**")).toBe("private/**\n.github/**\n"); });
  it("does nothing the second time", () => { expect(withRule("a\r\n.github/**\r\n")).toBeUndefined(); });
});
