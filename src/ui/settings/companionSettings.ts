import { normalizePath, Notice, requestUrl, Setting, TFile, type App, type ButtonComponent } from "obsidian";
import { claudeFolder } from "../phoneMap";
import { answered, askDoor, COMPANION_SECRETS, DOORS, keyProblem, type Line, type Post } from "src/core/companions";
import type { SettingsContext } from "./settingsContext";
import { readCopied } from "./readCopied";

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

/** So nobody has to wonder whether a tap did anything: the button itself answers, with a time that changes on every tap. */
function tell(button: ButtonComponent, setting: Setting, good: boolean, words: string): void {
  const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
  button.setButtonText(good ? "✅ Saved" : "❌ Not saved");
  setting.descEl.createDiv({ text: `${good ? "✅" : "❌"} ${words} (${time})` });
  new Notice(`${good ? "✅" : "❌"} ${words}.`, 8000);
  window.setTimeout(() => { button.setButtonText("Paste key"); }, 6000);
}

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
  for (const door of DOORS) {
    show(door.name, `${door.name}: asking...`);
    const result = await askDoor(door, app.secretStorage.getSecret(door.secretId) ?? "", HELLO, post);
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
  new Setting(containerEl).setName("Companion AIs").setHeading();

  // Set up below, once its button exists. A saved key goes straight on to the test.
  let runTest = async () => { /* no button yet */ };
  for (const { id, name, start } of COMPANION_SECRETS) {
    const help = "Stays in this phone's keychain. It never goes in a note or a sync.";
    // The dots in the box are easy to miss, so say plainly whether a key is in there.
    const status = () => secretStorage.getSecret(id) ? "A key is saved." : "No key yet.";
    const setting = new Setting(containerEl).setName(`${name} key`).setDesc(`${status()} ${help}`);
    /** Saves a good key and reads it back, or says what's wrong. */
    const keep = (value: string): boolean => {
      let problem = keyProblem(value, start);
      if (!problem) {
        try {
          secretStorage.setSecret(id, value.trim());
          if ((secretStorage.getSecret(id) ?? "") !== value.trim()) problem = "The phone's keychain didn't keep the key. Tell Claude.";
        } catch (error) {
          problem = `The phone's keychain wouldn't take the key: ${error instanceof Error ? error.message : String(error)}. Tell Claude.`;
        }
      }
      setting.setDesc(problem ?? `${status()} ${help}`);
      return !problem;
    };
    let box: HTMLInputElement | undefined;
    setting.addText(text => {
      text.setPlaceholder("Paste the key here").setValue(secretStorage.getSecret(id) ?? "").onChange(keep);
      text.inputEl.type = "password";
      box = text.inputEl;
    });
    // On an iPhone, Paste in a hidden box can do nothing at all. This reads the copied key straight from the phone.
    setting.addButton(button => button.setButtonText("Paste key").onClick(async () => {
      const { text, tried } = await readCopied([
        ["phone", () => phoneClipboard()],
        ["page", () => button.buttonEl.ownerDocument.defaultView?.navigator.clipboard?.readText()],
        ["app", () => window.navigator.clipboard?.readText()],
      ]);
      if (text) {
        const saved = keep(text);
        if (saved && box) box.value = text;
        tell(button, setting, saved, saved ? `Your ${name} key is saved` : `That ${name} key didn't save`);
        if (saved) await runTest();
      } else {
        setting.setDesc(`The key didn't come through. Copy it again in Passwords, then tap Paste key. For Claude: ${tried.join("; ")}`);
        tell(button, setting, false, `No ${name} key came through`);
      }
    }));
  }

  const results = containerEl.createEl("ul");
  let busy = false;
  const test = new Setting(containerEl).setName("Try every AI")
    .setDesc("Each one says hello. This only uses free turns.");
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
      busy = false;
      button.setDisabled(false).setButtonText("Test the AIs");
    }
    };
    button.onClick(() => runTest());
  });
}
