// RPG Engine: ways to run the microphone during a call, so they can be compared by ear.
// iPhones play a web app's sound at lower quality while its microphone is open (WebKit bug 311451).

export type LiveSound = "standard" | "earbuds" | "mic-closed";

export const LIVE_SOUND_CHOICES: { value: LiveSound; label: string; about: string }[] = [
  { value: "standard", label: "Standard", about: "" },
  { value: "earbuds", label: "Earbuds, echo cancelling off", about: "Use this with earbuds in. Without them she can hear herself, and she may get quiet." },
  { value: "mic-closed", label: "Mic closes while she talks", about: "You can't interrupt her by talking. Wait about a second after she stops before you speak." },
];

/** Accepts only offered choices, so a damaged saved value falls back to how calls have always worked. */
export function parseLiveSound(value: unknown): LiveSound {
  return LIVE_SOUND_CHOICES.find(choice => choice.value === value)?.value ?? "standard";
}

export interface LiveMicrophoneReport {
  open: boolean;
  /** What the phone says it is really doing, which can differ from what was asked for. */
  echoCancelling?: boolean;
}

/** The line on the call screen. */
export function formatLiveSound(sound: LiveSound, report?: LiveMicrophoneReport | null): string {
  const label = LIVE_SOUND_CHOICES.find(choice => choice.value === sound)!.label;
  if (!report) return `Voice sound: ${label}`;
  const echo = report.echoCancelling === undefined ? "" : `, phone says echo cancelling is ${report.echoCancelling ? "on" : "off"}`;
  return `Voice sound: ${label} · mic ${report.open ? "open" : "closed"}${report.open ? echo : ""}`;
}

/** Tells iPhones what the sound is for. Does nothing where that isn't supported. */
export function setLiveAudioSession(type: "auto" | "playback" | "play-and-record"): void {
  const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  if (!session) return;
  try { session.type = type; } catch { /* the call still works with the phone's own choice */ }
}
