import ENGINE_CODE from "../../vendor/littlejs/littlejs.min.txt";
import type { Color, EngineObject3D, LittleJS, Mesh, TextureInfo } from "../../vendor/littlejs/littlejs";
import { BARREL, CRATE, junkAt, marcherAt, watchChip, type Crowd } from "./crowdPlan";
import { BOXES, EYES, guardAt, ROOM, type Box, type Guard } from "./roomPlan";
import type { Engine } from "./threeRoom";

/** What the room borrows from LittleJS. Its names stay inside the throwaway window, and only these are handed out. */
const PARTS = ["engineInit", "engineStep", "setEngineManualStep", "setSoundEnable", "setCanvasPixelRatio", "setCanvasClearColor", "setTilesPixelated",
  "vec2", "vec3", "rgb", "TextureInfo", "EngineObject3D", "Light3D", "Render3DPlugin", "PostProcessPlugin",
  "buildBox", "buildGrid", "buildSphere", "buildCapsule", "buildCylinder", "buildTorus", "buildLathe"];

/** The same grime recipe as the three.js room, so the walls match. */
function grime(doc: Document, base: [number, number, number], rough: number, seed: number, lines = 0): HTMLCanvasElement {
  const canvas = doc.createElement("canvas");
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("The phone wouldn't draw the walls.");
  let s = seed;
  const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  pen.fillStyle = `rgb(${base.join(",")})`;
  pen.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const light = random() > 0.5;
    pen.fillStyle = `rgba(${light ? "255,240,215" : "0,0,0"},${random() * rough})`;
    const size = 1 + random() * 3;
    pen.fillRect(random() * 256, random() * 256, size, size);
  }
  for (let i = 0; i < 26; i++) {
    const x = random() * 256, y = random() * 256, r = 12 + random() * 46;
    const stain = pen.createRadialGradient(x, y, 0, x, y, r);
    stain.addColorStop(0, `rgba(${random() > 0.6 ? "95,48,18" : "12,10,8"},${rough * 1.3})`);
    stain.addColorStop(1, "rgba(0,0,0,0)");
    pen.fillStyle = stain;
    pen.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < lines; i++) {
    pen.fillStyle = "rgba(0,0,0,0.45)";
    pen.fillRect(0, i * 256 / lines, 256, 3);
    pen.fillStyle = "rgba(255,240,215,0.1)";
    pen.fillRect(0, i * 256 / lines + 3, 256, 1);
  }
  return canvas;
}

/** The same four styles as the three.js room. LittleJS lights in screen colors already, so there's no tone step here. */
const OVERLAY = `
vec3 look(vec2 p) { return texture(iChannel0, p).rgb; }
float gray(vec3 k) { return dot(k, vec3(0.299, 0.587, 0.114)); }
float speck(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + clock) * 43758.5453); }
void mainImage(out vec4 result, vec2 spot) {
  vec2 at = spot / iResolution.xy;
  vec2 size = iResolution.xy / sharp;
  vec3 k = look(at);
  float edgeDark = smoothstep(0.95, 0.25, distance(at, vec2(0.5)));
  if (style < 0.5) {
    k = mix(vec3(gray(k)), k, 0.8) * vec3(1.05, 1.0, 0.9);
    k += (speck(at * size) - 0.5) * 0.045;
    k *= mix(0.45, 1.0, edgeDark);
  } else if (style < 1.5) {
    float g = pow(gray(k), 0.8) * 1.5 * (0.82 + 0.18 * sin(at.y * size.y * 1.6));
    k = vec3(0.12, 1.0, 0.35) * g * mix(0.5, 1.0, edgeDark);
  } else if (style < 2.5) {
    vec2 px = 1.4 / size;
    float gx = gray(look(at + vec2(px.x, 0.0))) - gray(look(at - vec2(px.x, 0.0)));
    float gy = gray(look(at + vec2(0.0, px.y))) - gray(look(at - vec2(0.0, px.y)));
    float g = max(gray(k), 0.001);
    float bands = (floor(sqrt(g) * 6.0) + 0.7) / 6.0;
    k = mix(vec3(gray(k)), k, 1.5) / g * bands * bands * 1.35;
    k *= 1.0 - smoothstep(0.05, 0.16, length(vec2(gx, gy)));
  } else {
    float g = gray(k) * 1.25;
    k = vec3(g * 1.08, g * 0.9, g * 0.68) + 0.035;
    k += (speck(at * size) - 0.5) * 0.08;
    k *= mix(0.3, 1.0, edgeDark);
  }
  result = vec4(clamp(k, 0.0, 1.0), 1.0);
}`;

/**
 * Starts LittleJS in a window of its own, laid where the canvas was. It has no off switch, so closing the room
 * throws the whole window away, with its listeners, timers and pictures.
 */
