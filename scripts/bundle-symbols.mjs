// Writes the button pictures into a source file, because only main.js, manifest.json and styles.css reach the phone.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const folder = new URL("../assets/symbols/", import.meta.url);
const names = readdirSync(folder).filter(name => name.endsWith(".png")).sort();
const lines = names.map(name => `  "${name.slice(0, -4)}": "data:image/png;base64,${readFileSync(new URL(name, folder)).toString("base64")}",`);
writeFileSync(new URL("../src/ui/symbolPictures.ts", import.meta.url), `// Made by scripts/bundle-symbols.mjs from assets/symbols. Don't edit it by hand.
// house-* and table-toolbox: Microsoft Fluent Emoji, Copyright (c) Microsoft Corporation, MIT License. The full text is in assets/symbols.
export const SYMBOL_PICTURES = {
${lines.join("\n")}
} as const;
`);
