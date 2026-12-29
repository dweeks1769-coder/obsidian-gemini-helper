import assert from "node:assert/strict";
import { test, vi, afterEach } from "vitest";
afterEach(() => vi.restoreAllMocks());
import { GeminiLiveSession } from "./gemini-live";
import type { LiveState, LiveTranscript, LiveCallbacks, LiveOptions } from "./live-session";
import { liveToolDefinitions } from "./live-tool-definitions";

const { requestToken } = vi.hoisted(() => ({ requestToken: vi.fn<typeof fetch>() }));
vi.mock("obsidian-llm-hub-common/core", async importOriginal => ({
  ...await importOriginal<typeof import("obsidian-llm-hub-common/core")>(),
  geminiCorsFetch: requestToken,
}));

const options = { model: "gemini-3.8-live", voice: "Kore", language: "ja" as const, instructions: "Talk naturally" };
const extendedModel = "gemini-3.8-live-extended-thinking";
const tick = () => new Promise(resolve => setImmediate(resolve));
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; }
function fixture(t: import("vitest").TestContext, pendingMic?: Promise<unknown>, onToolCall?: LiveCallbacks["onToolCall"], access: Partial<LiveOptions> = {}) {
  const sessionOptions = { ...options, ...access };
  let microphoneStops = 0, outputStops = 0, contextCloses = 0, micRequests = 0;
  const track = { enabled: true, stop() { microphoneStops++; } };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  const output = { stream: { getTracks: () => [{ stop() { outputStops++; } }] }, disconnect() {} };
  const audio = { pause() {}, play: async () => {}, srcObject: null, setSinkId: vi.fn().mockResolvedValue(undefined) };
  const getUserMedia = vi.fn(async (_constraints: MediaStreamConstraints) => { micRequests++; return pendingMic || stream; });
  const states: LiveState[] = [], errors: string[] = [];
  let transcript: LiveTranscript[] = [];
  const searchSuggestions: string[][] = [], leftovers: number[] = [], gaps: [number, string][] = [], cuts: (string | undefined)[] = [];
  const sources: { buffer?: { duration: number }; startTime?: number; stopped: boolean; stopTime?: number; connect(): void; disconnect(): void; start(time: number): void; stop(time?: number): void; onended: (() => void) | null }[] = [];
  const recorder = { port: { onmessage: null as ((event: { data: ArrayBuffer }) => void) | null, postMessage() {}, close() {} }, connect() {}, disconnect() {} };
  const context = {
    currentTime: 1, destination: {}, audioWorklet: { addModule: async (url: string) => { assert.ok(url.startsWith("blob:")); } },
    resume: async () => {}, close: async () => { contextCloses++; }, createMediaStreamDestination: () => output,
    createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
    createBuffer: (_channels: number, size: number, rate: number) => ({ duration: size / rate, getChannelData: () => new Float32Array(size) }),
    createBufferSource: () => { const source = { buffer: undefined as { duration: number } | undefined, stopped: false, startTime: undefined as number | undefined, onended: null as (() => void) | null, connect() {}, disconnect() {}, start(time: number) { this.startTime = time; }, stop(time?: number) { if (time === undefined) this.stopped = true; else this.stopTime = time; } }; sources.push(source); return source; },
  };
  const sockets: FakeSocket[] = [];
  class FakeSocket {
    static OPEN = 1;
    readyState = 1; bufferedAmount = 0; closed = false; sent: string[] = [];
    onopen: (() => void) | null = null; onmessage: ((event: { data: string }) => void) | null = null;
    onclose: (() => void) | null = null; onerror: (() => void) | null = null;
    constructor(public url: string) { sockets.push(this); }
    send(body: string) { this.sent.push(body); }
    close() { this.closed = true; }
  }
  for (const [name, value] of Object.entries({ window: { AudioContext: function () { return context; }, setTimeout, clearTimeout }, navigator: { mediaDevices: { getUserMedia } }, AudioWorkletNode: function () { return recorder; }, WebSocket: FakeSocket })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.onTestFinished(() => { if (previous) Object.defineProperty(globalThis, name, previous); else Reflect.deleteProperty(globalThis, name); });
  }
  requestToken.mockReset();
  requestToken.mockImplementation(async () => Response.json({ name: "auth_tokens/synthetic-token" }));
  const session = new GeminiLiveSession({ audio: audio as unknown as HTMLAudioElement, onToolCall, onState: state => states.push(state), onError: error => errors.push(error), onTranscript: items => { transcript = items; }, onSearchSuggestions: items => searchSuggestions.push(items), onLeftover: seconds => leftovers.push(seconds), onGap: (seconds, reason) => gaps.push([seconds, reason]), onSlip: slip => cuts.push(slip.cut) }, { apiKey: "test-key" });
  t.onTestFinished(() => session.stop());
  const event = async (body: unknown) => { sockets[0].onmessage?.({ data: JSON.stringify(body) }); await tick(); };
  const connect = async () => {
    const starting = session.start(sessionOptions);
    for (let i = 0; i < 20 && !sockets.length; i++) await tick();
    assert.equal(sockets.length, 1); sockets[0].onopen?.();
    assert.equal(states.at(-1), "connecting");
    await event({ setupComplete: {} }); await starting;
  };
  return { session, audio, getUserMedia, states, errors, sockets, sources, recorder, track, context, stream, event, connect, searchSuggestions, leftovers, gaps, cuts,
    get transcript() { return transcript; }, get microphoneStops() { return microphoneStops; }, get outputStops() { return outputStops; }, get contextCloses() { return contextCloses; }, get micRequests() { return micRequests; } };
}

