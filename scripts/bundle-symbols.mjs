// Writes one company's button pictures into a source file, because only main.js, manifest.json and styles.css reach the phone.
//   node scripts/bundle-symbols.mjs ms3d        ms3d, msflat, google, tw, om, ph, md, soft, line, real, realsteel, shaded or iphone. "apple" puts in none, so the iPhone draws its own.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const credits = {
  apple: "The iPhone draws these itself.",
  ms3d: "Microsoft Fluent Emoji, Copyright (c) Microsoft Corporation, MIT License. The full text is in assets/symbols.",
  msflat: "Microsoft Fluent Emoji, Copyright (c) Microsoft Corporation, MIT License. The full text is in assets/symbols.",
  google: "Noto Color Emoji by Google, SIL Open Font License 1.1.",
  tw: "Twemoji, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/",
  om: "OpenMoji, CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/",
  real: "Our own, made in 3D.",
  realsteel: "Our own, made in 3D.",
  shaded: "Our own.",
  iphone: "Our own, in the style of iPhone app symbols.",
  ph: "Phosphor Icons, MIT License.",
  md: "Material Symbols by Google, Apache License 2.0.",
  soft: "Lucide, ISC License, with a soft fill added. The table and the vault are our own, in the same style.",
  line: "Lucide, ISC License. The table and the vault are our own, in the same style.",
};
const set = process.argv[2];
if (!credits[set]) throw new Error(`Pick one of: ${Object.keys(credits).join(", ")}`);
const folder = new URL("../assets/symbols/", import.meta.url);
const data = path => `data:image/png;base64,${readFileSync(new URL(path, folder)).toString("base64")}`;
const pictures = ["house", "map", "lock", "camera", "gear", "folder"].filter(name => set !== "apple" && existsSync(new URL(`sets/${set}-${name}.png`, folder)))
  .map(name => `  ${name}: "${data(`sets/${set}-${name}.png`)}",`);
writeFileSync(new URL("../src/ui/symbolPictures.ts", import.meta.url), `// Made by scripts/bundle-symbols.mjs from assets/symbols. Don't edit it by hand.
// Set: ${set}. ${credits[set]}
export const SYMBOL_PICTURES: Partial<Record<"house" | "map" | "lock" | "camera" | "gear" | "folder", string>> & { wave: string } = {
${pictures.map(line => `${line}\n`).join("")}  wave: "${data(existsSync(new URL(`sets/${set}-wave.png`, folder)) ? `sets/${set}-wave.png` : "wave-flat.png")}",
};
`);
