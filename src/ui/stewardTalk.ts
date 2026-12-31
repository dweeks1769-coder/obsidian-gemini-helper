import { Modal, normalizePath, Notice, requestUrl, TFile, type Plugin } from "obsidian";
import { DOORS, type Line } from "src/core/companions";
import { liveMicrophoneConstraints, openLiveMicrophone } from "src/core/live/live-audio";
import { setLiveAudioSession } from "src/core/live/live-sound";
import { GEMINI_LIVE_RECORDER_SOURCE } from "src/core/live/gemini-recorder";
import { askSteward, hear, linesForCall, LONGEST_TALK_MS, pieces, queueFrom, wantsClaude, type SendSound } from "src/core/stewardTalk";
import { claudeFolder } from "./phoneMap";
import { post } from "./settings/companionSettings";
import { isTweaker } from "./vaultBoxes";

const sendSound: SendSound = async (url, headers, body) => {
  const { status, text } = await requestUrl({ url, method: "POST", headers, body, throw: false });
  return { status, text };
};

/** The microphone, open only between his two taps. It records the same way the Gemini call does, which already works on his iPhone. */
async function record(): Promise<{ stop: () => Promise<ArrayBuffer[]> }> {
  const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass || typeof AudioWorkletNode === "undefined") throw new Error("This phone won't let Obsidian record.");
  setLiveAudioSession("play-and-record");
  const context = new AudioContextClass(), frames: ArrayBuffer[] = [];
  let microphone: MediaStream | undefined;
  const shut = async () => {
    microphone?.getTracks().forEach(track => track.stop());
    if (context.state !== "closed") await context.close().catch(() => { /* already shut */ });
    setLiveAudioSession("playback");
  };
  try {
    await context.resume();
    microphone = await openLiveMicrophone({ ...liveMicrophoneConstraints(), channelCount: 1 });
    const url = URL.createObjectURL(new Blob([GEMINI_LIVE_RECORDER_SOURCE], { type: "text/javascript" }));
    try { await context.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
    const recorder = new AudioWorkletNode(context, "gemini-live-recorder", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { frameSamples: 640 } });
    recorder.port.onmessage = (event: MessageEvent<ArrayBuffer>) => { frames.push(event.data); };
    context.createMediaStreamSource(microphone).connect(recorder);
    recorder.connect(context.destination);
    return { stop: async () => { await shut(); return frames; } };
  } catch (error) {
    await shut();
    throw error;
  }
}

type Stage = "ready" | "opening" | "listening" | "thinking" | "speaking";
const FACES: Record<Stage, string> = { ready: "🎙️ Tap to talk", opening: "Opening the microphone...", listening: "🔴 Listening. Tap when you're done", thinking: "She's thinking...", speaking: "🔊 Tap to stop her" };

/** One big button. Closing it any way shuts off the microphone and her voice. */
class StewardTalk extends Modal {
  private stage: Stage = "ready";
  private showing = false;
  private talk: Line[] = [];
  private recording: { stop: () => Promise<ArrayBuffer[]> } | undefined;
  private limit = 0;
  /** Goes up whenever she's stopped, so an old piece of speech can't carry on. */
  private turn = 0;
  private button!: HTMLButtonElement;
  private words!: HTMLElement;

  constructor(private readonly plugin: Plugin) { super(plugin.app); }

  onOpen(): void {
    this.showing = true;
    this.titleEl.setText("The Steward");
    this.words = this.contentEl.createDiv();
    this.words.setCssStyles({ maxHeight: "45vh", overflowY: "auto", userSelect: "text" });
    this.button = this.contentEl.createEl("button", { cls: "mod-cta" });
    this.button.setCssStyles({ width: "100%", height: "72px", marginTop: "12px", fontSize: "18px" });
    this.button.addEventListener("click", () => { this.tap(); });
    this.go("ready");
  }

  onClose(): void {
    this.showing = false;
    this.hush();
    window.clearTimeout(this.limit);
    void this.recording?.stop();
    this.recording = undefined;
    setLiveAudioSession("auto");
    this.contentEl.empty();
  }

  private go(stage: Stage): void {
    this.stage = stage;
    this.button.setText(FACES[stage]);
    this.button.disabled = stage === "opening" || stage === "thinking";
  }