test("Gemini uses the selected microphone and speaker", async t => {
  const f = fixture(t, undefined, undefined, { inputDeviceId: "usb-mic", outputDeviceId: "headphones" });
  await f.connect();
  assert.deepEqual(f.getUserMedia.mock.calls[0][0], { audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1, deviceId: { exact: "usb-mic" } }, video: false });
  assert.equal(f.audio.setSinkId.mock.calls[0][0], "headphones");
});

test("Gemini selects the output after microphone permission and releases everything when it fails before requesting credentials", async t => {
  const f = fixture(t);
  f.audio.setSinkId.mockImplementation(async () => { assert.equal(f.micRequests, 1); throw new Error("Device missing"); });
  await f.session.start({ ...options, outputDeviceId: "disconnected" });
  assert.equal(f.contextCloses, 1); assert.equal(f.outputStops, 1); assert.equal(f.microphoneStops, 1);
  assert.equal(requestToken.mock.calls.length, 0);
  assert.match(f.errors[0], /selected audio output/);
});

test("Gemini explains a disconnected saved microphone even when the browser error is empty", async t => {
  const f = fixture(t, undefined, undefined, { inputDeviceId: "disconnected" });
  f.getUserMedia.mockRejectedValue({ name: "OverconstrainedError", message: "", constraint: "deviceId" });
  await f.session.start({ ...options, inputDeviceId: "disconnected" });
  assert.equal(f.sockets.length, 0);
  assert.match(f.errors[0], /selected microphone is unavailable/);
});

test("Gemini reports a missing selected microphone and releases playback without retrying", async t => {
  const f = fixture(t, undefined, undefined, { inputDeviceId: "disconnected" });
  f.getUserMedia.mockRejectedValue(new Error("Requested microphone is unavailable"));
  await f.session.start({ ...options, inputDeviceId: "disconnected" });
  assert.equal(f.getUserMedia.mock.calls.length, 1);
  assert.equal(f.contextCloses, 1); assert.equal(f.outputStops, 1);
  assert.equal(f.sockets.length, 0);
  assert.equal(f.errors[0], "Requested microphone is unavailable");
});

