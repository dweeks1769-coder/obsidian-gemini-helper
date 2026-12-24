import type { App } from "obsidian";

const CALL_KEY = "gemini-helper-live-call-settings";

/** The call screen choices that stay the way they were left. Keys and approvals are never kept here. */
export interface LiveCallPreference {
  model?: string;
  voice?: string;
  thinkingLevel?: "LOW" | "MEDIUM" | "HIGH";
  linkChat?: boolean;
  includeContext?: boolean;
  fileAccess?: boolean;
  writeAccess?: boolean;
  webSearch?: "none" | "google" | "tavily" | "brave";
}

const oneOf = <T extends string>(value: unknown, choices: readonly T[]): T | undefined => choices.find(choice => choice === value);
const flag = (value: unknown) => typeof value === "boolean" ? value : undefined;

/** Keeps only choices that still exist, so a voice or model Google retires falls back to the first one. */
export function parseLiveCallPreference(saved: unknown, models: readonly string[], voices: readonly string[]): LiveCallPreference {
  if (!saved || typeof saved !== "object") return {};
  const value = saved as Record<string, unknown>;
  return {
    model: oneOf(value.model, models),
    voice: oneOf(value.voice, voices),
    thinkingLevel: oneOf(value.thinkingLevel, ["LOW", "MEDIUM", "HIGH"] as const),
    linkChat: flag(value.linkChat),
    includeContext: flag(value.includeContext),
    fileAccess: flag(value.fileAccess),
    writeAccess: flag(value.writeAccess),
    webSearch: oneOf(value.webSearch, ["none", "google", "tavily", "brave"] as const),
  };
}

export function getLiveCallPreference(app: App, models: readonly string[], voices: readonly string[]): LiveCallPreference {
  return parseLiveCallPreference(app.loadLocalStorage(CALL_KEY), models, voices);
}

export function setLiveCallPreference(app: App, choices: LiveCallPreference): void {
  app.saveLocalStorage(CALL_KEY, choices);
}