  private say(who: string, text: string): void {
    const line = this.words.createEl("p");
    line.createEl("strong", { text: `${who}: ` });
    line.appendText(text);
    this.words.scrollTop = this.words.scrollHeight;
  }

  private tap(): void {
    if (this.stage === "speaking") { this.hush(); this.go("ready"); return; }
    const work = this.stage === "listening" ? this.answer() : this.listen();
    work.catch((error: unknown) => {
      if (!this.showing) return;
      this.say("❌", error instanceof Error ? error.message : String(error));
      this.go("ready");
    });
  }

  private async listen(): Promise<void> {
    this.go("opening");
    const recording = await record();
    // He closed it while the microphone was opening.
    if (!this.showing) { await recording.stop(); return; }
    this.recording = recording;
    this.go("listening");
    this.limit = window.setTimeout(() => { if (this.stage === "listening") this.tap(); }, LONGEST_TALK_MS);
  }

  private async answer(): Promise<void> {
    const { app, manifest } = this.plugin, { recording } = this;
    window.clearTimeout(this.limit);
    this.recording = undefined;
    this.go("thinking");
    // An iPhone only lets a page talk later if it was first asked to during a tap.
    this.voice()?.speak(new SpeechSynthesisUtterance(" "));
    const frames = await recording?.stop() ?? [];
    const keyFor = (id: string) => app.secretStorage.getSecret(id) ?? "";
    const groq = DOORS.find(door => door.id === "groq"), openRouter = DOORS.find(door => door.id === "openrouter");
    if (!groq || !openRouter || !this.showing) return;
    const heard = await hear(frames, keyFor(groq.secretId), `steward-${Date.now()}`, sendSound);
    if (!this.showing) return;
    if ("why" in heard) throw new Error(heard.why);
    this.say("You", heard.said);
    if (wantsClaude(heard.said)) {
      this.close();
      new Notice("The Steward is off. You can talk to Claude.");
      return;
    }
    this.talk.push({ role: "user", content: heard.said });
    const file = app.vault.getAbstractFileByPath(normalizePath(`${claudeFolder(app)}/Apply List.md`));
    const queue = file instanceof TFile ? queueFrom(await app.vault.cachedRead(file)) : "";
    const { answer, misses } = await askSteward(groq, openRouter, keyFor, linesForCall(queue, this.talk, `${manifest.name} ${manifest.version}`), post, ms => new Promise(done => { window.setTimeout(done, ms); }));
    if (!this.showing) return;
    if (!answer) {
      // What she never answered doesn't stay in her memory of the talk.
      this.talk.pop();
      throw new Error(`She couldn't answer. ${misses.map(({ door, why }) => `${door}: ${why}`).join("; ")}.`);
    }
    this.talk.push({ role: "assistant", content: answer.text });
    this.say(`Steward (${answer.door})`, answer.text);
    this.speak(answer.text);
  }

  private voice(): SpeechSynthesis | undefined {
    return typeof SpeechSynthesisUtterance === "undefined" ? undefined : window.speechSynthesis;
  }

  /** The iPhone's own voice, so it's free and never runs out. With no voice, her words are still on the screen. */
  private speak(text: string): void {
    const voice = this.voice(), said = pieces(text);
    if (!voice || !said.length) { this.go("ready"); return; }
    const turn = ++this.turn;
    const done = () => { if (this.showing && turn === this.turn) this.go("ready"); };
    this.go("speaking");
    said.forEach((piece, index) => {
      const utterance = new SpeechSynthesisUtterance(piece);
      utterance.lang = "en-US";
      utterance.onerror = done;
      if (index === said.length - 1) utterance.onend = done;
      voice.speak(utterance);
    });
  }

  private hush(): void {
    this.turn++;
    this.voice()?.cancel();
  }
}

export function openStewardTalk(plugin: Plugin): void {
  // "Claude works in the Tweaker Vault, and the Steward stays out of it." (yes from Darren, Dec 30, 2026, 4:11 PM)
  if (isTweaker(plugin.app.vault.getName())) { new Notice("The Steward stays out of the Tweaker. Talk to her in the Workshop."); return; }
  if (plugin.app.workspace.containerEl.ownerDocument.querySelector(".gemini-helper-live-controls")) { new Notice("End the voice call first, then talk to the Steward."); return; }
  new StewardTalk(plugin).open();
}
