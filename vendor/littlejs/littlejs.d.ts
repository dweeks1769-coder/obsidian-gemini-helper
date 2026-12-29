/** Written by hand: only the parts of LittleJS 1.31.9 the test room uses. */
export interface Vector2 { x: number; y: number }
export interface Vector3 { x: number; y: number; z: number; set: (x: number, y: number, z: number) => Vector3 }
export interface Color { r: number; g: number; b: number; a: number }
export type TextureInfo = object;
export interface Mesh { scaleUVs: (scale: Vector2) => Mesh; dispose: () => void }
export interface EngineObject3D {
  pos3D: Vector3; rotation3D: Vector3; scale3D: Vector3; color: Color;
  emissive: number; specular: number; shininess: number; castShadow: boolean; receiveShadow: boolean;
  addChild: (child: EngineObject3D) => unknown; lookAt: (target: Vector3) => void;
}
export interface Light3D extends EngineObject3D { intensity: number; coneAngle: number; coneSoftness: number; glow: number }
export interface Render3DPlugin {
  camera: { pos: Vector3; rotation: Vector3; fov: number; near: number; far: number };
  sunColor: Color; ambientColor: Color; ambientGroundColor: Color | undefined; fogColor: Color | undefined; fogStart: number; fogEnd: number;
  smoothShading: boolean; shadows: boolean; shadowMapSize: number; shadowLight: Light3D | undefined; shadowBias: number;
}
export interface PostProcessPlugin { values: Record<string, number> }

export interface LittleJS {
  engineInit: (init: () => void) => Promise<void>;
  engineStep: (frames?: number) => void;
  setEngineManualStep: (on: boolean) => void;
  setSoundEnable: (on: boolean) => void;
  setCanvasPixelRatio: (ratio: number) => void;
  setCanvasClearColor: (color: Color) => void;
  setTilesPixelated: (on: boolean) => void;
  getContext: () => WebGL2RenderingContext | undefined;
  vec2: (x: number, y?: number) => Vector2;
  vec3: (x?: number, y?: number, z?: number) => Vector3;
  rgb: (r: number, g: number, b: number, a?: number) => Color;
  TextureInfo: new (image: HTMLCanvasElement, useWebGL?: boolean, wrap?: boolean, pixelated?: boolean) => TextureInfo;
  EngineObject3D: new (at?: Vector3, mesh?: Mesh, picture?: TextureInfo, color?: Color) => EngineObject3D;
  Light3D: new (at: Vector3, radius: number, color: Color, intensity?: number) => Light3D;
  Render3DPlugin: new () => Render3DPlugin;
  PostProcessPlugin: new (shader: string) => PostProcessPlugin;
  buildBox: (size: Vector3) => Mesh;
  buildGrid: (size: Vector2) => Mesh;
  buildSphere: (size: number, sides?: number, rings?: number) => Mesh;
  buildCapsule: (size: number, height: number, sides?: number, rings?: number) => Mesh;
  buildCylinder: (size: number, height: number, sides?: number) => Mesh;
  buildTorus: (size: number, tube: number, sides?: number, tubeSides?: number) => Mesh;
  buildLathe: (profile: [number, number][], sides?: number) => Mesh;
}
