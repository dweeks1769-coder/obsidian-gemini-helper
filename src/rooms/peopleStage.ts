import * as THREE from "../../vendor/three/three.module.js";
import { AnimationMixer } from "../../vendor/three/loaders/animation.js";
import { GLTFLoader } from "../../vendor/three/loaders/GLTFLoader.js";

/** The moves in assets/people/moves-men.glb and moves-women.glb, and what their buttons say. */
export const MOVES = [
  { id: "idle", label: "Stand" }, { id: "look", label: "Look" }, { id: "walk", label: "Walk" }, { id: "run", label: "Run" },
  { id: "limp", label: "Limp" }, { id: "crouch", label: "Crouch" }, { id: "sit", label: "Sit" }, { id: "talk", label: "Talk" },
  { id: "listen", label: "Listen" }, { id: "laugh", label: "Laugh" }, { id: "argue", label: "Argue" }, { id: "knock", label: "Knock" },
  { id: "left", label: "Turn left" }, { id: "right", label: "Turn right" },
] as const;
export type MoveId = typeof MOVES[number]["id"];

/** spin and tilt are in radians. close is 0 for the whole body and 1 for the face. */
export interface Look { spin: number; tilt: number; close: number; style: number; move: MoveId }
export interface PeopleStage {
  /** Swaps in another person. The one before stays until the new one is ready. */
  show: (files: { body: ArrayBuffer; moves: ArrayBuffer }) => Promise<void>;
  draw: (seconds: number, look: Look) => void;
  resize: (width: number, height: number) => void;
  close: () => string;
}

interface Playing { id: MoveId; action: { time: number; weight: number; play: () => void }; length: number; stride: number; turn: number; reach: number; since: number }
interface Shown { holder: THREE.Group; head: THREE.Mesh; playing: Playing[]; mixer: AnimationMixer; facing: number; now: MoveId; close: () => void }

const TILE = 2;
/** Measured from the sitting move: how high the seat is and how far behind the hips it reaches. */
const SEAT = { high: 0.45, z: -0.02 };

