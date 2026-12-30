import { SYMBOL_PICTURES as picture } from "./symbolPictures";

/**
 * What's on the house's buttons. One artist drew them all, because Darren wants them "all from the same company" (Dec 30, 2026).
 * To change companies, run scripts/bundle-symbols.mjs with its name. A button with no picture gets the iPhone's own emoji.
 */
export const buttonSymbols = () => ({
  House: picture.house ?? "🏠",
  Table: picture.map ?? "🗺️",
  Vault: picture.lock ?? "🔐",
  Camera: picture.camera ?? "📷",
  Gear: picture.gear ?? "⚙️",
  Folder: picture.folder ?? "📁",
  Chat: picture.wave, // his pick: flat, light to deep blue
});

/** A picture comes as its own data. Anything else is an emoji or the name of a drawn icon. */
export const isPicture = (icon: string): boolean => icon.startsWith("data:image/");
