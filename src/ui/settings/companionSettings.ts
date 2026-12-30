import { normalizePath, Notice, requestUrl, Setting, TFile, type App, type ButtonComponent, type TextComponent } from "obsidian";
import { claudeFolder } from "../phoneMap";
import { t } from "src/i18n";
import { answered, askDoor, COMPANION_SECRETS, DOORS, explain, keyProblem, savedWords, type Line, type Post } from "src/core/companions";
import type { SettingsContext } from "./settingsContext";
import { judge, type Health } from "src/core/keyHealth";
import { addKeyLine, eyeOnTheRight, refreshKeyLines, saveHealth } from "./keyStatus";
import { readCopied, withLimit } from "./readCopied";

const post: Post = async (url, headers, body) => {
  const { status, text } = await requestUrl({ url, method: "POST", headers, body, throw: false });
  return { status, text };
};

/** Obsidian's phone app is built on Capacitor, whose own clipboard works where the web page's is refused. */
async function phoneClipboard(): Promise<string | undefined> {
  const { Capacitor } = window as unknown as { Capacitor?: { Plugins?: { Clipboard?: { read?: () => Promise<{ value?: string }> } } } };
  return (await Capacitor?.Plugins?.Clipboard?.read?.())?.value;
}

const HELLO: Line[] = [
  { role: "system", content: "You are a companion in a story. Answer in one short, friendly sentence." },
  { role: "user", content: "Say hello and tell me you're ready to travel." },
];

