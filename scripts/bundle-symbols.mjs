// Writes the button pictures into a source file, because only main.js, manifest.json and styles.css reach the phone.
//   node scripts/bundle-symbols.mjs shaded realsteel black round blackround hexplate gunmetal blued amber
// The first one is what a phone starts with. The folder assets/symbols/sets has them all: google, iphone, line, md, ms3d, msflat, om, ph, real, realsteel, shaded, soft, tw.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const sets = {
  iphone: ["iPhone style", "Our own, in the style of iPhone app symbols."],
  real: ["Real 3D, in color", "Our own, made in 3D."],
  realsteel: ["Real 3D, steel", "Our own, made in 3D."],
  shaded: ["Shaded steel", "Our own."],
  black: ["Black with steel", "Our own."],
  round: ["Round, metal rim", "Our own."],
  blackround: ["Black, round steel rim", "Our own."],
  hexplate: ["Steel plate with bolts", "Our own."],
  gunmetal: ["Gunmetal", "Our own."],
  blued: ["Blued steel", "Our own."],
  amber: ["Steel, amber light", "Our own."],
};
const picked = process.argv.slice(2);
if (!picked.length || picked.some(id => !sets[id])) throw new Error(`Give one or more of: ${Object.keys(sets).join(", ")}. A set from outside needs its credit added here first.`);
const folder = new URL("../assets/symbols/", import.meta.url);
const data = path => `data:image/png;base64,${readFileSync(new URL(path, folder)).toString("base64")}`;
const names = { House: "house", Table: "map", Vault: "lock", Camera: "camera", Gear: "gear", Folder: "folder", Chat: "wave" };
const block = id => `  {
    id: "${id}", name: "${sets[id][0]}", // ${sets[id][1]}
    pictures: {
${Object.entries(names).map(([key, name]) => {
  const own = `sets/${id}-${name}.png`;
  if (!existsSync(new URL(own, folder)) && name !== "wave") throw new Error(`${own} is missing`);
  return `      ${key}: "${data(existsSync(new URL(own, folder)) ? own : "wave-flat.png")}",`;
}).join("\n")}
    },
  },`;
writeFileSync(new URL("../src/ui/symbolPictures.ts", import.meta.url), `// Made by scripts/bundle-symbols.mjs from assets/symbols. Don't edit it by hand.
import type { SymbolSet } from "./buttonSymbols";

export const SYMBOL_SETS: SymbolSet[] = [
${picked.map(block).join("\n")}
];

/** His own waveform, light to deep blue, for the sets that have no Chat picture. */
export const WAVE = "${data("wave-flat.png")}";
`);
