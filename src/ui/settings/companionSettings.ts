import { Notice, requestUrl, Setting } from "obsidian";
import { answered, askDoor, COMPANION_SECRETS, DOORS, keyProblem, type Line, type Post } from "src/core/companions";
import type { SettingsContext } from "./settingsContext";

const post: Post = async (url, headers, body) => {
  const { status, text } = await requestUrl({ url, method: "POST", headers, body, throw: false });
  return { status, text };
};

const HELLO: Line[] = [
  { role: "system", content: "You are a companion in a story. Answer in one short, friendly sentence." },
  { role: "user", content: "Say hello and tell me you're ready to travel." },
];

/** Boxes for the companion AIs' keys, and one button that tries every AI. Keys stay in Obsidian's keychain, never in a file. */
export function displayCompanionSettings(containerEl: HTMLElement, { plugin }: SettingsContext): void {
  const { secretStorage } = plugin.app;
  new Setting(containerEl).setName("Companion AIs").setHeading();

  for (const { id, name, start } of COMPANION_SECRETS) {
    const help = "Stays in this phone's keychain. It never goes in a note or a sync.";
    const setting = new Setting(containerEl).setName(`${name} key`).setDesc(help);
    setting.addText(text => {
      text.setPlaceholder("Paste the key here").setValue(secretStorage.getSecret(id) ?? "").onChange(value => {
        const problem = keyProblem(value, start);
        setting.setDesc(problem ?? (value.trim() ? "Saved." : help));
        if (!problem) secretStorage.setSecret(id, value.trim());
      });
      text.inputEl.type = "password";
    });
  }

  const results = containerEl.createEl("ul");
  let busy = false;
  const test = new Setting(containerEl).setName("Try every AI")
    .setDesc("Each one says hello. This only uses free turns.");
  test.addButton(button => button.setButtonText("Test the AIs").setCta().onClick(async () => {
    if (busy) return;
    busy = true;
    button.setDisabled(true);
    results.empty();
    try {
      let working = 0;
      for (const door of DOORS) {
        const row = results.createEl("li", { text: `${door.name}: asking...` });
        const result = await askDoor(door, secretStorage.getSecret(door.secretId) ?? "", HELLO, post);
        if (answered(result)) working++;
        row.setText(answered(result) ? `${door.name} works: "${result.text.slice(0, 200)}"` : `${door.name}: ${result.why}.`);
      }
      new Notice(`${working} of ${DOORS.length} AIs answered.`, 10_000);
    } finally {
      busy = false;
      button.setDisabled(false);
    }
  }));
}
