// Ported from KiokuFlow; provider transports run locally in Obsidian.
import { createGeminiLiveToken } from "./live-connection";
import { extractGoogleSearchSuggestions } from "obsidian-llm-hub-common/core";
import { liveMicrophoneConstraints, openLiveMicrophone, setLiveAudioOutput } from "./live-audio";
import { GEMINI_LIVE_RECORDER_SOURCE } from "./gemini-recorder";
import type { LiveConnectionConfig } from "./live-session";
import { geminiLiveSetup } from "./gemini-live-config";
import type { LiveCallbacks, LiveOptions, LiveSession, LiveTranscript } from "./live-session";
import { LiveToolDispatcher } from "./live-tool-definitions";
import { LiveTimingMeter } from "./live-timing";
import { LiveHold } from "./live-hold";
import { setLiveAudioSession, type LiveSound } from "./live-sound";
import { planCut, type QueuedSound } from "./live-cut";
import { LiveWordCheck, redoInstruction, type LiveSlip } from "./live-word-check";

interface GeminiLiveMessage {
  setupComplete?: unknown;
  error?: { message?: string };
  toolCall?: { functionCalls?: { id?: string; name?: string; args?: Record<string, unknown> }[] };
  toolCallCancellation?: { ids?: string[] };
  serverContent?: {
    groundingMetadata?: unknown;
    interrupted?: boolean;
    turnComplete?: boolean;
    generationComplete?: boolean;
    interactionStatus?: string;
    inputTranscription?: { text?: string; finished?: boolean };
    outputTranscription?: { text?: string; finished?: boolean };
    modelTurn?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] };
  };
}

interface TranscriptTurn {
  user: LiveTranscript;
  assistants: LiveTranscript[];
  inputFinished: boolean;
  responseComplete: boolean;
}

/** With the mic closing while she talks: how long after her last sound it opens again. */
const REOPEN_MS = 150;
/** The same, while more of her reply may still be coming. Her turn's end normally opens it sooner. */
const REOPEN_UNFINISHED_MS = 4000;

/** Owns the WebSocket, AudioWorklet, playback queue and every microphone track. */
export class GeminiLiveSession implements LiveSession {
  private socket: WebSocket | null = null;
  private context: AudioContext | null = null;
  private output: MediaStreamAudioDestinationNode | null = null;
  private microphone: MediaStream | null = null;
  private input: MediaStreamAudioSourceNode | null = null;
  private recorder: AudioWorkletNode | null = null;
  private playback = new Map<AudioBufferSourceNode, QueuedSound>();
  private hold = new LiveHold();
  private abort: AbortController | null = null;
  private timeout: number | null = null;
  private finishConnect: (() => void) | null = null;
  private generation = 0;
  private active = false;
  private ready = false;
  private muted = false;
  private transcriptTurns: TranscriptTurn[] = [];
  private inputTurn: TranscriptTurn | null = null;
  private responseTurn: TranscriptTurn | null = null;
  private outputTranscript: LiveTranscript | null = null;
  private nextTranscriptId = 0;
  private tools: LiveToolDispatcher | null = null;
  private handledTools = new Set<string>();
  private timing = new LiveTimingMeter();
  private words = new LiveWordCheck();
  /**
   * The rest of a stopped reply is still arriving and must not be played or shown. Google does not
   * promise that words and sound arrive in step, so only the end of that turn shows it is over: its
   * sound can still come in after "interrupted" or "generationComplete".
   */
  private dropping = false;
  /** Seconds of the stopped reply's sound that came in after the cut was confirmed. */
  private leftover = 0;
  private cutConfirmed = false;
  /** She has sent everything for this reply, so nothing is left to drop. */
  private generated = false;
  private stoppedSlip: LiveSlip | null = null;
  /** A redo was requested and she has not started it, so the next interruption is ours, not the player's. */
  private redoing = false;
  /** When this reply's first sound plays, which can be before its first words arrive. */
  private replyAt: number | null = null;
  /** Where her voice stopped for a redo, until the redo is heard. */
  private cutAt: number | null = null;
  private sound: LiveSound = "standard";
  private inputDeviceId: string | undefined;
  /** Changes with every open or close, so a microphone that arrives late is never kept. */
  private microphoneRun = 0;
  private reopenTimer: number | null = null;
  /** Her turn has sound and has not ended yet. */
  private replying = false;