test("Gemini Live waits for setup, streams PCM with an ephemeral token, mutes and releases all resources", async t => {
  const f = fixture(t); await f.connect();
  assert.equal(f.states.at(-1), "connected");
  const socket = f.sockets[0]; assert.match(socket.url, /v1beta.*BidiGenerateContentConstrained\?access_token=auth_tokens%2Fsynthetic-token$/);
  const setup = JSON.parse(socket.sent[0]).setup;
  assert.equal(setup.model, "models/gemini-3.8-live"); assert.deepEqual(setup.generationConfig.responseModalities, ["AUDIO"]);
  assert.equal(setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Kore");
  assert.ok(setup.inputAudioTranscription && setup.outputAudioTranscription);
  const pcm = new Uint8Array([1, 2, 3, 4]).buffer;
  f.recorder.port.onmessage?.({ data: pcm });
  assert.deepEqual(JSON.parse(socket.sent.at(-1)!).realtimeInput.audio, { data: "AQIDBA==", mimeType: "audio/pcm;rate=16000" });
  f.session.mute(true); assert.equal(f.track.enabled, false);
  assert.equal(JSON.parse(socket.sent.at(-1)!).realtimeInput.audioStreamEnd, true);
  const count = socket.sent.length; f.recorder.port.onmessage?.({ data: pcm }); assert.equal(socket.sent.length, count);
  f.session.mute(false); f.recorder.port.onmessage?.({ data: pcm }); assert.equal(socket.sent.length, count + 1);
  f.session.stop(); assert.equal(f.microphoneStops, 1); assert.equal(f.outputStops, 1); assert.equal(f.contextCloses, 1); assert.equal(socket.closed, true);
});

test.for([
  { model: "gemini-4-live", fileAccess: true, ragEnabled: true },
  { model: "gemini-4-live", fileAccess: true, ragEnabled: true, thinkingLevel: "HIGH" },
  { model: extendedModel, fileAccess: true, ragEnabled: false },
  { model: extendedModel, webSearch: "tavily", thinkingLevel: "MEDIUM" },
  { model: "gemini-4-live", webSearch: "brave" },
  { model: extendedModel, fileAccess: false, ragEnabled: true, thinkingLevel: "MEDIUM" },
  { model: extendedModel, fileAccess: true, writeAccess: true, ragEnabled: true, webSearch: "google", thinkingLevel: "HIGH" },
  { model: "gemini-3.8-live", fileAccess: true, ragEnabled: true, thinkingLevel: "HIGH" },
  { model: "gemini-3.1-flash-live-preview", fileAccess: true, ragEnabled: true, thinkingLevel: "MEDIUM" },
] satisfies Partial<LiveOptions>[])("Gemini sends matching tool setup for $model (Vault: $fileAccess, RAG: $ragEnabled)", async (access, t) => {
  const f = fixture(t, undefined, undefined, access);
  const declarations = liveToolDefinitions(access).map(declaration => ({ ...declaration }));
  assert.ok(declarations.length);
  assert.equal(declarations.some(tool => tool.name === "web_search"), access.webSearch === "tavily" || access.webSearch === "brave");
  assert.equal(declarations.some(tool => tool.name === "read_note"), !!access.fileAccess);
  assert.equal(declarations.some(tool => tool.name === "rag_search"), !!access.ragEnabled);
  await f.connect();
  const tokenSetup = JSON.parse(requestToken.mock.calls[0][1]!.body as string).bidiGenerateContentSetup;
  const socketSetup = JSON.parse(f.sockets[0].sent[0]).setup;
  assert.deepEqual(socketSetup, tokenSetup);
  const expectedLevel = access.model === extendedModel ? access.thinkingLevel ?? "LOW"
    : access.model === "gemini-4-live" ? access.thinkingLevel : undefined;
  assert.deepEqual(socketSetup.generationConfig.thinkingConfig, expectedLevel ? { thinkingLevel: expectedLevel } : undefined);
  assert.deepEqual(socketSetup.tools, [
    { functionDeclarations: expectedLevel
      ? declarations.map(tool => ({ ...tool, behavior: "NON_BLOCKING" }))
      : declarations },
    ...(access.webSearch === "google" ? [{ googleSearch: {} }] : []),
  ]);
  assert.deepEqual(liveToolDefinitions(access), declarations);
});

test("Gemini offers Google Search independently of Vault and RAG", async t => {
  const f = fixture(t, undefined, undefined, { webSearch: "google" });
  await f.connect();
  const tokenSetup = JSON.parse(requestToken.mock.calls[0][1]!.body as string).bidiGenerateContentSetup;
  const socketSetup = JSON.parse(f.sockets[0].sent[0]).setup;
  assert.deepEqual(socketSetup, tokenSetup);
  assert.deepEqual(socketSetup.tools, [{ googleSearch: {} }]);
  await f.event({ serverContent: { groundingMetadata: { searchEntryPoint: { renderedContent: "<div>Search suggestions</div>" } } } });
  assert.deepEqual(f.searchSuggestions, [["<div>Search suggestions</div>"]]);
});

test("Gemini processes all audio parts, preserves delayed user transcripts, and discards queued audio on interruption", async t => {
  const f = fixture(t); await f.connect();
  await f.event({ serverContent: { modelTurn: { parts: [{ inlineData: { data: "AAAAAA==", mimeType: "audio/pcm;rate=24000" } }, { inlineData: { data: "AAAAAA==", mimeType: "audio/pcm;rate=24000" } }] }, outputTranscription: { text: "こんにちは" }, turnComplete: true } });
  assert.equal(f.sources.length, 2); assert.ok(f.sources[1].startTime! > f.sources[0].startTime!);
  await f.event({ serverContent: { inputTranscription: { text: "やあ", finished: true } } });
  assert.deepEqual(f.transcript.map(({ role, text }) => ({ role, text })), [{ role: "user", text: "やあ" }, { role: "assistant", text: "こんにちは" }]);
  await f.event({ serverContent: { interrupted: true, inputTranscription: { text: "続けて", finished: true }, outputTranscription: { text: "はい" } } });
  assert.ok(f.sources.every(source => source.stopped)); assert.equal(f.transcript.length, 4);
});

test("cancelling pending Gemini microphone permission releases late tracks without creating a socket", async t => {
  const mic = deferred<unknown>(), f = fixture(t, mic.promise);
  const starting = f.session.start(options); for (let i = 0; i < 20 && !f.micRequests; i++) await tick();
  f.session.stop(); mic.resolve(f.stream); await starting;
  assert.equal(f.microphoneStops, 1); assert.equal(f.sockets.length, 0); assert.equal(f.states.at(-1), "idle");
});

test("a delayed final input transcript stays with its earlier partial text after the model turn ends", async t => {
  const f = fixture(t); await f.connect();
  await f.event({ serverContent: { inputTranscription: { text: "こん" } } });
  await f.event({ serverContent: { outputTranscription: { text: "やあ" }, turnComplete: true } });
  await f.event({ serverContent: { inputTranscription: { text: "にちは", finished: true } } });
  assert.deepEqual(f.transcript.map(({ role, text }) => ({ role, text })), [{ role: "user", text: "こんにちは" }, { role: "assistant", text: "やあ" }]);
});

test("Gemini separates successive exchanges when neither transcription sends a finished flag", async t => {
  const f = fixture(t); await f.connect();
  for (const [question, answer] of [["こんにちは", "こんにちは。"], ["明日の天気は？", "場所を教えてください。"], ["東京です", "東京ですね。"]]) {
    await f.event({ serverContent: { inputTranscription: { text: question.slice(0, 2) } } });
    await f.event({ serverContent: { inputTranscription: { text: question.slice(2) } } });
    await f.event({ serverContent: { outputTranscription: { text: answer.slice(0, 2) } } });
    await f.event({ serverContent: { outputTranscription: { text: answer.slice(2) } } });
    await f.event({ serverContent: { turnComplete: true } });
  }
  assert.deepEqual(f.transcript.map(({ role, text }) => ({ role, text })), [
    { role: "user", text: "こんにちは" }, { role: "assistant", text: "こんにちは。" },
    { role: "user", text: "明日の天気は？" }, { role: "assistant", text: "場所を教えてください。" },
    { role: "user", text: "東京です" }, { role: "assistant", text: "東京ですね。" },
  ]);
  assert.equal(new Set(f.transcript.map(item => item.id)).size, 6);
});

test("explicit input completion and model completion do not advance the user twice", async t => {
  const f = fixture(t); await f.connect();
  await f.event({ serverContent: { inputTranscription: { text: "一問目", finished: true } } });
  await f.event({ serverContent: { outputTranscription: { text: "一答目" }, turnComplete: true } });
  await f.event({ serverContent: { inputTranscription: { text: "二問目" } } });
  await f.event({ serverContent: { inputTranscription: { finished: true } } });
  await f.event({ serverContent: { outputTranscription: { text: "二答目" }, turnComplete: true } });
  await f.event({ serverContent: { inputTranscription: { text: "三問目" } } });
  await f.event({ serverContent: { outputTranscription: { text: "三答目" }, turnComplete: true } });
  assert.deepEqual(f.transcript.map(item => item.text), ["一問目", "一答目", "二問目", "二答目", "三問目", "三答目"]);
});

test("multiple finalized user utterances before a response retain their spoken order", async t => {
  const f = fixture(t); await f.connect();
  await f.event({ serverContent: { inputTranscription: { text: "質問です", finished: true } } });
  await f.event({ serverContent: { inputTranscription: { text: "補足です", finished: true } } });
  await f.event({ serverContent: { outputTranscription: { text: "承知しました" }, turnComplete: true } });
  assert.deepEqual(f.transcript.map(item => item.text), ["質問です", "補足です", "承知しました"]);
});

test("interrupting an unfinished Gemini response opens a new user bubble without finished flags", async t => {
  const f = fixture(t); await f.connect();
  await f.event({ serverContent: { inputTranscription: { text: "説明して" } } });
  await f.event({ serverContent: { outputTranscription: { text: "まずは" } } });
  await f.event({ serverContent: { interrupted: true, inputTranscription: { text: "やっぱり" } } });
  await f.event({ serverContent: { turnComplete: true } });
  await f.event({ serverContent: { inputTranscription: { text: "短く教えて" } } });
  await f.event({ serverContent: { outputTranscription: { text: "要点は" }, turnComplete: true } });
  await f.event({ serverContent: { inputTranscription: { text: "ありがとう" } } });
  assert.deepEqual(f.transcript.map(item => item.text), ["説明して", "まずは", "やっぱり短く教えて", "要点は", "ありがとう"]);
});

test("Extended Thinking filler turns keep one user bubble and chronological assistant responses", async t => {
  const f = fixture(t); await f.connect();
  await f.event({ serverContent: { inputTranscription: { text: "調べて" } } });
  await f.event({ serverContent: { outputTranscription: { text: "確認します" }, turnComplete: true, interactionStatus: "IN_PROGRESS" } });
  await f.event({ serverContent: { inputTranscription: { text: "ください" } } });
  await f.event({ serverContent: { outputTranscription: { text: "結果です" }, turnComplete: true, interactionStatus: "FINISHED" } });
  await f.event({ serverContent: { inputTranscription: { text: "次の質問" } } });
  await f.event({ serverContent: { outputTranscription: { text: "どうぞ" }, turnComplete: true } });
  assert.deepEqual(f.transcript.map(item => item.text), ["調べてください", "確認します", "結果です", "次の質問", "どうぞ"]);
});

test("cancelling Gemini setup closes the negotiating socket and ignores late messages", async t => {
  const f = fixture(t), starting = f.session.start(options);
  for (let i = 0; i < 20 && !f.sockets.length; i++) await tick();
  const late = f.sockets[0].onmessage;
  f.session.stop(); await starting;
  await late?.({ data: JSON.stringify({ setupComplete: {} }) }); await tick();
  assert.equal(f.sockets[0].closed, true); assert.ok(!f.states.includes("connected")); assert.equal(f.microphoneStops, 1);
});

test("Gemini token request failure releases the microphone and playback without opening a socket", async t => {
  const f = fixture(t);
  requestToken.mockRejectedValue(new Error("Token request failed"));
  await f.session.start(options);
  assert.equal(f.errors.at(-1), "Token request failed");
  assert.equal(f.micRequests, 1);
  assert.equal(f.microphoneStops, 1);
  assert.equal(f.outputStops, 1);
  assert.equal(f.contextCloses, 1);
  assert.equal(f.sockets.length, 0);
  assert.equal(f.states.at(-1), "idle");
});

test("excessive Gemini send buffering stops the microphone", async t => {
  const f = fixture(t); await f.connect();
  f.sockets[0].bufferedAmount = 1_000_001;
  f.recorder.port.onmessage?.({ data: new ArrayBuffer(1280) });
  assert.match(f.errors.at(-1)!, /too slow/); assert.equal(f.microphoneStops, 1);

});

test("Gemini transport errors stop the microphone and close the connection", async t => {
  const f = fixture(t); await f.connect(); f.sockets[0].onerror?.();
  assert.match(f.errors.at(-1)!, /connection failed/); assert.equal(f.microphoneStops, 1); assert.equal(f.sockets[0].closed, true);
});

test("Gemini worklet load failure releases the microphone and creates no socket", async t => {
  const f = fixture(t); vi.spyOn(f.context.audioWorklet, "addModule").mockRejectedValue(new Error("Could not load recorder"));
  await f.session.start(options); assert.equal(f.errors.at(-1), "Could not load recorder"); assert.equal(f.microphoneStops, 1); assert.equal(f.sockets.length, 0);
});

test("Extended Thinking receives audio during parallel Vault and RAG calls and returns each result with its call ID", async t => {
  const file = deferred<unknown>(), rag = deferred<unknown>();
  const execute = vi.fn<NonNullable<LiveCallbacks["onToolCall"]>>(async call => call.name === "rag_search" ? rag.promise : file.promise);
  const f = fixture(t, undefined, execute, { model: extendedModel, fileAccess: true, ragEnabled: true });
  await f.connect(); const sentBefore = f.sockets[0].sent.length;
  const calls = [
    { id: "file-1", name: "read_current_file", args: {} },
    { id: "rag-1", name: "rag_search", args: { query: "launch" } },
  ];
  const tool = { toolCall: { functionCalls: calls } };
  await f.event(tool); await f.event(tool);
  await f.event({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: "AAAAAA==" } }] } } });
  assert.equal(f.sources.length, 1);
  assert.deepEqual(execute.mock.calls.map(([call]) => call), calls);
  assert.equal(f.sockets[0].sent.length, sentBefore);
  rag.resolve({ content: "Launch checklist" }); await tick();
  file.resolve({ content: "Friday launch", source: "plan.md" }); await tick();
  assert.deepEqual(f.sockets[0].sent.slice(sentBefore).map(message => JSON.parse(message)), [{
    toolResponse: { functionResponses: [
      { id: "file-1", name: "read_current_file", response: { content: "Friday launch", source: "plan.md" } },
      { id: "rag-1", name: "rag_search", response: { content: "Launch checklist" } },
    ] },
  }]);
});

