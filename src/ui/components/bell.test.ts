import { describe, expect, it } from "vitest";
import { LISTEN_MS, LONGEST_WAIT_MS, makeListener, parseBell, QUESTION, waitAfter } from "../bell";

const A = "a".repeat(40), B = "b".repeat(40);

describe("the bell", () => {
  it("asks the way Git does", () => {
    expect(QUESTION).toBe("0014command=ls-refs\n0001001fref-prefix refs/heads/bell\n0000");
    expect(parseBell(`003d${A} refs/heads/bell\n0000`)).toBe(A);
    expect(parseBell("0000")).toBe("");
  });

  it("rings once for each new mark, and never for the first", async () => {
    let mark = A;
    const listen = makeListener(() => Promise.resolve(mark));
    expect(await listen(0)).toBe(false);
    mark = B;
    expect(await listen(LISTEN_MS - 1)).toBe(false);
    expect(await listen(LISTEN_MS)).toBe(true);
    expect(await listen(LISTEN_MS * 2)).toBe(false);
  });

  it("slows down when it can't get through, and still hears the ring after", async () => {
    let hear = () => Promise.resolve(A);
    const listen = makeListener(() => hear());
    await listen(0);
    hear = () => Promise.reject(new Error("no signal"));
    expect(await listen(LISTEN_MS)).toBe(false);
    hear = () => Promise.resolve(B);
    expect(await listen(LISTEN_MS * 2)).toBe(false);
    expect(await listen(LISTEN_MS * 3)).toBe(true);
    expect(waitAfter(20)).toBe(LONGEST_WAIT_MS);
  });
});