  constructor(private callbacks: LiveCallbacks, private connection: LiveConnectionConfig) {}

  private clearPlayback() {
    for (const source of this.playback.keys()) { source.onended = null; source.stop(); source.disconnect(); }
    this.playback.clear();
    this.hold.clear(); this.replyAt = null; this.cutAt = null;
  }

  /** Throws away her sound from the bad sentence on. What came before it is still heard. */
  private cutPlayback(slip: LiveSlip) {
    const now = this.context?.currentTime ?? 0;
    const cut = planCut([...this.playback.values()], {
      wordAt: now + slip.spare, opensReply: slip.opensReply,
      sentenceAt: slip.opensReply ? Math.min(slip.sentenceAt, this.replyAt ?? Infinity) : slip.sentenceAt,
    }, now);
    for (const [source, sound] of this.playback) {
      if (sound.start + sound.duration <= cut.at) continue;
      if (sound.start < cut.at && cut.at > now) { source.stop(cut.at); sound.duration = cut.at - sound.start; continue; }
      source.onended = null; source.stop(); source.disconnect(); this.playback.delete(source);
    }
    this.hold.cut(cut.at); this.replyAt = null;
    this.cutAt = cut.kind !== "unheard" && slip.outcome === "redo" ? cut.at : null;
    return cut.kind;
  }

  stop() {
    this.generation++;
    this.active = false; this.ready = false;
    this.tools?.cancel(); this.tools = null;
    if (this.timeout) window.clearTimeout(this.timeout);
    this.timeout = null;
    this.abort?.abort(); this.abort = null;
    this.finishConnect?.(); this.finishConnect = null;
    if (this.socket) {
      this.socket.onopen = null; this.socket.onmessage = null; this.socket.onerror = null; this.socket.onclose = null;
      this.socket.close(); this.socket = null;
    }
    if (this.recorder) { this.recorder.port.onmessage = null; this.recorder.port.close(); this.recorder.disconnect(); this.recorder = null; }
    this.releaseMicrophone();
    if (this.sound === "mic-closed") setLiveAudioSession("auto");
    this.clearPlayback();
    this.output?.stream.getTracks().forEach(track => track.stop()); this.output?.disconnect(); this.output = null;
    if (this.context) { void this.context.close().catch(() => {}); this.context = null; }
    this.callbacks.audio.pause(); this.callbacks.audio.srcObject = null;
    this.callbacks.onState("idle");
  }

  private fail(message: string) { this.stop(); this.callbacks.onError(message); }

  mute(muted: boolean) {
    this.muted = muted;
    this.microphone?.getAudioTracks().forEach(track => { track.enabled = !muted; });
    this.recorder?.port.postMessage("reset");
    if (muted && this.ready && this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
    }
  }

  /** Stops the microphone and forgets any that is still being opened. */
  private releaseMicrophone() {
    this.microphoneRun++; this.replying = false;
    if (this.reopenTimer !== null) window.clearTimeout(this.reopenTimer);
    this.reopenTimer = null;
    this.input?.disconnect(); this.input = null;
    this.microphone?.getTracks().forEach(track => track.stop()); this.microphone = null;
  }

