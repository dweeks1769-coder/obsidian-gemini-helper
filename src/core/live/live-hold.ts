// RPG Engine: holds Gemini's voice back so her words can be checked before they are heard.
// All times are seconds on the AudioContext clock.

export const LIVE_HOLD_CHOICES = [0, 0.5, 1, 1.5, 2] as const;
export const DEFAULT_LIVE_HOLD = 1.5;

/** Accepts only offered choices, so a damaged saved value cannot leave the hold off or endless. */
export function parseLiveHold(value: unknown): number {
  const seconds = typeof value === "string" && value.trim() ? Number(value) : value;
  return LIVE_HOLD_CHOICES.find(choice => choice === seconds) ?? DEFAULT_LIVE_HOLD;
}

export class LiveHold {
  private playAt = 0;
  private opening = true;
  /** Seconds of silence the last scheduled sound left because the queue ran dry mid-speech. */
  gap = 0;

  constructor(readonly seconds = 0) {}

  /**
   * When the next piece of sound should start. The hold is applied where speech opens (a new
   * turn, or after the queue ran dry), and everything after that follows on without gaps.
   * Holding every piece separately would turn ordinary network jitter into stutter.
   */
  schedule(now: number, duration: number): number {
    const start = this.next(now);
    this.gap = !this.opening && this.playAt < now ? start - this.playAt : 0;
    this.opening = false;
    this.playAt = start + duration;
    return start;
  }

  /** When a piece of sound arriving now would start, without queuing anything. */
  next(now: number): number {
    return this.opening || this.playAt < now ? Math.max(this.playAt, now + this.seconds) : this.playAt;
  }

  /** The next sound opens a new turn, but anything already queued still finishes first. */
  endTurn() { this.opening = true; }

  /** Queued sound from this time on was thrown away; what comes next opens a new reply after it. */
  cut(at: number) { this.playAt = at; this.opening = true; }

  /** Queued sound was thrown away. */
  clear() { this.playAt = 0; this.opening = true; }
}
