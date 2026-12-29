import { normalizePath, requestUrl, type Plugin } from "obsidian";
import { fingerprint } from "./people";

/** One save of our own GitHub that holds these files, so they can't change underneath us. */
const SAVE = "f3b8736610f8fb2bbcddd6120780874980538108";
const DUTCH_SAVE = "9d39826fe283b32552dfa03a247b965705e2b234";

interface PinnedFile { file: string; sha256: string; save?: string }

/** All the men have the same bones, and so do all the women, so each group shares one file of moves. */
const MOVE_FILES: Record<"men" | "women", PinnedFile> = {
  men: { file: "moves-men.glb", sha256: "864779742cc7c8410ece3905d9e6eb5783a129a8cb2a6345dfc488b72de02d60" },
  women: { file: "moves-women.glb", sha256: "973427f0b5637431b3509bee4a032464128305adc70b1e2b4725d631b2efc4cc" },
};

export interface Person extends PinnedFile { name: string; moves: "men" | "women" }

export const PEOPLE: Person[] = [
  { name: "Dutch", moves: "men", file: "dutch.glb", save: DUTCH_SAVE, sha256: "3f209c7a247cb7491bb4037133016f028b0159bbd7d81fc4a5b1abd73821b4e1" },
  { name: "Worker", moves: "men", file: "worker.glb", sha256: "a4cb389fac711b5c89bc730d0a1d31649b8434bb1a0e2ea9fbfcc97a04fe4538" },
  { name: "Medic", moves: "women", file: "medic.glb", sha256: "c67aeef05e7265ed9c3774d21ed38608aa44f4cf45e8e2b4b91e324149037190" },
  { name: "Soldier", moves: "men", file: "soldier.glb", sha256: "836508a75c178b9206ebfa7426a07a43d829500cad52af1b176088ac5c94042e" },
  { name: "Older man", moves: "men", file: "older-man.glb", sha256: "d31b5c8adee18186a383401f45c35d75107c69bc2fdba35f61ee3ab329ee0294" },
  { name: "Woman", moves: "women", file: "woman.glb", sha256: "9ff3a4dc06e5c00711d10071c06a6a1847aff495d3612ed40f669e8a9634072f" },
];

/** A file from the phone, or from GitHub the first time it's needed. */
async function pinned({ app, manifest }: Plugin, { file, sha256, save = SAVE }: PinnedFile): Promise<ArrayBuffer> {
  const { adapter } = app.vault;
  const folder = normalizePath(`${manifest.dir ?? `${app.vault.configDir}/plugins/${manifest.id}`}/people`);
  const path = `${folder}/${file}`;
  if (await adapter.exists(path)) {
    const saved = await adapter.readBinary(path);
    if (await fingerprint(saved) === sha256) return saved;
  }
  const url = `https://raw.githubusercontent.com/dweeks1769-coder/obsidian-gemini-helper/${save}/assets/people/${file}`;
  const bytes = (await requestUrl({ url })).arrayBuffer;
  if (await fingerprint(bytes) !== sha256) throw new Error(`${file} didn't arrive whole.`);
  if (!await adapter.exists(folder)) await adapter.mkdir(folder);
  await adapter.writeBinary(path, bytes);
  return bytes;
}

/** Everything needed to show one person: the body and the moves. */
export async function personFiles(plugin: Plugin, person: Person): Promise<{ body: ArrayBuffer; moves: ArrayBuffer }> {
  const [body, moves] = await Promise.all([pinned(plugin, person), pinned(plugin, MOVE_FILES[person.moves])]);
  return { body, moves };
}