function startEngine(canvas: HTMLCanvasElement) {
  const frame = canvas.ownerDocument.createElement("iframe");
  frame.title = "LittleJS test room";
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  // Fingers have to reach the room's own thumb controls, not LittleJS.
  frame.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none;background:#000";
  canvas.replaceWith(frame);
  try {
    const inside = frame.contentWindow as (Window & typeof globalThis) | null;
    if (!inside) throw new Error("The phone wouldn't make a window for LittleJS.");
    // LittleJS opens the sound system as it loads and changes the iPhone's sound mode, which could break a voice call.
    Object.defineProperty(inside, "AudioContext", { value: undefined });
    Object.defineProperty(inside.navigator, "audioSession", { value: undefined });
    const parts = inside.eval(`${ENGINE_CODE}\n;({${PARTS.join()},getContext:()=>glContext})`) as LittleJS;
    return { frame, inside, parts };
  } catch (error) {
    frame.remove();
    throw error;
  }
}

/** The test room, drawn with LittleJS's own 3D part. It only moves when draw() tells it to. */
export function openLittleRoom(canvas: HTMLCanvasElement): Engine {
  const { frame, inside, parts: L } = startEngine(canvas);
  const { vec2, vec3, rgb } = L;
  const color = (hex: number, by = 1): Color => rgb((hex >> 16) / 255 * by, (hex >> 8 & 255) / 255 * by, (hex & 255) / 255 * by);
  const sharp = Math.min(window.devicePixelRatio || 1, 1.75);
  let show: Engine["draw"] | undefined, fill: Crowd["fill"] | undefined;
  let chip: ReturnType<typeof watchChip> | undefined;
  let closed = false;

  const build = () => {
    const world = new L.Render3DPlugin();
    const styles = new L.PostProcessPlugin(OVERLAY);
    styles.values = { style: 0, clock: 0, sharp };
    const { camera } = world;
    camera.near = 0.05;
    camera.far = 40;
    world.smoothShading = true;
    world.fogColor = color(0x15110d);
    world.fogStart = 5;
    world.fogEnd = 27;
    world.sunColor = color(0);
    world.ambientColor = color(0xd8c29c, 0.5);
    world.ambientGroundColor = color(0x4a3b2d, 0.8);

    const picture = (...recipe: [[number, number, number], number, number, number?]) => new L.TextureInfo(grime(inside.document, ...recipe), true, true, false);
    const concrete = picture([118, 108, 94], 0.2, 7, 3), rust = picture([112, 72, 44], 0.32, 21), steel = picture([92, 94, 92], 0.24, 33), wood = picture([104, 78, 48], 0.24, 45, 6);
    const add = (mesh: Mesh, map: TextureInfo | undefined, tint: number, x: number, y: number, z: number, parent?: EngineObject3D, shine = 0) => {
      const part = new L.EngineObject3D(vec3(x, y, z), mesh, map, color(tint));
      part.specular = shine;
      parent?.addChild(part);
      return part;
    };
    const tiles = (across: number, up: number) => vec2(Math.max(1, Math.round(across)), Math.max(1, Math.round(up)));

    const looks: Record<Box["look"], TextureInfo> = { wall: concrete, crate: wood, pipe: rust, desk: steel };
    for (const { x, z, w, d, h, y = 0, look } of BOXES) {
      add(L.buildBox(vec3(w, h, d)).scaleUVs(tiles(Math.max(w, d) / 3, h / 3)), looks[look], 0xffffff, x, y + h / 2, z, undefined, look === "pipe" || look === "desk" ? 0.25 : 0);
    }
    const sheet = () => L.buildGrid(vec2(ROOM.width, ROOM.length)).scaleUVs(vec2(4, 7));
    add(sheet(), concrete, 0xd0c5b4, 0, 0, 0);
    const ceiling = add(sheet(), steel, 0xa59f94, 0, ROOM.height, 0);
    ceiling.rotation3D.x = Math.PI;
    ceiling.castShadow = false;

    // The round door: the same disc, rivets and hand wheel as the three.js room.
    const door = new L.EngineObject3D(vec3(0, 2, -9.85));
    add(L.buildCylinder(3.5, 0.35, 40), steel, 0xe6dcc6, 0, 0, 0, door, 0.35).rotation3D.x = Math.PI / 2;
    add(L.buildTorus(4.12, 0.32, 44, 10), rust, 0xf0c79a, 0, 0, 0.08, door, 0.3).rotation3D.x = Math.PI / 2;
    add(L.buildTorus(1.15, 0.11, 28, 8), rust, 0xf0c79a, 0, 0, 0.42, door, 0.3).rotation3D.x = Math.PI / 2;
    const rivet = L.buildSphere(0.14, 8, 6), spoke = L.buildCylinder(0.07, 1.04, 8);
    for (let i = 0; i < 12; i++) add(rivet, rust, 0xf0c79a, Math.cos(i * Math.PI / 6) * 1.45, Math.sin(i * Math.PI / 6) * 1.45, 0.18, door, 0.3);
    for (let i = 0; i < 3; i++) add(spoke, rust, 0xf0c79a, 0, 0, 0.42, door, 0.3).rotation3D.z = i * Math.PI / 3;

    const lamp = new L.Light3D(vec3(0.4, 4.3, -3.4), 18, color(0xffc983), 3);
    lamp.coneAngle = 0.98;
    lamp.coneSoftness = 0.55;
    lamp.lookAt(vec3(0, 0, -6.4));
    world.shadows = true;
    world.shadowMapSize = 1024;
    world.shadowLight = lamp;
    new L.Light3D(vec3(-2.5, 3.4, 7.5), 11, color(0xff7a3c), 0.9);
    const warning = new L.Light3D(vec3(3.2, 3.6, -9.2), 6, color(0xff3520));
    const lit = (mesh: Mesh, tint: number, x: number, y: number, z: number) => {
      const part = add(mesh, undefined, tint, x, y, z);
      part.emissive = 1;
      part.castShadow = false;
    };
    lit(L.buildLathe([[0.42, -0.09], [0.3, 0.09]], 16), 0xffe2ad, 0.4, 4.4, -3.4);
    lit(L.buildSphere(0.22, 12, 8), 0xff5038, 3.2, 3.6, -9.85);

    // Dutch's stand-in, jointed the same way as in the three.js room.
    const cloth = 0x838c70, leather = 0x6b5240, skin = 0xd9a47e, metal = 0xa5a297;
    // Shapes are kept and shared, so a crowd of him doesn't fill the memory with copies.
    const shapes = new Map<string, Mesh>();
    const mesh = (key: string, make: () => Mesh) => {
      const made = shapes.get(key) ?? make();
      shapes.set(key, made);
      return made;
    };
    const standIn = () => {
      const man = new L.EngineObject3D();
      const joined = (form: Mesh, tint: number, x: number, y: number, z: number, parent = man, shine = 0) => add(form, undefined, tint, x, y, z, parent, shine);
      joined(mesh("Capsule 0.4, 0.76, 13, 4", () => L.buildCapsule(0.4, 0.76, 13, 4)), cloth, 0, 1.24, 0).scale3D.set(1.12, 1, 0.78);
      joined(mesh("Box vec3(0.44, 0.42, 0.3)", () => L.buildBox(vec3(0.44, 0.42, 0.3))), leather, 0, 1.29, 0.015);
      joined(mesh("Cylinder 0.38, 0.09, 14", () => L.buildCylinder(0.38, 0.09, 14)), leather, 0, 0.97, 0).scale3D.z = 0.8;
      joined(mesh("Cylinder 0.12, 0.12, 10", () => L.buildCylinder(0.12, 0.12, 10)), skin, 0, 1.55, 0);
      joined(mesh("Sphere 0.23, 18, 14", () => L.buildSphere(0.23, 18, 14)), skin, 0, 1.68, 0.01).scale3D.set(0.9, 1.15, 1);
      const dome = Array.from({ length: 11 }, (_, i): [number, number] => [0.135 * Math.cos(i * Math.PI / 20), 0.135 * Math.sin(i * Math.PI / 20)]);
      joined(mesh("dome", () => L.buildLathe(dome, 18)), metal, 0, 1.71, 0, man, 0.4);
      joined(mesh("Cylinder 0.32, 0.02, 18", () => L.buildCylinder(0.32, 0.02, 18)), metal, 0, 1.71, 0.02, man, 0.4);
      const limb = (x: number, y: number, upper: number, lower: number, thick: number, top: number, bottom: number) => {
        const joint = new L.EngineObject3D(vec3(x, y, 0)), hinge = new L.EngineObject3D(vec3(0, -upper, 0));
        joined(mesh(`upper ${upper} ${thick}`, () => L.buildCapsule(thick * 2, upper + thick, 11, 4)), top, 0, -upper / 2, 0, joint);
        joined(mesh(`lower ${lower} ${thick}`, () => L.buildCapsule(thick * 1.7, lower + thick * 0.7, 11, 4)), bottom, 0, -lower / 2, 0, hinge);
        joint.addChild(hinge);
        man.addChild(joint);
        return { joint, hinge };
      };
      const legs = [-0.105, 0.105].map(x => limb(x, 0.93, 0.44, 0.42, 0.085, cloth, leather));
      const arms = [-0.275, 0.275].map(x => limb(x, 1.45, 0.29, 0.27, 0.058, cloth, skin));
      for (const { hinge } of legs) joined(mesh("Box vec3(0.11, 0.09, 0.26)", () => L.buildBox(vec3(0.11, 0.09, 0.26))), leather, 0, -0.44, 0.05, hinge);
      joined(mesh("Box vec3(0.05, 0.95, 0.06)", () => L.buildBox(vec3(0.05, 0.95, 0.06))), metal, 0, 1.25, -0.23, man, 0.4).rotation3D.z = 0.6;
      return ({ x, z, turn, walking, stride }: Guard) => {
        man.pos3D.set(x, walking ? Math.abs(Math.sin(stride * 4.4)) * 0.025 : 0, z);
        man.rotation3D.y = turn;
        const swing = walking ? Math.sin(stride * 4.4) : 0;
        legs.forEach(({ joint, hinge }, i) => {
          const side = i ? -swing : swing;
          joint.rotation3D.x = -side * 0.5;
          hinge.rotation3D.x = walking ? Math.max(0, -side) * 0.75 + 0.06 : 0.02;
        });
        arms.forEach(({ joint, hinge }, i) => {
          joint.rotation3D.x = (i ? swing : -swing) * -0.38;
          joint.rotation3D.z = i ? 0.09 : -0.09;
          hinge.rotation3D.x = -0.28;
        });
      };
    };
    const dutch = standIn();

    // The crowd test: more of the same stand-in, and junk.
    const crowd: ReturnType<typeof standIn>[] = [];
    let junk = 0;
    fill = (guards, pieces) => {
      // LittleJS draws matching shapes as one bundle by itself. The other two aren't given that shortcut, so here it's off.
      (world as typeof world & { instancing: boolean }).instancing = false;
      while (crowd.length < guards) crowd.push(standIn());
      for (; junk < pieces; junk++) {
        const { x, z, turn, look } = junkAt(junk);
        const barrel = look === "barrel";
        add(barrel ? mesh("barrel", () => L.buildCylinder(BARREL.radius * 2, BARREL.height, 16)) : mesh("crate", () => L.buildBox(vec3(CRATE, CRATE, CRATE))), barrel ? rust : wood, 0xffffff, x, (barrel ? BARREL.height : CRATE) / 2, z, undefined, barrel ? 0.25 : 0).rotation3D.y = turn;
      }
    };

    const lampBright = lamp.intensity;
    show = (seconds, { x, z, turn, tilt, bob, style }) => {
      dutch(guardAt(seconds));
      crowd.forEach((move, i) => { move(marcherAt(i, seconds)); });
      warning.intensity = 1 + 0.75 * Math.sin(seconds * 3);
      lamp.intensity = lampBright * (Math.sin(seconds * 31) * Math.sin(seconds * 2.3) > 0.93 ? 0.72 : 1);
      camera.pos.set(x, EYES + bob, z);
      camera.rotation.set(tilt, turn, 0);
      camera.fov = (inside.innerWidth > inside.innerHeight ? 62 : 78) * Math.PI / 180;
      styles.values.style = style;
      styles.values.clock = seconds % 10;
      L.engineStep();
    };
  };

  const close = () => {
    if (closed) return "nothing";
    closed = true;
    show = undefined;
    chip?.stop();
    // iPhones are slow to give picture memory back, so it's handed back by hand before the window goes.
    L.getContext()?.getExtension("WEBGL_lose_context")?.loseContext();
    for (const sheet of Array.from(inside.document.querySelectorAll("canvas"))) sheet.width = sheet.height = 0;
    frame.remove();
    return frame.isConnected || frame.contentWindow ? "its window" : "nothing, its whole window was thrown away";
  };

  L.setEngineManualStep(true);
  L.setSoundEnable(false);
  L.setTilesPixelated(false);
  L.setCanvasPixelRatio(sharp);
  L.setCanvasClearColor(color(0x15110d));
  let trouble: unknown;
  L.engineInit(build).catch((error: unknown) => { trouble = error; });
  if (!L.getContext()) {
    close();
    throw new Error("The phone wouldn't give LittleJS a 3D screen.");
  }

  return {
    crowd: {
      fill(guards, junk) {
        const gl = L.getContext();
        if (gl) chip ??= watchChip(gl);
        fill?.(guards, junk);
      },
      ready: () => !!show,
      behind: () => chip?.behind() ?? 0,
      alive: () => !L.getContext()?.isContextLost(),
    },
    draw(seconds, view) {
      if (trouble) {
        // Thrown once, so the reason lands in the log without filling it.
        const why = trouble;
        trouble = undefined;
        throw why instanceof Error ? why : new Error(String(why));
      }
      // LittleJS takes a moment to load, and shows black until then.
      show?.(seconds, view);
      if (show) chip?.sent();
    },
    // The window fills the room by itself, and LittleJS measures it on every picture.
    resize() { /* nothing to do */ },
    close,
  };
}
