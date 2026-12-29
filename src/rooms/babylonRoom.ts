import * as LITE from "../../vendor/babylon-lite/babylon-lite.js";
import { BARREL, CRATE, junkAt, marcherAt } from "./crowdPlan";
import { BOXES, EYES, guardAt, ROOM, type Box, type Guard } from "./roomPlan";
import type { Engine } from "./threeRoom";

/** This engine starts up in the background. `ready` says when it can draw, or why it can't. */
export interface SlowEngine extends Engine { ready: Promise<void> }

type Color = [number, number, number];
/** A few inside parts of this engine that its own list doesn't name. */
type Shared = LITE.Mesh & { _gpu: Record<"positionBuffer" | "normalBuffer" | "uvBuffer" | "indexBuffer", LITE.GPUHandle> };
type Inside = LITE.Scene & { _renderables: unknown[]; _materialSwapQueue: unknown[] };
const SIZE = 256, SHARPEST = 1.75, LAMP = 270;

/** The engine does its light sums in plain amounts, not in screen colors. */
const plain = (color: number): Color => [color >> 16 & 255, color >> 8 & 255, color & 255]
  .map(part => part / 255).map(part => part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4) as Color;

/** The same grime as the three.js room, from the same seeds. */
function grime(base: Color, rough: number, seed: number, lines = 0): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("The phone wouldn't draw the walls.");
  let s = seed;
  const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  pen.fillStyle = `rgb(${base.join(",")})`;
  pen.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 2600; i++) {
    const light = random() > 0.5;
    pen.fillStyle = `rgba(${light ? "255,240,215" : "0,0,0"},${random() * rough})`;
    const size = 1 + random() * 3;
    pen.fillRect(random() * SIZE, random() * SIZE, size, size);
  }
  for (let i = 0; i < 26; i++) {
    const x = random() * SIZE, y = random() * SIZE, r = 12 + random() * 46;
    const stain = pen.createRadialGradient(x, y, 0, x, y, r);
    stain.addColorStop(0, `rgba(${random() > 0.6 ? "95,48,18" : "12,10,8"},${rough * 1.3})`);
    stain.addColorStop(1, "rgba(0,0,0,0)");
    pen.fillStyle = stain;
    pen.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < lines; i++) {
    pen.fillStyle = "rgba(0,0,0,0.45)";
    pen.fillRect(0, i * SIZE / lines, SIZE, 3);
    pen.fillStyle = "rgba(255,240,215,0.1)";
    pen.fillRect(0, i * SIZE / lines + 3, SIZE, 1);
  }
  return canvas;
}

/** The same four art styles as the three.js room, in this engine's own shader language. */
const UNIFORMS = LITE.wgsl`struct Look { size: vec2f, style: f32, time: f32 }
@group(0) @binding(2) var<uniform> look: Look;`;
const OVERLAY = LITE.wgsl`
fn gray(c: vec3f) -> f32 { return dot(c, vec3f(0.299, 0.587, 0.114)); }
fn speck(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(12.9898, 78.233)) + look.time) * 43758.5453); }
fn near(p: vec2f) -> f32 { return gray(samplePostProcessSource(p).rgb); }
fn applyPostProcess(color: vec4f, at: vec2f) -> vec4f {
  var c = color.rgb;
  let edgeDark = 1.0 - smoothstep(0.25, 0.95, distance(at, vec2f(0.5)));
  if (look.style < 0.5) {
    c = mix(vec3f(gray(c)), c, 0.8) * vec3f(1.05, 1.0, 0.9);
    c += (speck(at * look.size) - 0.5) * 0.045;
    c *= mix(0.45, 1.0, edgeDark);
  } else if (look.style < 1.5) {
    let g = pow(gray(c), 0.8) * 1.5 * (0.82 + 0.18 * sin(at.y * look.size.y * 1.6));
    c = vec3f(0.12, 1.0, 0.35) * g * mix(0.5, 1.0, edgeDark);
  } else if (look.style < 2.5) {
    let px = 1.4 / look.size;
    let gx = near(at + vec2f(px.x, 0.0)) - near(at - vec2f(px.x, 0.0));
    let gy = near(at + vec2f(0.0, px.y)) - near(at - vec2f(0.0, px.y));
    let g = max(gray(c), 0.001);
    let bands = (floor(sqrt(g) * 6.0) + 0.7) / 6.0;
    c = mix(vec3f(gray(c)), c, 1.5) / g * bands * bands * 1.35;
    c *= 1.0 - smoothstep(0.05, 0.16, length(vec2f(gx, gy)));
  } else {
    let g = gray(c) * 1.25;
    c = vec3f(g * 1.08, g * 0.9, g * 0.68) + 0.035;
    c += (speck(at * look.size) - 0.5) * 0.08;
    c *= mix(0.3, 1.0, edgeDark);
  }
  return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);
}`;

