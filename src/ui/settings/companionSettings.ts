import { normalizePath, Notice, requestUrl, Setting, TFile, type App, type ButtonComponent } from "obsidian";
import { claudeFolder } from "../phoneMap";
import { answered, askDoor, COMPANION_SECRETS, DOORS, keyInBox, keyProblem, savedWords, type Line, type Post } from "src/core/companions";
import type { SettingsContext } from "./settingsContext";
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
    const inBox = () => secretStorage.getSecret(id) ?? "";
    const setting = new Setting(containerEl).setName(`${name} key`);
    let remove: ButtonComponent | undefined;
    /** What's in here now, then what the last tap did, with a time that changes on every tap. */
    const show = (said = "") => {
      const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
      setting.setDesc(keyInBox(inBox()));
      if (said) setting.descEl.createDiv({ text: `${said} (${time})` });
      setting.descEl.createDiv({ text: "Stays in this phone's keychain. It never goes in a note or a sync." });
      remove?.buttonEl.toggle(!!inBox());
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

    // The first tap asks, the second deletes, so a stray finger can't lose a key.
    let sure = 0;
    setting.addButton(button => {
      remove = button;
      const calm = () => { window.clearTimeout(sure); sure = 0; button.setButtonText("✕"); };
      button.setButtonText("✕").onClick(() => {
        if (!sure) {
          button.setButtonText("✕ Tap again to delete");
          sure = window.setTimeout(calm, 6000);
          return;
        }
        calm();
        const problem = store("");
        tell(!problem, problem ?? `${name} key deleted`);
      });
      button.buttonEl.setAttribute("aria-label", `Delete the ${name} key`);
    });

    // On an iPhone, Paste in a hidden box can do nothing at all. This reads the copied key straight from the phone.
    let reading = false;
    setting.addButton(button => button.setButtonText("Paste key").setCta().onClick(async () => {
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
        else tell(false, `Nothing came through. Copy the key again, or use the box below. For Claude: ${copied ? copied.tried.join("; ") : "the phone never answered"}`);
      } finally {
        reading = false;
        button.setButtonText("Paste key");
      }
    }));

    // A plain box, always empty, so it can be tapped and pasted into. It clears itself once the key is put away.
    new Setting(containerEl).setName(`Or paste the ${name} key here`).addText(text => {
      text.setPlaceholder("Tap, hold, Paste").onChange(async value => {
        if (!value.trim()) return;
        const problem = keyProblem(value, start);
        // Somebody typing isn't finished yet, so this waits quietly until it looks like a whole key.
        if (problem) { show(`❌ Not saved yet. ${problem}`); return; }
        text.setValue("");
        text.inputEl.blur();
        await keep(value);
      });
      text.inputEl.setAttribute("autocomplete", "off");
      text.inputEl.setAttribute("autocapitalize", "off");
      text.inputEl.setAttribute("autocorrect", "off");
      text.inputEl.setAttribute("spellcheck", "false");
    });
    show();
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
