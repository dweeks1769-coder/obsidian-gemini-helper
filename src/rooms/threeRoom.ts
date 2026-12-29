import * as THREE from "../../vendor/three/three.module.js";
import { BARREL, CRATE, junkAt, marcherAt, watchChip, type Crowd, type Junk } from "./crowdPlan";
import { loadDutch, type Dutch } from "./dutchModel";
import { BOXES, EYES, guardAt, ROOM, type Box, type Guard } from "./roomPlan";

export interface View { x: number; z: number; turn: number; tilt: number; bob: number; style: number }
export interface Engine { draw: (seconds: number, view: View) => void; resize: (width: number, height: number) => void; close: () => string; /** Only for an engine that takes a moment to start. */ ready?: Promise<void>; /** The crowd test's side of the room. */ crowd?: Crowd }

/** Makes grime out of random specks, so no picture files are needed. Always the same, from the seed. */
function grime(base: [number, number, number], rough: number, seed: number, lines = 0): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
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
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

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

/** The test room, drawn with three.js. Everything it makes is thrown away in close(). */
export function openThreeRoom(canvas: HTMLCanvasElement, person?: Promise<ArrayBuffer>): Engine {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x15110d);
  scene.fog = new THREE.Fog(0x15110d, 5, 24);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 40);
  camera.rotation.order = "YXZ";

  const concrete = grime([118, 108, 94], 0.2, 7, 3), rust = grime([112, 72, 44], 0.32, 21), steel = grime([92, 94, 92], 0.24, 33), wood = grime([104, 78, 48], 0.24, 45, 6);
  const paint = (map: THREE.CanvasTexture, metalness: number, roughness: number, color = 0xffffff) => new THREE.MeshStandardMaterial({ map, metalness, roughness, color });
  const looks: Record<Box["look"], () => THREE.CanvasTexture> = { wall: () => concrete, crate: () => wood, pipe: () => rust, desk: () => steel };
  const add = (shape: unknown, material: unknown, x: number, y: number, z: number, parent: THREE.Scene | THREE.Group = scene) => {
    const mesh = new THREE.Mesh(shape, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const copies: THREE.CanvasTexture[] = [];
  const tiled = (map: THREE.CanvasTexture, across: number, up: number) => {
    const copy = map.clone();
    copy.repeat.set(Math.max(1, Math.round(across)), Math.max(1, Math.round(up)));
    copies.push(copy);
    return copy;
  };
  for (const { x, z, w, d, h, y = 0, look } of BOXES) {
    const metal = look === "pipe" || look === "desk" ? 0.5 : 0;
    add(new THREE.BoxGeometry(w, h, d), paint(tiled(looks[look](), Math.max(w, d) / 3, h / 3), metal, 0.9), x, y + h / 2, z);
  }
  const floor = add(new THREE.PlaneGeometry(ROOM.width, ROOM.length), paint(tiled(concrete, 4, 7), 0, 0.95, 0xa89c8a), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  const ceiling = add(new THREE.PlaneGeometry(ROOM.width, ROOM.length), paint(tiled(steel, 4, 7), 0.2, 0.95, 0x6b655c), 0, ROOM.height, 0);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.castShadow = false;

  // A big round door, our own design: a plain disc with rivets and a hand wheel.
  const door = new THREE.Group();
  const doorSkin = paint(steel, 0.55, 0.55, 0xb7ad97), rim = paint(rust, 0.5, 0.7, 0xc79a6a);
  const disc = add(new THREE.CylinderGeometry(1.75, 1.75, 0.35, 40), doorSkin, 0, 0, 0, door);
  disc.rotation.x = Math.PI / 2;
  add(new THREE.TorusGeometry(1.9, 0.16, 10, 44), rim, 0, 0, 0.08, door);
  add(new THREE.TorusGeometry(0.52, 0.055, 8, 28), rim, 0, 0, 0.42, door);
  for (let i = 0; i < 12; i++) add(new THREE.SphereGeometry(0.07, 8, 6), rim, Math.cos(i * Math.PI / 6) * 1.45, Math.sin(i * Math.PI / 6) * 1.45, 0.18, door);
  for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.035, 0.035, 1.04, 8), rim, 0, 0, 0.42, door).rotation.z = i * Math.PI / 3;
  door.position.set(0, 2.0, -9.85);
  scene.add(door);

  scene.add(new THREE.HemisphereLight(0xd8c29c, 0x4a3b2d, 2.4));
  const lamp = new THREE.SpotLight(0xffc983, 150, 22, 0.98, 0.55, 1.7);
  lamp.position.set(0.4, 4.3, -3.4);
  lamp.target.position.set(0, 0, -6.4);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.002;
  scene.add(lamp, lamp.target);
  const dusk = new THREE.PointLight(0xff7a3c, 22, 13, 1.8);
  dusk.position.set(-2.5, 3.4, 7.5);
  const warning = new THREE.PointLight(0xff3520, 9, 7, 1.8);
  warning.position.set(3.2, 3.6, -9.2);
  scene.add(dusk, warning);
  const glow = add(new THREE.CylinderGeometry(0.3, 0.42, 0.18, 16), new THREE.MeshBasicMaterial({ color: 0xffe2ad }), 0.4, 4.4, -3.4);
  glow.castShadow = false;
  const bulb = add(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff5038 }), 3.2, 3.6, -9.85);
  bulb.castShadow = false;

  // A stand-in for Dutch until a real model is vetted: jointed, so he really walks.
  const cloth = new THREE.MeshStandardMaterial({ color: 0x59614a, roughness: 0.95 }), leather = new THREE.MeshStandardMaterial({ color: 0x3d2c1f, roughness: 0.8 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xb98662, roughness: 0.75 }), metal = new THREE.MeshStandardMaterial({ color: 0x77756e, roughness: 0.5, metalness: 0.6 });
  // Shapes are kept and shared, so a crowd of him doesn't fill the memory with copies.
  const shapes = new Map<string, unknown>();
  const shape = (kind: "CapsuleGeometry" | "BoxGeometry" | "CylinderGeometry" | "SphereGeometry", ...sizes: number[]) => {
    const key = `${kind} ${sizes.join()}`;
    if (!shapes.has(key)) shapes.set(key, new THREE[kind](...sizes));
    return shapes.get(key);
  };
  const standIn = () => {
    const man = new THREE.Group();
    add(shape("CapsuleGeometry", 0.2, 0.36, 4, 12), cloth, 0, 1.24, 0, man).scale.set(1.12, 1, 0.78);
    add(shape("BoxGeometry", 0.44, 0.42, 0.3), leather, 0, 1.29, 0.015, man);
    add(shape("CylinderGeometry", 0.19, 0.19, 0.09, 14), leather, 0, 0.97, 0, man).scale.z = 0.8;
    add(shape("CylinderGeometry", 0.055, 0.065, 0.12, 10), skin, 0, 1.55, 0, man);
    add(shape("SphereGeometry", 0.115, 18, 14), skin, 0, 1.68, 0.01, man).scale.set(0.9, 1.15, 1);
    add(shape("SphereGeometry", 0.135, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), metal, 0, 1.71, 0, man);
    add(shape("CylinderGeometry", 0.16, 0.16, 0.02, 18), metal, 0, 1.71, 0.02, man);
    const limb = (x: number, y: number, upper: number, lower: number, thick: number, top: unknown, bottom: unknown) => {
      const joint = new THREE.Group(), hinge = new THREE.Group();
      joint.position.set(x, y, 0);
      hinge.position.y = -upper;
      add(shape("CapsuleGeometry", thick, upper - thick, 4, 10), top, 0, -upper / 2, 0, joint);
      add(shape("CapsuleGeometry", thick * 0.85, lower - thick, 4, 10), bottom, 0, -lower / 2, 0, hinge);
      joint.add(hinge);
      man.add(joint);
      return { joint, hinge };
    };
    const legs = [-0.105, 0.105].map(x => limb(x, 0.93, 0.44, 0.42, 0.085, cloth, leather));
    const arms = [-0.275, 0.275].map(x => limb(x, 1.45, 0.29, 0.27, 0.058, cloth, skin));
    for (const { hinge } of legs) add(shape("BoxGeometry", 0.11, 0.09, 0.26), leather, 0, -0.44, 0.05, hinge);
    // His rifle hangs on his back.
    const rifle = add(shape("BoxGeometry", 0.05, 0.95, 0.06), metal, 0, 1.25, -0.23, man);
    rifle.rotation.z = 0.6;
    scene.add(man);
    return { figure: man, move({ x, z, turn, walking, stride }: Guard) {
      man.position.set(x, walking ? Math.abs(Math.sin(stride * 4.4)) * 0.025 : 0, z);
      man.rotation.y = turn;
      const swing = walking ? Math.sin(stride * 4.4) : 0;
      legs.forEach(({ joint, hinge }, i) => {
        const side = i ? -swing : swing;
        joint.rotation.x = -side * 0.5;
        hinge.rotation.x = walking ? Math.max(0, -side) * 0.75 + 0.06 : 0.02;
      });
      arms.forEach(({ joint, hinge }, i) => {
        joint.rotation.x = (i ? swing : -swing) * -0.38;
        joint.rotation.z = i ? 0.09 : -0.09;
        hinge.rotation.x = -0.28;
      });
    } };
  };
  const dutch = standIn();
  // The real man takes over once his file is ready. If it never comes, the stand-in keeps walking.
  let real: Dutch | undefined, closed = false;
  person?.then(loadDutch).then(man => {
    if (closed) { man.close(); return; }
    real = man;
    dutch.figure.visible = false;
    scene.add(man.figure);
  }).catch((error: unknown) => { console.error("Dutch didn't load", error); });

  // The room is drawn to a hidden picture first, then the art style goes over it.
  const shot = new THREE.WebGLRenderTarget(4, 4, { samples: 2, type: THREE.HalfFloatType });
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

  // The crowd test: more of the same stand-in, and junk. Nobody gets three.js's own shortcut for crowds.
  const crowd: ReturnType<typeof standIn>[] = [];
  let junk = 0, junkPaint: Record<Junk["look"], THREE.MeshStandardMaterial> | undefined, chip: ReturnType<typeof watchChip> | undefined;
  const gl = renderer.getContext() as WebGL2RenderingContext;

  return {
    crowd: {
      fill(guards, pieces) {
        if (!chip) {
          chip = watchChip(gl);
          // The other two smooth edges with 4 samples, so for this test three.js does too.
          shot.dispose();
          shot.samples = 4;
        }
        while (crowd.length < guards) crowd.push(standIn());
        for (; junk < pieces; junk++) {
          const { x, z, turn, look } = junkAt(junk);
          const barrel = look === "barrel";
          junkPaint ??= { barrel: paint(rust, 0.5, 0.9), crate: paint(wood, 0, 0.9) };
          add(barrel ? shape("CylinderGeometry", BARREL.radius, BARREL.radius, BARREL.height, 16) : shape("BoxGeometry", CRATE, CRATE, CRATE), junkPaint[look], x, (barrel ? BARREL.height : CRATE) / 2, z).rotation.y = turn;
        }
      },
      ready: () => true,
      behind: () => chip?.behind() ?? 0,
      alive: () => !gl.isContextLost(),
    },
    draw(seconds, { x, z, turn, tilt, bob, style }) {
      const guard = guardAt(seconds);
      real?.pose(seconds, guard);
      dutch.move(guard);
      crowd.forEach((man, i) => { man.move(marcherAt(i, seconds)); });
      warning.intensity = 5 + 4 * Math.sin(seconds * 3);
      lamp.intensity = 150 * (Math.sin(seconds * 31) * Math.sin(seconds * 2.3) > 0.93 ? 0.72 : 1);
      camera.position.set(x, EYES + bob, z);
      camera.rotation.set(tilt, turn, 0);
      overlay.uniforms.style.value = style;
      overlay.uniforms.time.value = seconds % 10;
      renderer.setRenderTarget(shot);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(front, flat);
      chip?.sent();
    },
    resize(width, height) {
      const sharp = Math.min(window.devicePixelRatio || 1, 1.75);
      renderer.setPixelRatio(sharp);
      renderer.setSize(width, height, false);
      shot.setSize(Math.round(width * sharp), Math.round(height * sharp));
      overlay.uniforms.size.value.set(width, height);
      camera.aspect = width / height;
      camera.fov = width > height ? 62 : 78;
      camera.updateProjectionMatrix();
    },
    close() {
      closed = true;
      real?.close();
      chip?.stop();
      const drop = (part: THREE.Mesh) => { part.geometry?.dispose(); for (const material of [part.material].flat()) material?.dispose(); };
      scene.traverse(drop);
      front.traverse(drop);
      for (const map of [...copies, concrete, rust, steel, wood]) map.dispose();
      lamp.shadow.dispose?.();
      shot.dispose();
      const { geometries, textures } = renderer.info.memory;
      renderer.dispose();
      renderer.forceContextLoss();
      return geometries || textures ? `${geometries} shapes, ${textures} pictures` : "nothing";
    },
  };
}