/** Counts what the engine takes from the graphics chip, and what it gives back. */
function keepCount(engine: LITE.Engine): () => string {
  const live = { buffers: new Set<object>(), pictures: new Set<object>() };
  const watch = (kind: keyof typeof live, make: (what: unknown) => LITE.GPUHandle) => (what: unknown) => {
    const thing = make(what), destroy = thing.destroy.bind(thing);
    live[kind].add(thing);
    thing.destroy = () => { live[kind].delete(thing); destroy(); };
    return thing;
  };
  const device = engine._device;
  device.createBuffer = watch("buffers", device.createBuffer.bind(device));
  device.createTexture = watch("pictures", device.createTexture.bind(device));
  return () => live.buffers.size || live.pictures.size ? `${live.buffers.size} buffers, ${live.pictures.size} pictures, and those went when the graphics chip was let go` : "nothing";
}

async function build(engine: LITE.Engine) {
  const scene = LITE.createSceneContext(engine, { defaultRenderTask: false });
  const dark = { r: 0.082, g: 0.067, b: 0.051, a: 1 };
  // Its fog thickens faster than three.js fog, and its lamp fades more toward the edge, so these numbers differ to look the same.
  LITE.setFog(scene, { mode: 3, density: 0, start: 5, end: 36, color: [dark.r, dark.g, dark.b] });
  // The same brightness curve as the three.js room.
  scene.imageProcessing.toneMappingEnabled = true;
  scene.imageProcessing.toneMapping = {
    id: "room", helpersWGSL: "",
    callWGSL: LITE.wgsl`color *= scene.vImageInfos.x;
color = clamp((color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14), vec3<f32>(0.0), vec3<f32>(1.0));`,
  };

  const pictures: LITE.Texture[] = [];
  const picture = (canvas: HTMLCanvasElement) => {
    const texture = LITE.createDynamicTexture(engine, SIZE, SIZE, { addressModeU: "repeat", addressModeV: "repeat", mipMaps: true, srgb: true });
    LITE.updateDynamicTexture(engine, texture, canvas);
    pictures.push(texture);
    return texture;
  };
  const concrete = picture(grime([118, 108, 94], 0.2, 7, 3)), rust = picture(grime([112, 72, 44], 0.32, 21)), steel = picture(grime([92, 94, 92], 0.24, 33)), wood = picture(grime([104, 78, 48], 0.24, 45, 6));
  const paint = (metallicFactor: number, roughnessFactor: number, color = 0xffffff, baseColorTexture?: LITE.Texture) =>
    LITE.createPbrMaterial({ metallicFactor, roughnessFactor, baseColorFactor: [...plain(color), 1], ...(baseColorTexture && { baseColorTexture }) });

  const casters: LITE.Mesh[] = [];
  const add = (shape: LITE.Shape, material: LITE.Material, x: number, y: number, z: number, parent?: LITE.Node3D, shadow = true, twin?: Shared) => {
    const mesh = LITE.createMeshFromData(engine, "part", shape.positions, shape.normals, shape.indices, shape.uvs);
    if (twin) {
      // This engine makes a new copy of the shape every time. The copy goes right back, and the first one is shared.
      const copy = mesh as Shared;
      for (const buffer of [copy._gpu.positionBuffer, copy._gpu.normalBuffer, copy._gpu.uvBuffer, copy._gpu.indexBuffer]) buffer.destroy();
      copy._gpu = twin._gpu;
    }
    mesh.material = material;
    mesh.position.set(x, y, z);
    mesh.receiveShadows = shadow;
    if (parent) mesh.parent = parent;
    if (shadow) casters.push(mesh);
    LITE.addToScene(scene, mesh);
    return mesh;
  };
  const box = (width: number, height: number, depth: number, across = 1, up = 1) => {
    const shape = LITE.createBoxData({ width, height, depth });
    return { ...shape, uvs: shape.uvs.map((at, i) => at * Math.max(1, Math.round(i % 2 ? up : across))) };
  };
  // This engine turns the picture sideways on the top and bottom of a box, so the floor and ceiling turn it back.
  const slab = () => {
    const shape = box(ROOM.width, 0.1, ROOM.length, 7, 4);
    return { ...shape, uvs: shape.uvs.map((_, i, all) => all[i ^ 1]) };
  };
  const tube = (top: number, bottom: number, height: number, tessellation: number) => LITE.createCylinderData({ diameterTop: top * 2, diameterBottom: bottom * 2, height, tessellation });
  const pill = (radius: number, straight: number, tessellation = 10) => LITE.createCapsuleData({ radius, height: straight + radius * 2, tessellation, capSubdivisions: 4 });
  const ball = (radius: number, segments = 8) => LITE.createSphereData({ diameter: radius * 2, segments });
  const ring = (radius: number, thick: number, tessellation: number) => LITE.createTorusData({ diameter: radius * 2, thickness: thick * 2, tessellation });
  const dome = (radius: number) => {
    const { positions, indices, ...rest } = ball(radius, 10);
    const kept: number[] = [];
    for (let i = 0; i < indices.length; i += 3) {
      const corners = [indices[i], indices[i + 1], indices[i + 2]];
      if (corners.every(corner => positions[corner * 3 + 1] > -0.001)) kept.push(...corners);
    }
    return { ...rest, positions, indices: new Uint32Array(kept) };
  };

  const looks: Record<Box["look"], LITE.Material> = { wall: paint(0, 0.9, 0xffffff, concrete), crate: paint(0, 0.9, 0xffffff, wood), pipe: paint(0.5, 0.9, 0xffffff, rust), desk: paint(0.5, 0.9, 0xffffff, steel) };
  for (const { x, z, w, d, h, y = 0, look } of BOXES) add(box(w, h, d, Math.max(w, d) / 3, h / 3), looks[look], x, y + h / 2, z);
  add(slab(), paint(0, 0.95, 0xa89c8a, concrete), 0, -0.05, 0);
  add(slab(), paint(0.2, 0.95, 0x6b655c, steel), 0, ROOM.height + 0.05, 0, undefined, false);

  // The same round door: a plain disc with rivets and a hand wheel.
  const door = LITE.createTransformNode("door");
  door.position.set(0, 2, -9.85);
  LITE.addToScene(scene, door);
  const rim = paint(0.5, 0.7, 0xc79a6a, rust);
  add(tube(1.75, 1.75, 0.35, 40), paint(0.55, 0.55, 0xb7ad97, steel), 0, 0, 0, door).rotation.set(Math.PI / 2, 0, 0);
  add(ring(1.9, 0.16, 44), rim, 0, 0, 0.08, door).rotation.set(Math.PI / 2, 0, 0);
  add(ring(0.52, 0.055, 28), rim, 0, 0, 0.42, door).rotation.set(Math.PI / 2, 0, 0);
  for (let i = 0; i < 12; i++) add(ball(0.07, 4), rim, Math.cos(i * Math.PI / 6) * 1.45, Math.sin(i * Math.PI / 6) * 1.45, 0.18, door);
  for (let i = 0; i < 3; i++) add(tube(0.035, 0.035, 1.04, 8), rim, 0, 0, 0.42, door).rotation.set(0, 0, i * Math.PI / 3);

  const sky = LITE.createHemisphericLight([0, 1, 0], 1.15);
  sky.diffuseColor = plain(0xd8c29c);
  sky.groundColor = plain(0x4a3b2d);
  const lamp = LITE.createSpotLight([0.4, 4.3, -3.4], [-0.4, -4.3, -3], 2.5, 1, LAMP);
  lamp.diffuse = plain(0xffc983);
  const dusk = LITE.createPointLight([-2.5, 3.4, 7.5], 22);
  dusk.diffuse = plain(0xff7a3c);
  const warning = LITE.createPointLight([3.2, 3.6, -9.2], 9);
  warning.diffuse = plain(0xff3520);
  for (const light of [sky, lamp, dusk, warning]) LITE.addToScene(scene, light);
  const glowing = (color: number) => { const material = paint(0, 1, color); LITE.setPbrUnlit(material); return material; };
  add(tube(0.3, 0.42, 0.18, 16), glowing(0xffe2ad), 0.4, 4.4, -3.4, undefined, false);
  add(ball(0.11), glowing(0xff5038), 3.2, 3.6, -9.85, undefined, false);

  // The same jointed stand-in for Dutch.
  const cloth = paint(0, 0.95, 0x59614a), leather = paint(0, 0.8, 0x3d2c1f), skin = paint(0, 0.75, 0xb98662), metal = paint(0.6, 0.5, 0x77756e);
  // Shapes are kept and shared, with close to the same number of triangles as the other two engines' stand-ins, so a crowd of him doesn't fill the memory with copies.
  const forms = { pill, box, tube, ball, dome };
  const shapes = new Map<string, { shape: LITE.Shape; first: Shared }>();
  const part = (kind: keyof typeof forms, sizes: number[], material: LITE.Material, x: number, y: number, z: number, parent?: LITE.Node3D) => {
    const key = `${kind} ${sizes.join()}`, known = shapes.get(key);
    const shape = known?.shape ?? (forms[kind] as (...sizes: number[]) => LITE.Shape)(...sizes);
    const mesh = add(shape, material, x, y, z, parent, true, known?.first) as Shared;
    if (!known) shapes.set(key, { shape, first: mesh });
    return mesh;
  };
  const standIn = () => {
    const man = LITE.createTransformNode("man");
    LITE.addToScene(scene, man);
    part("pill", [0.2, 0.36, 12], cloth, 0, 1.24, 0, man).scaling.set(1.12, 1, 0.78);
    part("box", [0.44, 0.42, 0.3], leather, 0, 1.29, 0.015, man);
    part("tube", [0.19, 0.19, 0.09, 14], leather, 0, 0.97, 0, man).scaling.set(1, 1, 0.8);
    part("tube", [0.055, 0.065, 0.12, 10], skin, 0, 1.55, 0, man);
    part("ball", [0.115, 9], skin, 0, 1.68, 0.01, man).scaling.set(0.9, 1.15, 1);
    part("dome", [0.135], metal, 0, 1.71, 0, man);
    part("tube", [0.16, 0.16, 0.02, 18], metal, 0, 1.71, 0.02, man);
    const limb = (x: number, y: number, upper: number, lower: number, thick: number, top: LITE.Material, bottom: LITE.Material) => {
      const joint = LITE.createTransformNode("joint"), hinge = LITE.createTransformNode("hinge");
      joint.position.set(x, y, 0);
      joint.parent = man;
      hinge.position.set(0, -upper, 0);
      hinge.parent = joint;
      LITE.addToScene(scene, joint);
      LITE.addToScene(scene, hinge);
      part("pill", [thick, upper - thick], top, 0, -upper / 2, 0, joint);
      part("pill", [thick * 0.85, lower - thick], bottom, 0, -lower / 2, 0, hinge);
      return { joint, hinge };
    };
    const legs = [-0.105, 0.105].map(x => limb(x, 0.93, 0.44, 0.42, 0.085, cloth, leather));
    const arms = [-0.275, 0.275].map(x => limb(x, 1.45, 0.29, 0.27, 0.058, cloth, skin));
    for (const { hinge } of legs) part("box", [0.11, 0.09, 0.26], leather, 0, -0.44, 0.05, hinge);
    part("box", [0.05, 0.95, 0.06], metal, 0, 1.25, -0.23, man).rotation.set(0, 0, 0.6);
    return ({ x, z, turn, walking, stride }: Guard) => {
      man.position.set(x, walking ? Math.abs(Math.sin(stride * 4.4)) * 0.025 : 0, z);
      man.rotation.set(0, turn, 0);
      const swing = walking ? Math.sin(stride * 4.4) : 0;
      legs.forEach(({ joint, hinge }, i) => {
        const side = i ? -swing : swing;
        joint.rotation.set(-side * 0.5, 0, 0);
        hinge.rotation.set(walking ? Math.max(0, -side) * 0.75 + 0.06 : 0.02, 0, 0);
      });
      arms.forEach(({ joint, hinge }, i) => {
        joint.rotation.set((i ? swing : -swing) * -0.38, 0, i ? 0.09 : -0.09);
        hinge.rotation.set(-0.28, 0, 0);
      });
    };
  };
  const dutch = standIn();

  const shadow = LITE.createPcfSpotlightShadowGenerator(engine, lamp, { mapSize: 1024, bias: 0.001, near: 0.2, far: 22 });
  lamp.shadowGenerator = shadow;
  LITE.setShadowTaskCasterMeshes(shadow, casters);

  const camera = LITE.createFreeCamera({ x: 0, y: EYES, z: 8 }, { x: 0, y: EYES, z: 7 });
  camera.nearPlane = 0.05;
  camera.farPlane = 40;
  scene.camera = camera;

  // The room is drawn to a hidden picture first, then the art style goes over it.
  const smooth = LITE.createRenderTarget({ lbl: "room", format: engine.format, dFormat: "depth24plus-stencil8", samples: 4, size: engine });
  const shot = LITE.createRenderTarget({ lbl: "shot", format: engine.format, samples: 1, size: engine });
  LITE.addTask(scene, LITE.createRenderTask({ name: "room", rt: smooth, rst: shot, clr: true, clrColor: dark }, engine, scene));
  const look = { width: 4, height: 4, style: 0, time: 0 };
  const overlay = LITE.createCustomPostProcessTask({
    name: "style", sourceTexture: shot, targetTexture: engine.scRT,
    uniformWGSL: UNIFORMS, uniformByteLength: 16, fragmentWGSL: OVERLAY,
    writeUniforms: data => { data.set([look.width, look.height, look.style, look.time]); },
  }, engine, scene);
  LITE.addTask(scene, overlay);
  await LITE.registerSceneWithShadowSupport(scene);

  // The crowd test: more of the same stand-in, and junk. Nobody gets this engine's own shortcut for crowds.
  const crowd: ReturnType<typeof standIn>[] = [];
  const barrel = paint(0.5, 0.9, 0xffffff, rust);
  let junk = 0;
  const fill = (guards: number, pieces: number) => {
    const before = casters.length;
    while (crowd.length < guards) crowd.push(standIn());
    for (; junk < pieces; junk++) {
      const { x, z, turn, look: kind } = junkAt(junk);
      const round = kind === "barrel";
      part(round ? "tube" : "box", round ? [BARREL.radius, BARREL.radius, BARREL.height, 16] : [CRATE, CRATE, CRATE], round ? barrel : looks.crate, x, (round ? BARREL.height : CRATE) / 2, z).rotation.set(0, turn, 0);
    }
    if (casters.length > before) LITE.setShadowTaskCasterMeshes(shadow, [...casters]);
  };
  // The ceiling, the lamp and the bulb cast no shadow, so they're counted on top.
  const inside = scene as Inside, others = inside._renderables.length - casters.length;
  const arrived = () => !inside._materialSwapQueue.length && inside._renderables.length >= casters.length + others
    && !(shadow as LITE.Shadow & { _preloadPending?: unknown })._preloadPending;

  return {
    scene, camera, lamp, warning, dutch, crowd, look, overlay, fill, arrived,
    drop() {
      LITE.disposeScene(scene);
      for (const target of [smooth, shot]) LITE.disposeRenderTarget(target);
      for (const texture of pictures) LITE.releaseTexture(texture);
      for (const thing of [shadow._depthTexture, shadow._shadowParamsUBO, shadow._shadowUBO]) thing.destroy();
    },
  };
}

