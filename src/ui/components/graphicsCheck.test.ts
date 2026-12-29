import { describe, expect, it, vi } from "vitest";
import { checkWebGL2, checkWebGPU, sentence } from "../graphicsCheckCore";

describe("graphics check", () => {
  it("says yes only after a real device starts, and lets it go", async () => {
    const destroy = vi.fn();
    const answer = await checkWebGPU({ requestAdapter: () => Promise.resolve({ requestDevice: () => Promise.resolve({ destroy }) }) });
    expect(answer.yes).toBe(true);
    expect(destroy).toHaveBeenCalledOnce();
    expect(sentence(answer)).toContain("WebGPU: YES");
  });

  it("says no when it's missing, has no chip, fails or never answers", async () => {
    expect((await checkWebGPU(undefined)).yes).toBe(false);
    expect((await checkWebGPU({ requestAdapter: () => Promise.resolve(null) })).yes).toBe(false);
    const broken = await checkWebGPU({ requestAdapter: () => Promise.resolve({ requestDevice: () => Promise.reject(new Error("blocked")) }) });
    expect(sentence(broken)).toBe("WebGPU: NO (blocked)");
    const stuck = await checkWebGPU({ requestAdapter: () => new Promise(() => undefined) }, 10);
    expect(stuck).toMatchObject({ yes: false, detail: "it took too long to answer" });
  });

  it("checks WebGL 2 and frees it again", () => {
    const loseContext = vi.fn();
    expect(checkWebGL2(() => ({ getExtension: () => ({ loseContext }) })).yes).toBe(true);
    expect(loseContext).toHaveBeenCalledOnce();
    expect(checkWebGL2(() => null).yes).toBe(false);
  });
});