test.for(["tool cancellation", "session stop"] as const)("Extended Thinking drops delayed results after %s", async (action, t) => {
  const result = deferred<unknown>(); let signal: AbortSignal | undefined;
  const f = fixture(t, undefined, async (_call, currentSignal) => { signal = currentSignal; return result.promise; }, { model: extendedModel, fileAccess: true });
  await f.connect(); const before = f.sockets[0].sent.length;
  await f.event({ toolCall: { functionCalls: [{ id: "read-1", name: "read_current_file", args: {} }] } });
  if (action === "session stop") f.session.stop();
  else await f.event({ toolCallCancellation: { ids: ["read-1"] } });
  result.resolve({ content: "late text" }); await tick();
  assert.equal(signal?.aborted, true); assert.equal(f.sockets[0].sent.length, before);
});

test("Gemini's voice is held, and an interruption during the hold means it is never heard", async t => {
  const f = fixture(t, undefined, undefined, { holdSeconds: 1.5 }); await f.connect();
  const part = { inlineData: { data: "AAAAAA==", mimeType: "audio/pcm;rate=24000" } };
  await f.event({ serverContent: { modelTurn: { parts: [part, part] }, outputTranscription: { text: "Hello" } } });
  assert.equal(f.sources[0].startTime, 2.5);
  assert.ok(f.sources[1].startTime! > 2.5 && f.sources[1].startTime! < 2.51);
  assert.equal(f.transcript.at(-1)?.text, "Hello"); // her words are available while the sound waits
  await f.event({ serverContent: { interrupted: true } });
  assert.ok(f.sources[0].stopped && f.sources[1].stopped);
  await f.event({ serverContent: { modelTurn: { parts: [part] }, turnComplete: true } });
  assert.equal(f.sources[2].startTime, 2.5);
});