const TEST_LOG = "Workspace/AI Tests.md";
export const GOOGLE_KEY_ID = "gemini-helper-google-api-key";
const shortTime = () => new Date().toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Asks Google for its list of models, which is free and uses no turns. Google says 400 when a key is wrong. */
async function checkGoogle(key: string): Promise<{ health: Health; words: string }> {
  let status: number | undefined, why = "the phone couldn't reach it";
  try {
    const reply = await requestUrl({ url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", headers: { "x-goog-api-key": key }, throw: false });
    status = reply.status === 400 && /API_KEY_INVALID|API key not valid/i.test(reply.text) ? 401 : reply.status;
    if (status !== 200) why = explain(status);
  } catch { /* no signal */ }
  return { health: judge(key, status, why, shortTime()), words: status === 200 ? "works" : why };
}

/** Long enough to read and answer the iPhone's own question about pasting. */
const PASTE_WAIT_MS = 30_000;

/** Claude reads this, so nobody has to show the screen after a test. It never holds a key. */
async function logTest(app: App, lines: string[]): Promise<void> {
  const path = normalizePath(`${claudeFolder(app)}/${TEST_LOG}`);
  const text = `# AI TESTS\n\n**${new Date().toLocaleString()}**\n\n${lines.map(line => `- ${line}`).join("\n")}\n`;
  const file = app.vault.getAbstractFileByPath(path);
  if (file instanceof TFile) await app.vault.modify(file, text);
  else await app.vault.create(path, text);
}

/** Asks every AI to say hello, leaves the results for Claude, and gives back the names that answered. */
async function testDoors(app: App, show: (name: string, words: string) => void): Promise<string[]> {
  const working: string[] = [];
  const lines: string[] = [];
  const google = (app.secretStorage.getSecret(GOOGLE_KEY_ID) ?? "").trim();
  if (google) {
    show("Gemini", "Gemini: asking...");
    const { health, words } = await checkGoogle(google);
    saveHealth(app, GOOGLE_KEY_ID, health);
    if (health.state === "works") working.push("Gemini");
    show("Gemini", health.state === "works" ? "Gemini works: the Google key is good." : `Gemini: ${words}.`);
    lines.push(`Gemini: ${words}`);
  }
  const judged = new Set<string>();
  for (const door of DOORS) {
    show(door.name, `${door.name}: asking...`);
    const key = app.secretStorage.getSecret(door.secretId) ?? "";
    const result = await askDoor(door, key, HELLO, post);
    // Two AIs can share a key. The first one to use it speaks for it.
    if (key.trim() && !judged.has(door.secretId)) {
      judged.add(door.secretId);
      saveHealth(app, door.secretId, answered(result) ? judge(key, 200, "", shortTime()) : judge(key, result.status, result.why, shortTime()));
    }
    if (answered(result)) working.push(door.name);
    show(door.name, answered(result) ? `${door.name} works: "${result.text.slice(0, 200)}"` : `${door.name}: ${result.why}.`);
    lines.push(answered(result) ? `${door.name}: works` : `${door.name}: ${result.why}`);
  }
  await logTest(app, lines).catch((error: unknown) => { console.error("Couldn't write the AI test", error); });
  return working;
}

/** Runs the test once with no tap, when a key is saved and Claude has never seen a result. */
export async function testOnce(app: App): Promise<void> {
  if (app.vault.getAbstractFileByPath(normalizePath(`${claudeFolder(app)}/${TEST_LOG}`))) return;
  if (!COMPANION_SECRETS.some(({ id }) => app.secretStorage.getSecret(id))) return;
  await testDoors(app, () => { /* nobody is looking */ });
}

/** Boxes for the companion AIs' keys, and one button that tries every AI. Keys stay in Obsidian's keychain, never in a file. */
export function displayCompanionSettings(containerEl: HTMLElement, { plugin }: SettingsContext): void {
  const { secretStorage } = plugin.app;
  new Setting(containerEl).setName("Companion AIs").setHeading()
    .setDesc("Keys stay in this phone's keychain. They never go in a note or a sync.");

  // Set up below, once its button exists. A saved key goes straight on to the test.
  let runTest = async () => { /* no button yet */ };
  for (const { id, name, start } of COMPANION_SECRETS) {
    const inBox = () => secretStorage.getSecret(id) ?? "";
    const setting = new Setting(containerEl).setName(`${name} key`);
    let remove: HTMLElement | undefined;
    let paste: ButtonComponent | undefined;
    let box: TextComponent | undefined;
    /** What's in here now, then what the last tap did, with a time that changes on every tap. */
    const show = (said = "") => {
      const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
      setting.setDesc("");
      addKeyLine(plugin.app, setting.descEl, id, inBox);
      if (said) setting.descEl.createDiv({ text: `${said} (${time})` });
      const key = inBox();
      if (box) box.setValue(key);
      remove?.setCssStyles({ display: key ? "flex" : "none" });
      paste?.buttonEl.toggle(!key);
    };
    const tell = (good: boolean, words: string) => {
      show(`${good ? "✅" : "❌"} ${words}.`);
      new Notice(`${good ? "✅" : "❌"} ${words}.`, 8000);
    };
    /** Puts a key away, or empties the box, then reads it back to be sure. Gives back what went wrong. */
    const store = (value: string): string | undefined => {
      try {
        secretStorage.setSecret(id, value);
        return inBox() === value ? undefined : "The phone's keychain didn't keep the change. Tell Claude";
      } catch (error) {
        return `The phone's keychain said no: ${error instanceof Error ? error.message : String(error)}. Tell Claude`;
      }
    };
    /** A bad key never pushes out the one that's already there. */
    const keep = async (value: string): Promise<boolean> => {
      const before = inBox();
      const problem = keyProblem(value, start) ?? store(value.trim());
      if (problem) {
        tell(false, `Not saved. ${problem.replace(/\.$/, "")}`);
        return false;
      }
      tell(true, savedWords(name, before, value));
      await runTest();
      return true;
    };

    // The same box as the Google key above: dots, with an eye under it. Darren wants every key box to look alike (Dec 29, 2026).
    setting.addText(text => {
      box = text;
      text.setPlaceholder("Empty").onChange(async value => {
        const typed = value.trim();
        if (typed === inBox()) return;
        const problem = typed ? keyProblem(typed, start) : undefined;
        if (!typed) erase();
        // Somebody typing isn't finished yet, so this only speaks up, and the old key stays until a whole one is in.
        else if (problem) setting.setDesc(`❌ Not saved yet. ${problem}`);
        else { text.inputEl.blur(); await keep(typed); }
      });
      text.inputEl.type = "password";
      text.inputEl.setAttribute("autocomplete", "off");
      // The X sits inside the box at its right end, the way other apps do it.
      // Set right here instead of in the stylesheet: Obsidian's rules for phones reach into settings, and they stretched it over the key.
      const holder = createDiv({ cls: "gemini-helper-key-box" });
      holder.setCssStyles({ position: "relative", display: "block" });
      text.inputEl.replaceWith(holder);
      holder.append(text.inputEl);
      text.inputEl.setCssStyles({ width: "100%", maxWidth: "100%", margin: "0", paddingRight: "44px" });
      // Not a real button, so no button style can stretch it, fill it in or push it out of the box.
      remove = holder.createSpan({ text: "✕", attr: { role: "button", tabindex: "0", "aria-label": `Erase the ${name} key` } });
      remove.setCssStyles({
        position: "absolute", top: "0", right: "0", bottom: "0", zIndex: "2", width: "42px", display: "flex", alignItems: "center", justifyContent: "center",
        color: "var(--text-normal)", fontSize: "17px", lineHeight: "1", cursor: "pointer",
      });
      remove.addEventListener("click", () => { erase(); });
      remove.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); erase(); } });
    });
    const erase = () => {
      const problem = store("");
      tell(!problem, problem ?? `${name} key erased`);
    };
    setting.addExtraButton(button => button.setIcon("eye").setTooltip(t("settings.showOrHideApiKey")).onClick(() => {
      if (!box) return;
      const hidden = box.inputEl.type === "password";
      box.inputEl.type = hidden ? "text" : "password";
      button.setIcon(hidden ? "eye-off" : "eye");
    }));
    const keyBox = setting.controlEl.querySelector<HTMLElement>(".gemini-helper-key-box");
    if (keyBox) eyeOnTheRight(setting.controlEl, keyBox);

    // On an iPhone, Paste in a hidden box can do nothing at all. This reads the copied key straight from the phone.
    let reading = false;
    setting.addButton(button => {
      paste = button;
      button.setButtonText("Paste").setCta().onClick(async () => {
      if (reading) return;
      reading = true;
      button.setButtonText("Pasting...");
      show("⏳ Asking the phone for what you copied. If it asks, tap Allow Paste.");
      try {
        const copied = await withLimit(readCopied([
          ["phone", () => phoneClipboard()],
          ["page", () => button.buttonEl.ownerDocument.defaultView?.navigator.clipboard?.readText()],
          ["app", () => window.navigator.clipboard?.readText()],
        ]), PASTE_WAIT_MS);
        if (copied?.text) await keep(copied.text);
        else tell(false, `Nothing came through. Copy the key again, or press and hold the box and paste. For Claude: ${copied ? copied.tried.join("; ") : "the phone never answered"}`);
      } finally {
        reading = false;
        button.setButtonText("Paste");
      }
      });
    });

    show();
  }

  const results = containerEl.createEl("ul");
  let busy = false;
  const test = new Setting(containerEl).setName("Try every AI")
    .setDesc("Each one says hello, and every key gets a fresh check mark. This only uses free turns.");
  test.addButton(button => {
    button.setButtonText("Test the AIs").setCta();
    runTest = async () => {
    if (busy) return;
    busy = true;
    button.setDisabled(true);
    results.empty();
    button.setButtonText("Testing...");
    results.scrollIntoView({ block: "center" });
    try {
      const rows = new Map<string, HTMLElement>();
      const working = await testDoors(plugin.app, (name, words) => {
        const row = rows.get(name) ?? results.createEl("li");
        rows.set(name, row);
        row.setText(words);
      });
      new Notice(working.length ? `These AIs answered: ${working.join(", ")}.` : "None of the AIs answered.", 10_000);
    } finally {
      refreshKeyLines();
      busy = false;
      button.setDisabled(false).setButtonText("Test the AIs");
    }
    };
    button.onClick(() => runTest());
  });
}
