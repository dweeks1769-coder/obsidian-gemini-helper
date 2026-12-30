import { Notice, Setting, type ButtonComponent, type TextComponent } from "obsidian";
import { t } from "src/i18n";
import {
  isModelAllowedForPlan,
  getDefaultModelForPlan,
  type ApiPlan,
} from "src/types";
import { addKeyLine, eyeOnTheRight, xInTheBox } from "./keyStatus";
import { readPhone } from "./readCopied";
import type { SettingsContext } from "./settingsContext";

const ASK_MS = 6000;

export function displayApiSettings(containerEl: HTMLElement, ctx: SettingsContext): void {
  const { plugin, display } = ctx;
  const apiPlan = plugin.settings.apiPlan;

  new Setting(containerEl).setName(t("settings.api")).setHeading();

  // Google API Key
  const apiKeySetting = new Setting(containerEl)
    .setName(t("settings.googleApiKey"))
    .setDesc(t("settings.googleApiKey.desc"));

  const drawKeyLine = addKeyLine(plugin.app, apiKeySetting.descEl, "gemini-helper-google-api-key", () => plugin.settings.googleApiKey);

  let paste: ButtonComponent | undefined;
  let remove: HTMLElement | undefined;
  let box: TextComponent | undefined;
  const show = () => {
    const { googleApiKey } = plugin.settings;
    drawKeyLine();
    remove?.setCssStyles({ display: googleApiKey ? "flex" : "none" });
    paste?.buttonEl.toggle(!googleApiKey);
  };
  const keep = async (value: string) => {
    plugin.settings.googleApiKey = value.trim();
    plugin.settings.googleApiKeyConfigured = !!plugin.settings.googleApiKey;
    show();
    await plugin.saveSettings();
  };
  // Gemini's voice needs this key, so its X asks first. The others can be lost without the calls going quiet.
  let asked = -Infinity;
  const erase = () => {
    if (Date.now() - asked > ASK_MS) {
      asked = Date.now();
      new Notice("Erase the Google key? Gemini's voice needs it. To erase it, tap the X again.", ASK_MS);
      return;
    }
    asked = -Infinity;
    box?.setValue("");
    keep("").then(() => { new Notice("✅ Google key erased. To put one back, copy it and tap Paste."); }, failed);
  };
  const failed = (error: unknown) => { new Notice(`❌ That didn't save: ${error instanceof Error ? error.message : String(error)}`, 10_000); };

  apiKeySetting.addText((text) => {
    box = text;
    text
      .setPlaceholder(t("settings.googleApiKey.placeholder"))
      .setValue(plugin.settings.googleApiKey)
      .onChange((value) => { keep(value).catch(failed); });
    text.inputEl.type = "password";
    ({ remove } = xInTheBox(text.inputEl, "Google", erase));
  });

  apiKeySetting.addExtraButton((btn) => {
    btn
      .setIcon("eye")
      .setTooltip(t("settings.showOrHideApiKey"))
      .onClick(() => {
        if (!box) return;
        const hidden = box.inputEl.type === "password";
        box.inputEl.type = hidden ? "text" : "password";
        btn.setIcon(hidden ? "eye-off" : "eye");
      });
  });
  const googleBox = apiKeySetting.controlEl.querySelector<HTMLElement>(".gemini-helper-key-box");
  if (googleBox) eyeOnTheRight(apiKeySetting.controlEl, googleBox);

  apiKeySetting.addButton((button) => {
    paste = button;
    let reading = false;
    button.setButtonText("Paste").setCta().onClick(async () => {
      if (reading) return;
      reading = true;
      button.setButtonText("Pasting...");
      try {
        const copied = (await readPhone(button.buttonEl.ownerDocument))?.text ?? "";
        if (copied.length < 30 || /\s/.test(copied)) new Notice(copied ? "❌ That doesn't look like a whole key. Copy it again." : "❌ Nothing came through. Copy the key again, then tap Paste.", 10_000);
        else {
          box?.setValue(copied);
          await keep(copied);
          new Notice("✅ Google key saved.");
        }
      } catch (error) { failed(error); } finally {
        reading = false;
        button.setButtonText("Paste");
      }
    });
  });
  show();

  new Setting(containerEl)
    .setName(t("settings.apiPlan"))
    .setDesc(t("settings.apiPlan.desc"))
    .addDropdown((dropdown) => {
      dropdown.addOption("paid", t("settings.apiPlan.paid"));
      dropdown.addOption("free", t("settings.apiPlan.free"));
      dropdown.setValue(apiPlan);
      dropdown.onChange((value) => {
        void (async () => {
          plugin.settings.apiPlan = value as ApiPlan;
          await plugin.saveSettings();
          const plan = plugin.settings.apiPlan;
          const selectedModel = plugin.getSelectedModel();
          if (!isModelAllowedForPlan(plan, selectedModel)) {
            await plugin.selectModel(getDefaultModelForPlan(plan));
          }
          display();
        })();
      });
    });
}