const said = (text: string, extra = {}) => ({ serverContent: { outputTranscription: { text }, modelTurn: { parts: [{ inlineData: { data: "AAAAAA==", mimeType: "audio/pcm;rate=24000" } }] }, ...extra } });
const redoRequests = (sent: string[]) => sent.map(body => JSON.parse(body)).filter(body => body.clientContent);

test("a word that is not allowed is thrown out before it is heard, and the redo plays", async t => {
  const f = fixture(t, undefined, undefined, { holdSeconds: 1.5, stopWords: ["banana"] }); await f.connect();
  await f.event(said("He eats a banana"));
  assert.equal(redoRequests(f.sockets[0].sent).length, 0);
  await f.event(said(" quickly."));
  assert.ok(f.sources.length === 1 && f.sources[0].stopped);
  const requests = redoRequests(f.sockets[0].sent);
  assert.equal(requests.length, 1); assert.equal(requests[0].clientContent.turnComplete, true);
  assert.match(requests[0].clientContent.turns[0].parts[0].text, /He eats a banana quickly\./);
  await f.event(said(" Leftover banana.")); // still arriving from the stopped reply
  assert.equal(f.sources.length, 1);
  await f.event({ serverContent: { interrupted: true } }); await f.event({ serverContent: { turnComplete: true } });
  await f.event(said("He eats a pear.", { generationComplete: true })); await f.event({ serverContent: { turnComplete: true } });
  assert.equal(f.sources.length, 2); assert.equal(f.sources[1].stopped, false); assert.equal(f.sources[1].startTime, 2.5);
  assert.equal(redoRequests(f.sockets[0].sent).length, 1);
  assert.equal(f.transcript.at(-1)?.text, "He eats a pear.");
});