  /** False when the call or the need for a microphone ended while it was being opened. */
  private async openMicrophone(): Promise<boolean> {
    const run = ++this.microphoneRun;
    if (this.sound === "mic-closed") setLiveAudioSession("play-and-record");
    const microphone = await openLiveMicrophone({ ...liveMicrophoneConstraints(this.inputDeviceId, this.sound !== "earbuds"), channelCount: 1 });
    if (!this.active || run !== this.microphoneRun) {
      microphone.getTracks().forEach(track => track.stop());
      // She started talking while it was opening, so her sound gets the phone back.
      if (this.active && this.replying) { setLiveAudioSession("playback"); this.keepPlaying(); }
      return false;
    }
    this.microphone = microphone;
    const track = microphone.getAudioTracks()[0];
    if (this.muted) track.enabled = false;
    this.callbacks.onMicrophone?.({ open: true, echoCancelling: track.getSettings?.().echoCancellation as boolean | undefined });
    return true;
  }

  private connectMicrophone() {
    if (!this.context || !this.microphone || !this.recorder) return;
    this.input = this.context.createMediaStreamSource(this.microphone);
    this.input.connect(this.recorder);
  }

  /** iPhones can pause a page's sound when the microphone starts or stops. */
  private keepPlaying() {
    void this.context?.resume().catch(() => {});
    void this.callbacks.audio.play().catch(() => {});
  }

