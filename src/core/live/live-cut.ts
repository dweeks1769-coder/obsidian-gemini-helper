// RPG Engine: decides where to stop her voice after a slip, so sentences that were fine are still heard
// and she stops at a pause instead of in the middle of a word. Times are seconds on the AudioContext clock.

export interface QueuedSound { start: number; duration: number; samples: Float32Array }

/**
 * "unheard": she had not started, so nothing sounds different. "pause": everything before the bad sentence
 * is heard. "restart": the bad sentence had already begun, so its start is heard twice.
 */
export type LiveCutKind = "unheard" | "pause" | "restart";
export interface LiveCut { at: number; kind: LiveCutKind }

/** The bad word must stay unheard, and her words are only matched to her sound by estimate. */
const SAFETY = 0.35;
const LOOK_BACK = 0.8, LOOK_AHEAD = 0.5;
const STEP = 0.01, WINDOW = 5;

/** Middle of the quietest 50 ms between two times; the one nearest `target` when several are as quiet. */
export function quietestPoint(sounds: Iterable<QueuedSound>, from: number, to: number, target: number): number {
  const bins = Math.floor((to - from) / STEP);
  if (bins < WINDOW) return Math.min(Math.max(target, from), to);
  const energy = new Float64Array(bins);
  for (const { start, duration, samples } of sounds) {
    if (start + duration <= from || start >= to || !samples.length) continue;
    const rate = samples.length / duration;
    const last = Math.min(samples.length, Math.ceil((to - start) * rate));
    for (let i = Math.max(0, Math.floor((from - start) * rate)); i < last; i++) {
      const bin = Math.floor((start + i / rate - from) / STEP);
      if (bin >= 0 && bin < bins) energy[bin] += samples[i] * samples[i] / (rate * STEP);
    }
  }
  let best = from, bestEnergy = Infinity;
  for (let i = 0; i + WINDOW <= bins; i++) {
    let sum = 0;
    for (let j = i; j < i + WINDOW; j++) sum += energy[j];
    const at = from + (i + WINDOW / 2) * STEP;
    if (sum < bestEnergy - 1e-7 || (sum <= bestEnergy + 1e-7 && Math.abs(at - target) < Math.abs(best - target))) { best = at; bestEnergy = sum; }
  }
  return best;
}

/**
 * `sentenceAt` and `wordAt` are when the bad sentence and the bad word are due to play. `opensReply` means
 * there is no good sentence before it in this reply, so all of the reply goes.
 */
export function planCut(sounds: QueuedSound[], slip: { sentenceAt: number; wordAt: number; opensReply: boolean }, now: number): LiveCut {
  const limit = slip.wordAt - SAFETY;
  if (slip.sentenceAt > now) {
    const at = slip.opensReply ? slip.sentenceAt
      : quietestPoint(sounds, Math.max(now, slip.sentenceAt - LOOK_BACK), Math.max(now, Math.min(slip.sentenceAt + LOOK_AHEAD, limit)), Math.min(slip.sentenceAt, limit));
    return { at, kind: sounds.some(sound => sound.start < at && sound.start + sound.duration > now) ? "pause" : "unheard" };
  }
  // Too late to hide the sentence, so stop at the next pause that still comes before the word.
  return { at: limit <= now ? now : quietestPoint(sounds, now, Math.min(now + 1, limit), now), kind: "restart" };
}