test("a slip in her last word is caught, and the redo is not mistaken for a leftover", async t => {
  const f = fixture(t, undefined, undefined, { holdSeconds: 1.5, stopWords: ["banana"] }); await f.connect();
  await f.event(said("It is a banana")); await f.event({ serverContent: { generationComplete: true } });
  assert.equal(f.sources[0].stopped, true); assert.equal(redoRequests(f.sockets[0].sent).length, 1);
  await f.event({ serverContent: { turnComplete: true } });
  await f.event(said("It is a pear."));
  assert.equal(f.sources.length, 2); assert.equal(f.sources[1].stopped, false);
});

test("after three slips she stays quiet until the player taps Redo or talks", async t => {
  const f = fixture(t, undefined, undefined, { holdSeconds: 1.5, stopWords: ["banana"] }); await f.connect();
  const slip = async () => { await f.event(said("A banana here.")); };
  const cut = async () => { await f.event({ serverContent: { interrupted: true } }); await f.event({ serverContent: { turnComplete: true } }); };
  await slip(); await cut(); await slip(); await cut(); await slip();
  assert.equal(redoRequests(f.sockets[0].sent).length, 2);
  await f.event(said("More words.")); assert.equal(f.sources.length, 0);
  f.session.redo(); f.session.redo();
  assert.equal(redoRequests(f.sockets[0].sent).length, 3);
  await cut(); await f.event(said("A pear.")); assert.equal(f.sources.length, 1);
});

test("without a word list nothing is checked", async t => {
  const f = fixture(t); await f.connect();
  await f.event(said("A banana here.", { turnComplete: true }));
  assert.equal(f.sources.length, 1); assert.equal(redoRequests(f.sockets[0].sent).length, 0);
});

