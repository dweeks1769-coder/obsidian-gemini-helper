import type { LiveFileAccess, LiveToolCall } from "./live-tool-definitions";
import type { LiveTimingReport } from "./live-timing";
import type { LiveSlip } from "./live-word-check";
import type { LiveMicrophoneReport, LiveSound } from "./live-sound";

export type LiveState = "idle" | "connecting" | "connected";
export type GeminiLiveThinkingLevel = "LOW" | "MEDIUM" | "HIGH";
export interface LiveTranscript { id: string; role: "user" | "assistant"; text: string }
export interface LiveOptions extends LiveFileAccess {
  model: string; voice: string; instructions: string; language: "ja" | "en";
  inputDeviceId?: string; outputDeviceId?: string;
  thinkingLevel?: GeminiLiveThinkingLevel;
  /** Seconds to hold her voice back before it plays. */
  holdSeconds?: number;
  /** Words she may not say. Checked while her voice is held. */
  stopWords?: string[];
  /** How the microphone runs during the call. Standard when left out. */
  sound?: LiveSound;
}
export interface LiveConnectionConfig { apiKey: string }
export interface LiveCallbacks {
  audio: HTMLAudioElement;
  onState: (state: LiveState) => void;
  onTranscript: (transcript: LiveTranscript[]) => void;
  onError: (message: string) => void;
  onTiming?: (report: LiveTimingReport) => void;
  onSlip?: (slip: LiveSlip) => void;
  /** Seconds of a stopped reply's sound that came in late and was thrown away unheard. */
  onLeftover?: (seconds: number) => void;
  /** She went silent for this long: "redo" while saying a sentence again, "dry" when her sound arrived too slowly. */
  onGap?: (seconds: number, reason: "redo" | "dry") => void;
  /** The microphone opened or closed. */
  onMicrophone?: (report: LiveMicrophoneReport) => void;
  onSearchSuggestions?: (html: string[]) => void;
  onToolCall?: (call: LiveToolCall, signal: AbortSignal) => Promise<unknown>;
}
export interface LiveSession { start(options: LiveOptions): Promise<void>; stop(): void; mute(muted: boolean): void; /** Give her another try after she was stopped. */ redo(): void }
