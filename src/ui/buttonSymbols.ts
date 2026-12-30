import { SYMBOL_SETS, WAVE } from "./symbolPictures";

/** The buttons that get a picture. The three lines stay as they are. */
export type ButtonName = "House" | "Table" | "Vault" | "Camera" | "Gear" | "Folder" | "Chat";
export interface SymbolSet { id: string; name: string; pictures: Record<ButtonName, string> }

/**
 * Every set he can flip to, in this plugin's settings ("To be able to change on the fly", Darren, Dec 30, 2026).
 * The first one is where a phone starts: "I didn't mean D. I meant C and B." C is shaded steel, and B is real 3D steel.
 */
export const ALL_SETS: SymbolSet[] = [
  ...SYMBOL_SETS,
  { id: "emoji", name: "Emojis", pictures: { House: "🏠", Table: "🗺️", Vault: "🔐", Camera: "📷", Gear: "⚙️", Folder: "📁", Chat: WAVE } },
];

/** A set that's gone, or none picked yet, means the first one. */
export const findSet = (id: unknown): SymbolSet => ALL_SETS.find(set => set.id === id) ?? ALL_SETS[0];

/** "Gear, Settings" is the Gear. */
export const buttonName = (label: string): ButtonName | undefined => {
  const name = label.split(",")[0];
  return name in ALL_SETS[0].pictures ? name as ButtonName : undefined;
};

/** A picture comes as its own data. Anything else is an emoji or the name of a drawn icon. */
export const isPicture = (icon: string): boolean => icon.startsWith("data:image/");