test("our own redo request never clears the strikes, even after she had finished generating", async t => {
  const f = fixture(t, undefined, undefined, { holdSeconds: 1.5, stopWords: ["banana"] }); await f.connect();
  for (let i = 0; i < 5; i++) {
    await f.event(said("It is a banana", { generationComplete: true }));
    await f.event({ serverContent: { interrupted: true } }); await f.event({ serverContent: { turnComplete: true } });
  }
  // Two redos, then stopped. The next interruption is the player talking, which starts a fresh count: two more.
  assert.equal(redoRequests(f.sockets[0].sent).length, 4);
});

test("sound from the stopped sentence that arrives after the cut is never heard", async t => {
  const f = fixture(t, undefined, undefined, { holdSeconds: 1.5, stopWords: ["banana"] }); await f.connect();
  // Her words can run ahead of her sound, so the sound that says "banana" is still on its way when she is cut.
  await f.event({ serverContent: { outputTranscription: { text: "Once a banana named" } } });
  assert.equal(redoRequests(f.sockets[0].sent).length, 1);
  await f.event({ serverContent: { interrupted: true } });
  await f.event(said(" Barnaby sat"));
  assert.equal(f.sources.length, 0);
  assert.equal(f.leftovers.length, 0);
  await f.event({ serverContent: { turnComplete: true } });
  assert.equal(f.leftovers.length, 1); assert.ok(f.leftovers[0] > 0);
  await f.event(said("Once a fellow named Barnaby sat."));
  assert.equal(f.sources.length, 1); assert.equal(f.sources[0].stopped, false);
  assert.equal(f.transcript.at(-1)?.text, "Once a fellow named Barnaby sat.");
});

test("a stopped reply that had finished generating stays silent until its turn closes", async t => {
  const f = fixture(t, undefined, undefined, { holdSeconds: 1.5, stopWords: ["banana"] }); await f.connect();
  await f.event({ serverContent: { outputTranscription: { text: "It is a banana" } } });
  await f.event({ serverContent: { generationComplete: true } });
  await f.event(said("")); assert.equal(f.sources.length, 0);
  await f.event({ serverContent: { turnComplete: true } });
  await f.event(said("It is a pear.")); assert.equal(f.sources.length, 1);
});

const spoken = (text: string, seconds: number, extra = {}) => ({ serverContent: { outputTranscription: { text }, modelTurn: { parts: [{ inlineData: { data: btoa("\0".repeat(seconds * 48000)), mimeType: "audio/pcm;rate=24000" } }] }, ...extra } });

test("a slip in a later sentence keeps the good one, and the redo follows it", async t => {
  const f = fixture(t, undefined, undefined, { holdSeconds: 1.5, stopWords: ["banana"] }); await f.connect();
  await f.event(spoken("The dog sat.", 2)); // plays 2.5 to 4.5
  f.context.currentTime = 1.5;
  await f.event(spoken(" He ate", 1)); await f.event(spoken(" a banana now.", 1));
  assert.deepEqual(f.cuts, ["pause"]);
  const kept = f.sources[0]; assert.equal(kept.stopped, false); assert.equal(kept.stopTime, undefined);
  assert.ok(f.sources[1].stopped || f.sources[1].stopTime! < 5.2);
  await f.event({ serverContent: { interrupted: true } }); await f.event({ serverContent: { turnComplete: true } });
  assert.equal(kept.stopped, false); // our own redo request does not silence her good sentence
  f.context.currentTime = 2;
  await f.event(spoken("He ate a pear.", 1));
  const redo = f.sources.at(-1)!; assert.ok(redo.startTime! >= 4.5 && redo.startTime! < 5.2);
  assert.equal(f.gaps.length, 1); assert.equal(f.gaps[0][1], "redo"); assert.ok(Math.abs(f.gaps[0][0]) < 1e-9);
  await f.event({ serverContent: { interrupted: true } }); // the player talks: everything stops
  assert.ok(kept.stopped && redo.stopped);
});

test("a slip in a sentence she has begun stops before the word and says so", async t => {
  const f = fixture(t, undefined, undefined, { holdSeconds: 1.5, stopWords: ["banana"] }); await f.connect();
  await f.event(spoken("The old dog walked down to the kitchen and found", 4)); // plays 2.5 to 6.5
  f.context.currentTime = 4;
  await f.event(spoken(" a banana there.", 1));
  assert.deepEqual(f.cuts, ["restart"]);
  assert.equal(f.sources.length, 1); assert.ok(f.sources[0].stopped || f.sources[0].stopTime! <= 6.15);
  await f.event({ serverContent: { interrupted: true } }); await f.event({ serverContent: { turnComplete: true } });
  await f.event(spoken("The old dog found a pear.", 1));
  assert.ok(f.gaps[0][0] > 1 && f.gaps[0][0] <= 1.5);
});