/** The test room, drawn with Babylon Lite. It answers right away, and starts drawing once `ready` is done. */
export function openBabylonRoom(canvas: HTMLCanvasElement): SlowEngine {
  let room: Awaited<ReturnType<typeof build>> | undefined, engine: LITE.Engine | undefined;
  let count = () => "nothing", closed = false, last = 0;
  let watching = false, unfinished = 0, lost = false;
  let size = { width: canvas.clientWidth || 4, height: canvas.clientHeight || 4 };

  const fit = () => {
    if (!engine) return;
    const sharp = Math.min(window.devicePixelRatio || 1, SHARPEST);
    LITE.setEngineSize(engine, Math.round(size.width * sharp), Math.round(size.height * sharp));
    if (!room) return;
    room.camera.fov = (size.width > size.height ? 62 : 78) * Math.PI / 180;
    Object.assign(room.look, size);
  };
  const shut = () => {
    room?.drop();
    if (engine) LITE.disposeEngine(engine);
    room = engine = undefined;
    return count();
  };
  const start = async () => {
    if (!("gpu" in navigator)) throw new Error("This engine needs WebGPU, and it isn't on here.");
    const made = await LITE.createEngine(canvas, { msaaSamples: 1, maxDevicePixelRatio: SHARPEST });
    engine = made;
    count = keepCount(made);
    made._device.lost.then(() => { lost = true; }, () => { lost = true; });
    if (closed) { shut(); return; }
    try {
      const built = await build(made);
      room = built;
      if (closed) shut(); else fit();
    } catch (error) {
      shut();
      if (!closed) throw error;
    }
  };

  return {
    ready: start(),
    crowd: {
      fill(guards, junk) { watching = true; room?.fill(guards, junk); },
      ready: () => room?.arrived() ?? false,
      behind: () => unfinished,
      alive: () => !lost,
    },
    draw(seconds, { x, z, turn, tilt, bob, style }) {
      if (!room || !engine) return;
      const { camera, lamp, warning, dutch, crowd, look, overlay } = room;
      dutch(guardAt(seconds));
      crowd.forEach((move, i) => { move(marcherAt(i, seconds)); });
      LITE.setLightIntensity(warning, 5 + 4 * Math.sin(seconds * 3));
      LITE.setLightIntensity(lamp, LAMP * (Math.sin(seconds * 31) * Math.sin(seconds * 2.3) > 0.93 ? 0.72 : 1));
      const y = EYES + bob, flat = Math.cos(tilt);
      camera.position.set(x, y, z);
      camera.target.set(x - Math.sin(turn) * flat, y + Math.sin(tilt), z - Math.cos(turn) * flat);
      look.style = style;
      look.time = seconds % 10;
      overlay.updateUniforms();
      LITE.renderFrame(engine, last ? (seconds - last) * 1000 : 0);
      last = seconds;
      if (watching) {
        unfinished++;
        const finished = () => { unfinished--; };
        (engine._device as unknown as { queue: { onSubmittedWorkDone: () => Promise<void> } }).queue.onSubmittedWorkDone().then(finished, finished);
      }
    },
    resize(width, height) { size = { width, height }; fit(); },
    close() {
      closed = true;
      // Still starting up: start() sees `closed` and shuts it off itself.
      return room ? shut() : "nothing, it was still starting";
    },
  };
}
