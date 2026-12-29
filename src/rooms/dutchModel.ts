import { AnimationMixer } from "../../vendor/three/loaders/animation.js";
import { GLTFLoader } from "../../vendor/three/loaders/GLTFLoader.js";
import type { Guard } from "./roomPlan";

/** How far one full walk loop carries him, in meters, and how long it lasts. Both come from the recording. */
const STEP = { meters: 1.214, seconds: 1.2 };
const MOVES = ["idle", "look", "walk", "talk"] as const;
type Move = typeof MOVES[number];

export interface Dutch {
  /** Add this to the scene. His feet are at 0 and he's 1.83 meters tall. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  figure: any;
  /** Puts him where the guard is, in the right pose. Call it once for every picture. */
  pose: (seconds: number, guard: Guard, talking?: boolean) => void;
  close: () => void;
}

/** Turns the bytes of assets/people/dutch.glb into a man who walks, stands, looks around and talks. */
export async function loadDutch(bytes: ArrayBuffer): Promise<Dutch> {
  const { scene: figure, animations } = await new GLTFLoader().parseAsync(bytes, "");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const meshes: any[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  figure.traverse((part: any) => {
    if (!part.isMesh) return;
    part.castShadow = part.receiveShadow = true;
    // His moving arms can reach outside the box the engine worked out for him.
    part.frustumCulled = false;
    meshes.push(part);
  });
  const mixer = new AnimationMixer(figure);
  const actions = MOVES.map(name => {
    const clip = animations.find(({ name: found }) => found === name);
    if (!clip) throw new Error(`Dutch is missing his "${name}" move.`);
    const action = mixer.clipAction(clip);
    action.play();
    action.weight = name === "idle" ? 1 : 0;
    return { name, action };
  });
  let last: number | null = null;
  let stopped = 0;

  return {
    figure,
    pose(seconds, { x, z, turn, walking, stride }, talking = false) {
      const passed = last === null ? 1 : Math.min(0.1, Math.max(0, seconds - last));
      last = seconds;
      stopped = walking ? 0 : stopped + passed;
      // His stops are short, so he looks around in every one.
      const now: Move = walking ? "walk" : talking ? "talk" : stopped < 4.4 ? "look" : "idle";
      let sum = 0;
      for (const { name, action } of actions) {
        const step = passed / 0.25;
        action.weight = name === now ? Math.min(1, action.weight + step) : Math.max(0, action.weight - step);
        sum += action.weight;
        if (name === "walk") {
          // Steps follow the ground he covers, so his feet don't slide.
          if (walking) action.time = (stride / STEP.meters * STEP.seconds) % STEP.seconds;
        } else if (name === "look") action.time = Math.min(stopped, 4.6);
        else action.time = seconds % action.getClip().duration;
      }
      for (const { action } of actions) action.weight /= sum || 1;
      mixer.update(0);
      figure.position.set(x, 0, z);
      figure.rotation.y = turn;
    },
    close() {
      mixer.stopAllAction();
      mixer.uncacheRoot(figure);
      for (const { geometry, material, skeleton } of meshes) {
        geometry.dispose();
        material.map?.dispose();
        material.normalMap?.dispose();
        material.dispose();
        skeleton?.dispose();
      }
      figure.removeFromParent();
    },
  };
}
