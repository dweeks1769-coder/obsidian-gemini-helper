// RPG Engine: measures whether Gemini's words arrive before the matching sound plays.
// All times are seconds on the AudioContext clock.

export interface LiveTimingReport {
  turn: number;
  /** Seconds from the first words arriving to the first sound playing. Negative means the words were late. */
  firstLead: number | null;
  /** Smallest estimated lead of any words in the turn. Negative means some words arrived after they were spoken. */
  worstLead: number | null;
  audioSeconds: number;
  textLength: number;
  interrupted: boolean;
}

export class LiveTimingMeter {
  private turn = 0;
  private texts: { at: number; length: number }[] = [];
  private sounds: { start: number; duration: number }[] = [];

  text(value: string, at: number) { if (value) this.texts.push({ at, length: value.length }); }
  sound(start: number, duration: number) { this.sounds.push({ start, duration }); }

  /** Close the turn. Returns null when Gemini said nothing. */
  end(interrupted = false): LiveTimingReport | null {
    const { texts, sounds } = this;
    this.texts = []; this.sounds = [];
    if (!sounds.length) return null;
    const audioSeconds = sounds.reduce((sum, sound) => sum + sound.duration, 0);
    const textLength = texts.reduce((sum, text) => sum + text.length, 0);
    let worstLead: number | null = null, before = 0;
    // Transcripts carry no timestamps, so assume an even speaking rate across the turn.
    // An interrupted turn has sound whose words never came, which breaks that estimate.
    if (!interrupted) for (const text of texts) {
      const lead = this.playTime(sounds, before / textLength * audioSeconds) - text.at;
      worstLead = worstLead === null ? lead : Math.min(worstLead, lead);
      before += text.length;
    }
    return {
      turn: ++this.turn, firstLead: texts.length ? sounds[0].start - texts[0].at : null,
      worstLead, audioSeconds, textLength, interrupted,
    };
  }

  private playTime(sounds: { start: number; duration: number }[], position: number) {
    for (const sound of sounds) {
      if (position < sound.duration) return sound.start + position;
      position -= sound.duration;
    }
    const last = sounds[sounds.length - 1];
    return last.start + last.duration;
  }
}

function describe(lead: number) {
  return `${Math.abs(lead).toFixed(2)}s ${lead >= 0 ? "before" : "AFTER"} the sound`;
}

export function formatLiveTiming(report: LiveTimingReport) {
  const prefix = `Turn ${report.turn}${report.interrupted ? " (cut off)" : ""}: `;
  if (report.firstLead === null) return `${prefix}no text arrived`;
  return prefix + `first words ${describe(report.firstLead)}` + (report.worstLead === null ? "" : `; slowest words about ${describe(report.worstLead)}`);
}
