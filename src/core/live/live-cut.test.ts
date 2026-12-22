import assert from "node:assert/strict";
import { test } from "vitest";
import { planCut, quietestPoint, type QueuedSound } from "./live-cut";

/** Loud sound from `start`, silent during the given pauses, in pieces the size Gemini sends. */
function speech(start: number, seconds: number, pauses: [number, number][]): QueuedSound[] {
  const rate = 24000, piece = 0.1;
  return Array.from({ length: Math.round(seconds / piece) }, (_, index) => {
    const at = start + index * piece;
    const samples = new Float32Array(rate * piece).map((_value, i) => {
      const time = at + i / rate;
      return pauses.some(([from, to]) => time >= from && time < to) ? 0 : Math.sin(i) * 0.5;
    });
    return { start: at, duration: piece, samples };
  });
}
const inside = (at: number, [from, to]: [number, number]) => assert.ok(at >= from && at <= to, `${at} is not in ${from}-${to}`);

test("finds the pause, even across the edge of two pieces", () => {
  inside(quietestPoint(speech(10, 3, [[11.46, 11.56]]), 10.5, 12.5, 11), [11.46, 11.56]);
});

test("a good sentence is heard to its end and she stops in the pause before the bad one", () => {
  const cut = planCut(speech(10, 5, [[12.2, 12.4]]), { sentenceAt: 12, wordAt: 14, opensReply: false }, 10.5);
  assert.equal(cut.kind, "pause"); inside(cut.at, [12.2, 12.4]);
});

test("never waits for a pause that comes too close to the word", () => {
  const cut = planCut(speech(10, 5, [[12.3, 12.5]]), { sentenceAt: 12, wordAt: 12.4, opensReply: false }, 10.5);
  assert.ok(cut.at <= 12.4 - 0.35);
});

test("a sentence that has begun stops at the next pause before the word", () => {
  const cut = planCut(speech(10, 5, [[11.3, 11.4]]), { sentenceAt: 10, wordAt: 13, opensReply: true }, 11);
  assert.equal(cut.kind, "restart"); inside(cut.at, [11.3, 11.4]);
});

test("with no time left she stops at once", () => {
  assert.deepEqual(planCut(speech(10, 5, []), { sentenceAt: 10, wordAt: 11.2, opensReply: true }, 11), { at: 11, kind: "restart" });
});

test("a reply that has not begun is dropped whole", () => {
  assert.deepEqual(planCut(speech(11.5, 2, []), { sentenceAt: 11.5, wordAt: 12.5, opensReply: true }, 10), { at: 11.5, kind: "unheard" });
});
