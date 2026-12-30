import { SYMBOL_PICTURES as picture } from "./symbolPictures";
import { tableIcon } from "./vaultBoxes";

/**
 * What's on each of the four buttons Darren is picking for (Dec 30, 2026). To put a pick in, change that one line.
 * House: picture["house-trees" | "house-boarded" | "house-three" | "house-camp" | "house-hut" | "house-castle"]
 * Vault: he picked the plain cog with VAULT under it, and asked for a new center: picture["vault-bolt" | "vault-rings" | "vault-beams" | "vault-light"] (or "vault-word", the first one)
 * Table: picture["table-workbench" | "table-toolbox"]
 * Chat: picture["wave-flat" | "wave-3d"]
 */
export const buttonSymbols = () => ({
  House: "🏠", // not picked yet
  Vault: "🔐", // not picked yet
  Table: tableIcon(), // not picked yet
  Chat: picture["wave-flat"], // his pick: B, light to deep blue
});

/** A picture comes as its own data. Anything else is an emoji or the name of a drawn icon. */
export const isPicture = (icon: string): boolean => icon.startsWith("data:image/");
