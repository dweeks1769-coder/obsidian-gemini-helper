/* Only the parts the test room uses. */
export interface Vec3 { x: number; y: number; z: number; set(x: number, y: number, z: number): void }
export interface Texture { texture: GPUHandle }
export interface GPUHandle { destroy(): void }
export interface Engine {
  canvas: HTMLCanvasElement; format: string; scRT: Target;
  _device: { createBuffer(what: unknown): GPUHandle; createTexture(what: unknown): GPUHandle; lost: Promise<{ reason: string; message: string }> };
}
export interface Target { _descriptor: unknown }
export interface Task { name: string }
export interface PostTask extends Task { updateUniforms(): void }
export interface Material { baseColorFactor?: [number, number, number, number] }
export interface Node3D { position: Vec3; rotation: Vec3; scaling: Vec3; parent: Node3D | null }
export interface Mesh extends Node3D { material: Material; receiveShadows: boolean }
export interface Camera { position: Vec3; target: Vec3; fov: number; nearPlane: number; farPlane: number }
export interface Shadow { _depthTexture: GPUHandle; _shadowParamsUBO: GPUHandle; _shadowUBO: GPUHandle }
export interface Light { intensity: number; diffuse: [number, number, number]; shadowGenerator?: Shadow }
export interface SkyLight { intensity: number; diffuseColor: [number, number, number]; groundColor: [number, number, number] }
export interface Scene {
  camera: Camera | null; clearColor: { r: number; g: number; b: number; a: number };
  imageProcessing: { exposure: number; contrast: number; toneMappingEnabled: boolean; toneMapping?: { id: string; helpersWGSL: string; callWGSL: Shader } };
}
export interface Shape { positions: Float32Array; normals: Float32Array; uvs: Float32Array; indices: Uint32Array }
export type Shader = string & { readonly shader?: true };
type Three = [number, number, number];

export function createEngine(canvas: HTMLCanvasElement, options?: { msaaSamples?: 1 | 4; maxDevicePixelRatio?: number }): Promise<Engine>;
export function renderFrame(engine: Engine, milliseconds: number): void;
export function setEngineSize(engine: Engine, width: number, height: number): void;
export function disposeEngine(engine: Engine): void;
export function createRenderTarget(what: { lbl?: string; format?: string; dFormat?: string; samples: number; size: Engine | { width: number; height: number } }): Target;
export function disposeRenderTarget(target: Target): void;
export function createSceneContext(engine: Engine, options?: { defaultRenderTask?: boolean }): Scene;
export function addToScene(scene: Scene, thing: Node3D | Light | SkyLight | Camera): void;
export function disposeScene(scene: Scene): void;
export function registerSceneWithShadowSupport(scene: Scene): Promise<void>;
export function setFog(scene: Scene, fog: { mode: 0 | 1 | 2 | 3; density: number; start: number; end: number; color: Three }): void;
export function createTransformNode(name: string): Node3D;
export function createFreeCamera(position: { x: number; y: number; z: number }, target: { x: number; y: number; z: number }): Camera;
export function createHemisphericLight(direction?: Three, intensity?: number): SkyLight;
export function createPointLight(position: Three, intensity?: number): Light;
export function createSpotLight(position: Three, direction: Three, angle: number, exponent: number, intensity?: number): Light;
export function setLightIntensity(light: Light, intensity: number): void;
export function createPcfSpotlightShadowGenerator(engine: Engine, light: Light, options?: { mapSize?: number; bias?: number; near?: number; far?: number }): Shadow;
export function setShadowTaskCasterMeshes(shadow: Shadow, meshes: Mesh[]): void;
export function createRenderTask(what: { name: string; rt: Target; rst?: Target; clr?: boolean; clrColor?: { r: number; g: number; b: number; a: number } }, engine: Engine, scene: Scene): Task;
export function addTask(scene: Scene, task: Task): void;
export function createCustomPostProcessTask(what: { name?: string; sourceTexture: Target; targetTexture?: Target; fragmentWGSL: Shader; uniformWGSL?: Shader; uniformByteLength?: number; writeUniforms?: (data: Float32Array) => void }, engine: Engine, scene?: Scene): PostTask;
export function createMeshFromData(engine: Engine, name: string, positions: Float32Array, normals: Float32Array, indices: Uint32Array, uvs?: Float32Array): Mesh;
export function createBoxData(size: { width?: number; height?: number; depth?: number }): Shape;
export function createSphereData(size: { segments?: number; diameter?: number }): Shape;
export function createCylinderData(size: { height?: number; diameterTop?: number; diameterBottom?: number; tessellation?: number }): Shape;
export function createCapsuleData(size: { height?: number; radius?: number; tessellation?: number; capSubdivisions?: number }): Shape;
export function createTorusData(size: { diameter?: number; thickness?: number; tessellation?: number }): Shape;
export function createPbrMaterial(look: { baseColorTexture?: Texture; baseColorFactor?: [number, number, number, number]; metallicFactor?: number; roughnessFactor?: number }): Material;
export function setPbrUnlit(material: Material): void;
export function createDynamicTexture(engine: Engine, width: number, height: number, options?: { addressModeU?: string; addressModeV?: string; mipMaps?: boolean; srgb?: boolean }): Texture;
export function updateDynamicTexture(engine: Engine, texture: Texture, source: HTMLCanvasElement): void;
export function releaseTexture(texture: Texture): boolean;
export function wgsl(text: TemplateStringsArray, ...parts: (string | number)[]): Shader;