test("sound that arrives too slowly is reported as a gap", async t => {
  const f = fixture(t, undefined, undefined, { holdSeconds: 1.5 }); await f.connect();
  await f.event(spoken("One", 1)); f.context.currentTime = 4; await f.event(spoken(" two", 1));
  assert.deepEqual(f.gaps, [[2, "dry"]]);
});

const pcm = { serverContent: { modelTurn: { parts: [{ inlineData: { data: btoa("\0".repeat(4800)), mimeType: "audio/pcm;rate=24000" } }] } } };
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

test("standard sound keeps one microphone open with echo cancelling on, so she can be interrupted", async t => {
  const f = fixture(t); await f.connect();
  await f.event(pcm); f.sources[0].onended?.(); await f.event({ serverContent: { turnComplete: true } }); await wait(200);
  assert.equal(f.micRequests, 1); assert.equal(f.microphoneStops, 0);
  assert.deepEqual(f.getUserMedia.mock.calls[0][0], { audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }, video: false });
});

test("earbuds sound asks the phone for no voice processing and keeps the microphone open", async t => {
  const f = fixture(t, undefined, undefined, { sound: "earbuds", inputDeviceId: "wired" }); await f.connect();
  await f.event(pcm);
  assert.deepEqual(f.getUserMedia.mock.calls[0][0], { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, deviceId: { exact: "wired" } }, video: false });
  assert.equal(f.microphoneStops, 0);
});

test("the microphone closes when she talks and opens again only after her last sound", async t => {
  const f = fixture(t, undefined, undefined, { sound: "mic-closed" }); await f.connect();
  const before = f.sockets[0].sent.length;
  await f.event(pcm); await f.event(pcm);
  assert.equal(f.microphoneStops, 1);
  assert.deepEqual(f.sockets[0].sent.slice(before).map(body => JSON.parse(body)), [{ realtimeInput: { audioStreamEnd: true } }]);
  f.sources[0].onended?.(); await f.event({ serverContent: { turnComplete: true } }); await wait(200);
  assert.equal(f.micRequests, 1, "her second piece of sound is still playing");
  f.sources[1].onended?.(); await wait(200);
  assert.equal(f.micRequests, 2); assert.equal(f.microphoneStops, 1); assert.deepEqual(f.errors, []);
  await f.event(pcm);
  assert.equal(f.microphoneStops, 2);
});

test("a pause in the middle of her reply doesn't open the microphone right away", async t => {
  const f = fixture(t, undefined, undefined, { sound: "mic-closed" }); await f.connect();
  await f.event(pcm); f.sources[0].onended?.(); await wait(200);
  assert.equal(f.micRequests, 1);
  await f.event({ serverContent: { turnComplete: true } }); await wait(200);
  assert.equal(f.micRequests, 2);
});

test("muting while the microphone is closed keeps it muted when it opens again", async t => {
  const f = fixture(t, undefined, undefined, { sound: "mic-closed" }); await f.connect();
  await f.event(pcm); f.session.mute(true); f.track.enabled = true;
  f.sources[0].onended?.(); await f.event({ serverContent: { turnComplete: true } }); await wait(200);
  assert.equal(f.micRequests, 2); assert.equal(f.track.enabled, false);
});

test("ending the call while the microphone is closed never opens it again", async t => {
  const f = fixture(t, undefined, undefined, { sound: "mic-closed" }); await f.connect();
  await f.event(pcm); f.sources[0].onended?.(); await f.event({ serverContent: { turnComplete: true } });
  f.session.stop(); await wait(200);
  assert.equal(f.micRequests, 1);
});

test("a microphone that opens after she starts talking again is closed at once", async t => {
  const f = fixture(t, undefined, undefined, { sound: "mic-closed" }); await f.connect();
  const late = deferred<typeof f.stream>();
  f.getUserMedia.mockImplementationOnce(() => late.promise);
  await f.event(pcm); f.sources[0].onended?.(); await f.event({ serverContent: { turnComplete: true } }); await wait(200);
  await f.event(pcm); late.resolve(f.stream); await tick();
  assert.equal(f.microphoneStops, 2); assert.deepEqual(f.errors, []);
});

test("a word check catch still stops her and asks for a redo with the microphone closed", async t => {
  const f = fixture(t, undefined, undefined, { sound: "mic-closed", holdSeconds: 1.5, stopWords: ["banana"] }); await f.connect();
  await f.event(pcm);
  await f.event({ serverContent: { outputTranscription: { text: "A banana." } } });
  assert.equal(f.cuts.length, 1);
  assert.ok(f.sockets[0].sent.some(body => JSON.parse(body).clientContent));
  assert.equal(f.micRequests, 1);
});
