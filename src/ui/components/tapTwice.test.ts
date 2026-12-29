import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tapTwice, type Tappable } from "../tapTwice";

function setUp() {
  let tap = () => undefined as void;
  const button: Tappable = { textContent: "Undo", addEventListener: (_type, action) => { tap = action; } };
  const done = vi.fn();
  tapTwice(button, done);
  return { button, done, tap: () => { tap(); } };
}

describe("tapping twice", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("asks on the first tap and acts on the second", () => {
    const { button, done, tap } = setUp();
    tap();
    expect(done).not.toHaveBeenCalled();
    expect(button.textContent).toBe("Tap again to undo");
    tap();
    expect(done).toHaveBeenCalledTimes(1);
    expect(button.textContent).toBe("Undo");
  });

  it("forgets a lone tap after a few seconds", () => {
    const { button, done, tap } = setUp();
    tap();
    vi.advanceTimersByTime(5000);
    expect(button.textContent).toBe("Undo");
    tap();
    expect(done).not.toHaveBeenCalled();
  });
});