  /** The hold leaves time for this before her first word is heard. */
  private closeForVoice() {
    if (this.sound !== "mic-closed") return;
    const open = !!this.microphone;
    this.releaseMicrophone(); this.replying = true;
    if (!open) return;
    this.recorder?.port.postMessage("reset");
    if (!this.muted && this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
    setLiveAudioSession("playback"); this.keepPlaying();
    this.callbacks.onMicrophone?.({ open: false });
  }

  /** Opens the microphone again once nothing of hers is left to hear. */
  private reopenWhenQuiet() {
    if (this.sound !== "mic-closed" || !this.active || !this.ready || this.microphone || this.playback.size) return;
    if (this.reopenTimer !== null) window.clearTimeout(this.reopenTimer);
    this.reopenTimer = window.setTimeout(() => {
      this.reopenTimer = null;
      const generation = this.generation;
      this.openMicrophone().then(opened => {
        if (!opened) return;
        this.recorder?.port.postMessage("reset"); this.connectMicrophone(); this.keepPlaying();
      }).catch((error: unknown) => {
        if (this.active && generation === this.generation && !this.replying) this.fail(error instanceof Error ? error.message : "Could not open the microphone again.");
      });
    }, this.replying ? REOPEN_UNFINISHED_MS : REOPEN_MS);
  }

  private newInputTurn() {
    const turn: TranscriptTurn = {
      user: { id: `${this.nextTranscriptId++}:user`, role: "user", text: "" },
      assistants: [], inputFinished: false, responseComplete: false,
    };
    this.transcriptTurns.push(turn);
    this.inputTurn = turn;
    return turn;
  }

  private transcribe(content: NonNullable<GeminiLiveMessage["serverContent"]>) {
    if (content.interrupted) {
      // The next input belongs to the interruption, even if the previous
      // input's optional `finished` flag was never sent.
      if (this.responseTurn?.user.text) this.responseTurn.inputFinished = true;
      this.responseTurn = null;
      this.outputTranscript = null;
    }
    const input = content.inputTranscription;
    if (input?.text) {
      // Gemini can omit `finished` throughout a session. Use the completed
      // response as a fallback boundary, but keep a late explicit final
      // fragment attached to its original user bubble.
      if (!this.inputTurn || this.inputTurn.inputFinished || (this.inputTurn.responseComplete && !input.finished)) this.newInputTurn();
      this.inputTurn!.user.text += input.text;
    }
    if (input?.finished && this.inputTurn) this.inputTurn.inputFinished = true;

    if (content.outputTranscription?.text || content.modelTurn?.parts?.length) {
      if (!this.outputTranscript) {
        // Reserve the user position even if ASR arrives after the response.
        this.responseTurn = this.inputTurn || this.newInputTurn();
        this.outputTranscript = { id: `${this.nextTranscriptId++}:assistant`, role: "assistant", text: "" };
        this.responseTurn.assistants.push(this.outputTranscript);
      }
      this.outputTranscript.text += content.outputTranscription?.text || "";
    }
    if (content.turnComplete) {
      // Extended Thinking can finish a spoken filler while still working on
      // the same request. That is not a new user turn.
      if (this.responseTurn) this.responseTurn.responseComplete = content.interactionStatus !== "IN_PROGRESS";
      this.responseTurn = null;
      this.outputTranscript = null;
    }
    if (input?.text || content.outputTranscription?.text) {
      this.callbacks.onTranscript(this.transcriptTurns.flatMap(turn => [turn.user, ...turn.assistants]).filter(item => item.text).map(item => ({ ...item })));
    }
  }

  private receive(message: GeminiLiveMessage) {
    if (message.error) { this.fail(message.error.message || "Gemini Live failed"); return; }
    if (message.toolCallCancellation?.ids) this.tools?.cancel(message.toolCallCancellation.ids);
    if (message.toolCall?.functionCalls) {
      const tools = this.tools, socket = this.socket, generation = this.generation;
      const calls = message.toolCall.functionCalls.map((call, index) => ({ ...call, key: call.id || `live-tool-${this.handledTools.size + index}` })).filter(call => !this.handledTools.has(call.key));
      if (tools && socket && calls.length) {
        calls.forEach(call => this.handledTools.add(call.key));
        void Promise.all(calls.map(async call => ({ call, result: await tools.run({ id: call.key, name: call.name || "", args: call.args || {} }) }))).then(results => {
          if (!this.active || generation !== this.generation) return;
          const functionResponses = results.filter(({ call }) => !tools.isCancelled(call.key)).map(({ call, result }) => ({ id: call.id, name: call.name, response: result && typeof result === "object" ? result : { result } }));
          if (functionResponses.length) socket.send(JSON.stringify({ toolResponse: { functionResponses } }));
        }).catch(() => { if (this.active && generation === this.generation) this.fail("Could not return file results to Gemini Live."); });
      }
    }
    if (message.setupComplete) {
      this.ready = true;
      this.recorder?.port.postMessage("reset");
      if (this.timeout) window.clearTimeout(this.timeout);
      this.timeout = null;
      this.finishConnect?.(); this.finishConnect = null;
      this.callbacks.onState("connected");
    }
    const content = message.serverContent;
    if (!content) return;
    if (content.groundingMetadata && this.callbacks.onSearchSuggestions) {
      const suggestions = extractGoogleSearchSuggestions({ candidates: [content] });
      if (suggestions.length) this.callbacks.onSearchSuggestions(suggestions);
    }
    if (content.interrupted) {
      // Our own redo request interrupts her too, and the good sentences before the slip must still play.
      if (!this.redoing) this.clearPlayback();
      this.reportTiming(true);
      if (!this.redoing) { this.words.forgive(); this.stoppedSlip = null; }
      this.redoing = false; this.generated = false; this.cutConfirmed = this.dropping;
    }
    // Leftovers of a stopped reply lose their words and sound; turn boundaries still count.
    this.transcribe(this.dropping ? { ...content, outputTranscription: undefined, modelTurn: undefined } : content);
    if (this.dropping) this.discard(content); else this.speak(content);
    if (content.generationComplete || content.turnComplete) {
      if (this.dropping) this.cutConfirmed = true;
      else { this.generated = true; this.judge(this.words.end(this.context?.currentTime ?? 0)); }
    }
    if (content.turnComplete) {
      if (this.leftover) this.callbacks.onLeftover?.(this.leftover);
      this.dropping = false; this.cutConfirmed = false; this.leftover = 0;
      this.generated = false; this.replyAt = null; this.hold.endTurn(); this.reportTiming();
      this.replying = false;
    }
    if (content.interrupted || content.turnComplete) this.reopenWhenQuiet();
  }

  private discard(content: NonNullable<GeminiLiveMessage["serverContent"]>) {
    if (!this.cutConfirmed) return;
    for (const { inlineData } of content.modelTurn?.parts || []) {
      if (!inlineData?.data || !inlineData.mimeType?.startsWith("audio/pcm")) continue;
      const rate = Number(/rate=(\d+)/.exec(inlineData.mimeType)?.[1] || 24000);
      this.leftover += atob(inlineData.data).length / 2 / rate;
    }
  }

  private speak(content: NonNullable<GeminiLiveMessage["serverContent"]>) {
    const text = content.outputTranscription?.text, now = this.context?.currentTime;
    if (text) this.redoing = false;
    if (text && now !== undefined) {
      this.timing.text(text, now);
      if (this.judge(this.words.add(text, this.hold.next(now), now))) return;
    }
    for (const part of content.modelTurn?.parts || []) {
      if (part.inlineData?.data && part.inlineData.mimeType?.startsWith("audio/pcm")) this.playAudio(part.inlineData.data, part.inlineData.mimeType);
    }
  }

  /** Stops her before the bad sentence. True when she slipped. */
  private judge(slip: LiveSlip | null) {
    if (!slip) return false;
    const cut = this.cutPlayback(slip); this.reportTiming(true);
    this.dropping = true; this.cutConfirmed = this.generated;
    this.stoppedSlip = slip.outcome === "stopped" ? slip : null;
    this.callbacks.onSlip?.({ ...slip, cut });
    this.reopenWhenQuiet();
    if (slip.outcome === "redo") this.askRedo(slip);
    return true;
  }

  /** Text sent this way cuts off whatever she is still generating and starts a new reply. */
  private askRedo(slip: LiveSlip) {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.redoing = true;
    this.socket.send(JSON.stringify({ clientContent: { turns: [{ role: "user", parts: [{ text: redoInstruction(slip) }] }], turnComplete: true } }));
  }

  redo() {
    const slip = this.stoppedSlip;
    if (!slip) return;
    this.stoppedSlip = null; this.words.forgive(); this.askRedo(slip);
  }

  private reportTiming(interrupted = false) {
    const report = this.timing.end(interrupted);
    if (report) this.callbacks.onTiming?.(report);
  }

  private playAudio(base64: string, mimeType: string) {
    const context = this.context;
    if (!context || !this.output) return;
    const binary = atob(base64);
    const rate = Number(/rate=(\d+)/.exec(mimeType)?.[1] || 24000);
    if (!binary.length || binary.length % 2 || rate < 8000 || rate > 96000) throw new Error("Invalid Gemini Live audio");
    const buffer = context.createBuffer(1, binary.length / 2, rate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < channel.length; i++) {
      const value = binary.charCodeAt(i * 2) | (binary.charCodeAt(i * 2 + 1) << 8);
      channel[i] = (value >= 32768 ? value - 65536 : value) / 32768;
    }
    this.closeForVoice();
    const start = this.hold.schedule(context.currentTime, buffer.duration);
    this.replyAt ??= start;
    if (this.cutAt !== null) { this.callbacks.onGap?.(start - this.cutAt, "redo"); this.cutAt = null; }
    else if (this.hold.gap) this.callbacks.onGap?.(this.hold.gap, "dry");
    if (start - context.currentTime > 30 + this.hold.seconds) throw new Error("Gemini Live audio playback fell behind. Please reconnect.");
    const source = context.createBufferSource(); source.buffer = buffer;
    source.connect(this.output); this.playback.set(source, { start, duration: buffer.duration, samples: channel });
    source.onended = () => { this.playback.delete(source); source.disconnect(); this.reopenWhenQuiet(); };
    source.start(start); this.timing.sound(start, buffer.duration);
  }

  async start(options: LiveOptions) {
    this.stop();
    const generation = this.generation;
    const current = () => this.active && this.generation === generation;
    this.active = true; this.muted = false;
    this.sound = options.sound ?? "standard"; this.inputDeviceId = options.inputDeviceId;
    this.tools = new LiveToolDispatcher(options, this.callbacks.onToolCall); this.handledTools.clear(); this.timing = new LiveTimingMeter();
    this.hold = new LiveHold(options.holdSeconds);
    this.words = new LiveWordCheck(options.stopWords); this.dropping = false; this.cutConfirmed = false; this.leftover = 0; this.generated = false; this.stoppedSlip = null; this.redoing = false;
    this.transcriptTurns = []; this.inputTurn = null; this.responseTurn = null; this.outputTranscript = null; this.nextTranscriptId = 0;
    this.callbacks.onTranscript([]); this.callbacks.onState("connecting");
    this.abort = new AbortController();
    this.timeout = window.setTimeout(() => { if (current()) this.fail("Gemini Live connection timed out. Please try again."); }, 30_000);
    try {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass || !navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined") throw new Error("Gemini Live requires microphone access and Web Audio over HTTPS or localhost.");
      // Resume playback while still handling the Start button's user gesture,
      // before requesting credentials or waiting for microphone permission.
      const context = new AudioContextClass(); this.context = context;
      this.output = context.createMediaStreamDestination();
      this.callbacks.audio.srcObject = this.output.stream;
      void this.callbacks.audio.play().catch(() => { if (current()) this.callbacks.onError("Tap the conversation screen to enable audio."); });
      await context.resume();
      if (!current()) return;
      if (!await this.openMicrophone() || !current()) return;
      // Chromium only authorizes a non-default sink once microphone capture has been granted,
      // so select the output after the microphone and before spending a token.
      await setLiveAudioOutput(this.callbacks.audio, options.outputDeviceId);
      if (!current()) return;
      const token = await createGeminiLiveToken(options, this.connection, this.abort.signal);
      if (!current()) return;
      const workletUrl = URL.createObjectURL(new Blob([GEMINI_LIVE_RECORDER_SOURCE], { type: "text/javascript" }));
      try { await context.audioWorklet.addModule(workletUrl); }
      finally { URL.revokeObjectURL(workletUrl); }
      if (!current()) return;
      this.recorder = new AudioWorkletNode(context, "gemini-live-recorder", {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
        processorOptions: { frameSamples: 640 },
      });
      this.connectMicrophone(); this.recorder.connect(context.destination);
      this.recorder.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        if (!current() || !this.ready || this.muted || this.socket?.readyState !== WebSocket.OPEN) return;
        if (this.socket.bufferedAmount > 1_000_000) { this.fail("Gemini Live connection is too slow. Please reconnect."); return; }
        const data = new Uint8Array(event.data);
        let binary = "";
        for (const byte of data) binary += String.fromCharCode(byte);
        this.socket.send(JSON.stringify({ realtimeInput: { audio: { data: btoa(binary), mimeType: "audio/pcm;rate=16000" } } }));
      };
      await new Promise<void>((resolve) => {
        this.finishConnect = resolve;
        const socket = new WebSocket(`wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(token)}`);
        this.socket = socket;
        socket.onopen = () => { if (current()) socket.send(JSON.stringify({ setup: geminiLiveSetup(options) })); };
        let messages = Promise.resolve();
        socket.onmessage = (event) => {
          messages = messages.then(async () => {
            const raw = typeof event.data === "string" ? event.data : await (event.data as Blob).text();
            if (current()) this.receive(JSON.parse(raw) as GeminiLiveMessage);
          }).catch(() => { if (current()) this.fail("Invalid Gemini Live response"); });
        };
        socket.onerror = () => { if (current()) this.fail("Gemini Live connection failed. Check your model access and network, then retry."); };
        socket.onclose = () => { if (current()) this.fail("Gemini Live conversation ended. Start a new conversation to reconnect."); };
      });
    } catch (error) {
      if (current()) this.fail(error instanceof Error ? error.message : "Gemini Live connection failed");
    }
  }
}