/** A plain concrete floor with a seam every meter, so it's easy to see whether feet slide. */
function floorPicture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("The phone wouldn't draw the floor.");
  pen.fillStyle = "rgb(118,108,94)";
  pen.fillRect(0, 0, 256, 256);
  let s = 7;
  const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 2600; i++) {
    pen.fillStyle = `rgba(${random() > 0.5 ? "255,240,215" : "0,0,0"},${random() * 0.2})`;
    pen.fillRect(random() * 256, random() * 256, 1 + random() * 3, 1 + random() * 3);
  }
  pen.fillStyle = "rgba(0,0,0,0.4)";
  for (const at of [0, 128]) { pen.fillRect(0, at, 256, 2); pen.fillRect(at, 0, 2, 256); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// The same four art styles as the test room.
const OVERLAY = `
uniform sampler2D shot; uniform vec2 size; uniform float style; uniform float time; varying vec2 at;
vec3 look(vec2 p) {
  vec3 c = texture2D(shot, p).rgb;
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  return pow(c, vec3(1.0 / 2.2));
}
float gray(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float speck(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
void main() {
  vec3 c = look(at);
  float edgeDark = smoothstep(0.95, 0.25, distance(at, vec2(0.5)));
  if (style < 0.5) {
    c = mix(vec3(gray(c)), c, 0.8) * vec3(1.05, 1.0, 0.9);
    c += (speck(at * size) - 0.5) * 0.045;
    c *= mix(0.45, 1.0, edgeDark);
  } else if (style < 1.5) {
    float g = pow(gray(c), 0.8) * 1.5 * (0.82 + 0.18 * sin(at.y * size.y * 1.6));
    c = vec3(0.12, 1.0, 0.35) * g * mix(0.5, 1.0, edgeDark);
  } else if (style < 2.5) {
    vec2 px = 1.4 / size;
    float gx = gray(look(at + vec2(px.x, 0.0))) - gray(look(at - vec2(px.x, 0.0)));
    float gy = gray(look(at + vec2(0.0, px.y))) - gray(look(at - vec2(0.0, px.y)));
    float g = max(gray(c), 0.001);
    float bands = (floor(sqrt(g) * 6.0) + 0.7) / 6.0;
    c = mix(vec3(gray(c)), c, 1.5) / g * bands * bands * 1.35;
    c *= 1.0 - smoothstep(0.05, 0.16, length(vec2(gx, gy)));
  } else {
    float g = gray(c) * 1.25;
    c = vec3(g * 1.08, g * 0.9, g * 0.68) + 0.035;
    c += (speck(at * size) - 0.5) * 0.08;
    c *= mix(0.3, 1.0, edgeDark);
  }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

function wipe(root: THREE.Group): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  root.traverse(({ geometry, material, skeleton }: any) => {
    geometry?.dispose();
    skeleton?.dispose();
    for (const paint of [material].flat()) {
      if (!paint) continue;
      for (const picture of [paint.map, paint.normalMap]) {
        picture?.dispose();
        picture?.image?.close?.();
      }
      paint.dispose();
    }
  });
  root.removeFromParent();
}

/** A small stage with one person on it. Everything it makes is thrown away in close(). */
export function openPeopleStage(canvas: HTMLCanvasElement): PeopleStage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a241d);
  scene.fog = new THREE.Fog(0x2a241d, 6, 14);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 40);

  const picture = floorPicture();
  picture.repeat.set(30 / TILE, 30 / TILE);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ map: picture, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  scene.add(new THREE.HemisphereLight(0xf2e3c8, 0x5a4a3a, 2.6));
  const lamp = new THREE.SpotLight(0xffe9cc, 72, 16, 0.5, 0.6, 1.7);
  lamp.position.set(2, 4.4, 3.4);
  lamp.target.position.set(0, 0.8, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.001;
  lamp.shadow.normalBias = 0.02;
  const back = new THREE.PointLight(0xff9a5c, 14, 10, 1.8);
  back.position.set(-2, 2.6, -2.4);
  scene.add(lamp, lamp.target, back);

  // Something to sit on, and something to knock on.
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4d31, roughness: 0.9 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, SEAT.high, 0.42), wood);
  // You can see through the door, so it never hides the person.
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.05, 0.05), new THREE.MeshStandardMaterial({ color: 0x6b4d31, roughness: 0.9, transparent: true, opacity: 0.45, depthWrite: false }));
  seat.castShadow = seat.receiveShadow = true;
  seat.position.set(0, SEAT.high / 2, SEAT.z);

  const shot = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType });
  const overlay = new THREE.ShaderMaterial({
    uniforms: { shot: { value: shot.texture }, size: { value: new THREE.Vector2(4, 4) }, style: { value: 0 }, time: { value: 0 } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: OVERLAY,
    depthTest: false, depthWrite: false,
  });
  const front = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), overlay);
  sheet.frustumCulled = false;
  front.add(sheet);

  let shown: Shown | undefined, closed = false, asked = 0, last: number | null = null, clock = 0, aim = 0.92;
  const headAt = camera.position.clone();

  const build = async ({ body, moves }: { body: ArrayBuffer; moves: ArrayBuffer }): Promise<Shown> => {
    const { scene: figure } = await new GLTFLoader().parseAsync(body, "");
    try {
      const { animations } = await new GLTFLoader().parseAsync(moves, "");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      figure.traverse((part: any) => {
        if (!part.isMesh) return;
        // Thin see-through strips of hair would throw dark stripes on the head.
        part.castShadow = part.receiveShadow = !part.material.alphaTest;
        // Moving arms can reach outside the box the engine worked out.
        part.frustumCulled = false;
        if (part.material.map) part.material.map.anisotropy = 4;
      });
      const head = figure.getObjectByName("Bip01_Head");
      const mixer = new AnimationMixer(figure);
      const playing = MOVES.map(({ id, label }): Playing => {
        const clip = animations.find(({ name }) => name === id);
        if (!clip || !head) throw new Error(`The "${label}" move is missing.`);
        const action = mixer.clipAction(clip);
        action.play();
        action.weight = 0;
        return { id, action, length: clip.duration, stride: clip.userData?.stride ?? 0, turn: clip.userData?.turn ?? 0, reach: clip.userData?.reach ?? 0, since: 0 };
      });
      const holder = new THREE.Group();
      holder.add(figure);
      return { holder, head, playing, mixer, facing: 0, now: "idle", close: () => { mixer.stopAllAction(); mixer.uncacheRoot(figure); wipe(figure); holder.removeFromParent(); } };
    } catch (error) {
      wipe(figure);
      throw error;
    }
  };

  return {
    async show(files) {
      const mine = ++asked;
      const next = await build(files);
      // He may have picked someone else, or left, while this one was loading.
      if (closed || mine !== asked) { next.close(); return; }
      seat.removeFromParent();
      door.removeFromParent();
      shown?.close();
      shown = next;
      scene.add(next.holder);
    },
    draw(seconds, { spin, tilt, close, style, move }) {
      const passed = last === null ? 0 : Math.min(0.1, Math.max(0, seconds - last));
      last = seconds;
      clock += passed;
      if (shown) {
        const { holder, playing, mixer, head } = shown;
        const fresh = playing.every(({ action }) => action.weight === 0);
        if (move !== shown.now || fresh) {
          const before = playing.find(({ id }) => id === shown?.now), after = playing.find(({ id }) => id === move);
          if (before?.turn && !fresh) shown.facing += before.turn * Math.floor((clock - before.since) / before.length);
          if (after) after.since = clock;
          if (after?.reach) door.position.set(0, 1.025, after.reach + 0.045);
          shown.now = move;
        }
        let sum = 0, turned = 0;
        for (const one of playing) {
          const { id, action, length, turn, since } = one;
          action.weight = fresh ? Number(id === move) : Math.min(1, Math.max(0, action.weight + (id === move ? passed : -passed) / 0.25));
          sum += action.weight;
          if (id !== move) continue;
          const spent = clock - since;
          action.time = spent % length;
          // Every quarter turn starts from where the last one ended.
          turned = turn * Math.floor(spent / length);
        }
        for (const { action, stride, length } of playing) {
          action.weight /= sum || 1;
          // They walk on the spot and the floor moves under them, at the speed of their own steps.
          const gone = action.weight * stride / length * passed;
          picture.offset.x += Math.sin(holder.rotation.y) * gone / TILE;
          picture.offset.y -= Math.cos(holder.rotation.y) * gone / TILE;
        }
        mixer.update(0);
        holder.rotation.y = shown.facing + turned;
        for (const [thing, id] of [[seat, "sit"], [door, "knock"]] as const) {
          if (move === id && thing.parent !== holder) holder.add(thing);
          if (move !== id && thing.parent) thing.removeFromParent();
        }
        holder.updateMatrixWorld(true);
        head.getWorldPosition(headAt);
      }
      // Far away it aims at the middle of the body. Close up it follows the face.
      const want = 0.92 + (Math.max(0.6, headAt.y + 0.02) - 0.92) * (shown ? close : 0);
      aim += (want - aim) * Math.min(1, passed * 6);
      const far = 4.6 * (1 - close) + 0.95 * close;
      const side = Math.cos(tilt) * far;
      camera.position.set(Math.sin(spin) * side + headAt.x * close, Math.max(0.12, aim + Math.sin(tilt) * far), Math.cos(spin) * side + headAt.z * close);
      camera.lookAt(headAt.x * close, aim, headAt.z * close);
      overlay.uniforms.style.value = style;
      overlay.uniforms.time.value = seconds % 10;
      renderer.setRenderTarget(shot);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(front, flat);
    },
    resize(width, height) {
      const sharp = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(sharp);
      renderer.setSize(width, height, false);
      shot.setSize(Math.round(width * sharp), Math.round(height * sharp));
      overlay.uniforms.size.value.set(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    close() {
      closed = true;
      seat.removeFromParent();
      door.removeFromParent();
      shown?.close();
      shown = undefined;
      for (const { geometry, material } of [floor, seat, door, sheet]) { geometry.dispose(); material.dispose(); }
      picture.dispose();
      lamp.shadow.dispose?.();
      shot.dispose();
      const { geometries, textures } = renderer.info.memory;
      renderer.dispose();
      renderer.forceContextLoss();
      // three.js keeps one small table of its own for shiny things. It goes with the canvas.
      return geometries || textures > 1 ? `${geometries} shapes, ${textures} pictures` : "nothing";
    },
  };
}
