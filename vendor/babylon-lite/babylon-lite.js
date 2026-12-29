var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/engine/typed-arrays.ts
var F32, F64, U32, U8;
var init_typed_arrays = __esm({
  "src/engine/typed-arrays.ts"() {
    "use strict";
    F32 = Float32Array;
    F64 = Float64Array;
    U32 = Uint32Array;
    U8 = Uint8Array;
  }
});

// src/math/_matrix-allocator.ts
function _defaultAllocate() {
  return new F32(16);
}
function allocateMat4() {
  return (_allocate ?? _defaultAllocate)();
}
function _setHpmAllocator(allocate) {
  _allocate = allocate;
}
var _allocate;
var init_matrix_allocator = __esm({
  "src/math/_matrix-allocator.ts"() {
    "use strict";
    init_typed_arrays();
  }
});

// src/engine/gpu-flags.ts
var TU, BU, SS, CW;
var init_gpu_flags = __esm({
  "src/engine/gpu-flags.ts"() {
    "use strict";
    TU = globalThis.GPUTextureUsage;
    BU = globalThis.GPUBufferUsage;
    SS = globalThis.GPUShaderStage;
    CW = globalThis.GPUColorWrite;
  }
});

// src/engine/render-target.ts
function resolveDirectRenderTargetSize(descriptor) {
  const size = descriptor.size;
  return "canvas" in size ? size.canvas : size;
}
function _createDirectRenderTarget(descriptor) {
  return _createRenderTargetState(descriptor);
}
function _createRenderTargetState(descriptor, resolveSize = resolveDirectRenderTargetSize) {
  return {
    _descriptor: descriptor,
    _resolveSize: resolveSize,
    _colorTexture: null,
    _colorView: null,
    _depthTexture: null,
    _depthView: null,
    _width: 0,
    _height: 0
  };
}
function createRenderTarget(descriptor) {
  const rt = _createRenderTargetState(descriptor);
  if ("surface" in descriptor.size) {
    _resolveRenderTargetSize(descriptor);
    rt._resolveSize = _resolveRenderTargetSize;
  }
  return rt;
}
function buildRenderTarget(rt, engine) {
  if (rt._eager) {
    rt._syncEager?.(engine);
    return;
  }
  disposeRenderTarget(rt);
  const desc = rt._descriptor;
  const size = (rt._resolveSize ?? resolveDirectRenderTargetSize)(desc);
  rt._width = size.width;
  rt._height = size.height;
  const device = engine._device;
  if (desc.format) {
    rt._colorTexture = device.createTexture(
      _createRenderTargetTextureDescriptor(desc, size, desc.format, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING | TU.COPY_SRC | TU.COPY_DST)
    );
    rt._colorView = rt._colorTexture.createView();
  }
  if (desc.dFormat) {
    rt._depthTexture = device.createTexture(_createRenderTargetTextureDescriptor(desc, size, desc.dFormat, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING));
    rt._depthView = rt._depthTexture.createView();
  }
}
function _createRenderTargetTextureDescriptor(descriptor, size, format, usage) {
  return {
    label: descriptor.lbl,
    size,
    format,
    sampleCount: descriptor.samples,
    usage
  };
}
function disposeRenderTarget(rt) {
  if (!rt || rt._eager && !rt._disposeAttachments) {
    return;
  }
  const color = rt._colorTexture;
  const depth = rt._depthTexture;
  rt._colorTexture = rt._depthTexture = null;
  rt._colorView = rt._depthView = null;
  rt._width = rt._height = 0;
  if (rt._disposeAttachments) {
    rt._disposeAttachments(color, depth);
  } else {
    try {
      color?.destroy();
    } finally {
      if (rt._ownsDepthTexture !== false) {
        depth?.destroy();
      }
    }
  }
}
function _resolveRenderTargetSize(desc) {
  const size = desc.size;
  if ("surface" in size) {
    const scale = size.scale;
    if (!Number.isFinite(scale) || scale <= 0) {
      throw new Error(`RenderTargetDescriptor.size.scale must be a positive finite number (got ${scale}).`);
    }
    const canvas = size.surface.canvas;
    return {
      width: Math.floor(canvas.width * scale) || 1,
      height: Math.floor(canvas.height * scale) || 1
    };
  }
  return "canvas" in size ? size.canvas : size;
}
var REVERSE_DEPTH_COMPARE;
var init_render_target = __esm({
  "src/engine/render-target.ts"() {
    "use strict";
    init_gpu_flags();
    REVERSE_DEPTH_COMPARE = "greater-equal";
  }
});

// src/engine/version.ts
var VERSION, _ENGINE_TAG;
var init_version = __esm({
  "src/engine/version.ts"() {
    "use strict";
    VERSION = true ? "1.48.0" : "0.1.0";
    _ENGINE_TAG = `Babylon Lite v${VERSION}`;
  }
});

// src/engine/surface.ts
function isDomCanvas(canvas) {
  return "clientWidth" in canvas;
}
function toSrgbFormat(format) {
  return format.endsWith("-srgb") ? format : `${format}-srgb`;
}
function _buildSurface(engine, canvas, options) {
  const context = canvas.getContext("webgpu");
  if (!context) {
    throw new Error("WebGPU context not available");
  }
  if (isDomCanvas(canvas)) {
    canvas.setAttribute("data-engine", _ENGINE_TAG);
  }
  const configureFormat = options?.format ?? navigator.gpu.getPreferredCanvasFormat();
  const renderFormat = options?.srgb ? toSrgbFormat(configureFormat) : configureFormat;
  const alphaMode = options?.alphaMode ?? "opaque";
  context.configure({ device: engine._device, format: configureFormat, alphaMode, viewFormats: [renderFormat] });
  const msaaSamples = options?.msaaSamples === 1 ? 1 : 4;
  const scRT = _createDirectRenderTarget({ lbl: "swapchain", format: renderFormat, samples: 1, size: { width: 0, height: 0 } });
  scRT._eager = true;
  return {
    engine,
    canvas,
    format: renderFormat,
    msaaSamples,
    scRT,
    maxDevicePixelRatio: options?.maxDevicePixelRatio ?? Infinity,
    _uniqueId: _nextSurfaceId++,
    _context: context,
    _configureFormat: configureFormat,
    _alphaMode: alphaMode,
    _renderingContexts: []
  };
}
function _refreshScRT(surface) {
  const tex = surface._context.getCurrentTexture();
  const swap = surface.scRT;
  swap._colorTexture = tex;
  swap._colorView = tex.createView({ format: surface.format });
  swap._width = tex.width;
  swap._height = tex.height;
}
function resizeSurface(surface) {
  const canvas = surface.canvas;
  if (!isDomCanvas(canvas)) {
    return;
  }
  const clientWidth = surface._w ?? canvas.clientWidth;
  const clientHeight = surface._h ?? canvas.clientHeight;
  if (!(clientWidth > 0 && clientHeight > 0)) {
    return;
  }
  const scale = Math.min(globalThis.devicePixelRatio || 1, surface.maxDevicePixelRatio);
  const w = clientWidth * scale | 0;
  const h = clientHeight * scale | 0;
  setSurfaceSize(surface, w, h);
}
function setSurfaceSize(surface, widthPx, heightPx) {
  const canvas = surface.canvas;
  const w = widthPx | 0;
  const h = heightPx | 0;
  if (!(w > 0 && h > 0)) {
    return;
  }
  if (w === canvas.width && h === canvas.height) {
    return;
  }
  canvas.width = w;
  canvas.height = h;
  surface.scRT._width = w;
  surface.scRT._height = h;
  for (const c of surface._renderingContexts) {
    c._resize?.();
  }
}
var _nextSurfaceId;
var init_surface = __esm({
  "src/engine/surface.ts"() {
    "use strict";
    init_render_target();
    init_version();
    _nextSurfaceId = 1;
  }
});

// src/engine/device.ts
function _getAdapterOptions() {
  return _adapterOptionsHook ? _adapterOptionsHook() : {};
}
async function createDevice(options) {
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance", ..._getAdapterOptions() });
  if (!adapter) {
    throw new Error("WebGPU adapter not available");
  }
  const features = OPTIONAL_DEVICE_FEATURES.filter((feature) => adapter.features.has(feature));
  const device = await adapter.requestDevice({
    requiredFeatures: _deviceFeaturesHook ? _deviceFeaturesHook(adapter, features, options) : features,
    requiredLimits: options?.requiredLimits
  });
  return { _device: device, _options: options };
}
var _adapterOptionsHook, _deviceFeaturesHook, OPTIONAL_DEVICE_FEATURES;
var init_device = __esm({
  "src/engine/device.ts"() {
    "use strict";
    _adapterOptionsHook = null;
    _deviceFeaturesHook = null;
    OPTIONAL_DEVICE_FEATURES = [
      "float32-filterable",
      "texture-compression-astc",
      "texture-compression-bc",
      "texture-compression-etc2",
      "texture-compression-unaligned",
      "timestamp-query",
      "primitive-index"
    ];
  }
});

// src/math/_mat4-storage-f64.ts
var mat4_storage_f64_exports = {};
__export(mat4_storage_f64_exports, {
  MAT4_STORAGE_F64_BUILD_TAG: () => MAT4_STORAGE_F64_BUILD_TAG,
  allocateF64Mat4: () => allocateF64Mat4
});
function allocateF64Mat4() {
  return new F64(16);
}
var MAT4_STORAGE_F64_BUILD_TAG;
var init_mat4_storage_f64 = __esm({
  "src/math/_mat4-storage-f64.ts"() {
    "use strict";
    init_typed_arrays();
    MAT4_STORAGE_F64_BUILD_TAG = "@@MAT4_STORAGE_F64@@";
    allocateF64Mat4[MAT4_STORAGE_F64_BUILD_TAG] = true;
  }
});

// src/light/types.ts
var MAX_LIGHTS, LIGHT_ENTRY_FLOATS;
var init_types = __esm({
  "src/light/types.ts"() {
    "use strict";
    MAX_LIGHTS = 16;
    LIGHT_ENTRY_FLOATS = 16;
  }
});

// src/large-world/floating-origin.ts
var floating_origin_exports = {};
__export(floating_origin_exports, {
  applyLightFoOffset: () => applyLightFoOffset,
  getFloatingOriginOffset: () => getFloatingOriginOffset,
  wrapRenderableForFO: () => wrapRenderableForFO
});
function getFloatingOriginOffset(scene) {
  const cam = scene.camera;
  if (!cam) {
    return { x: 0, y: 0, z: 0 };
  }
  const w = cam.worldMatrix;
  return { x: w[12], y: w[13], z: w[14] };
}
function applyLightFoOffset(data, scene) {
  const cam = scene.camera;
  const w = cam?.worldMatrix;
  if (!w) {
    return;
  }
  const ox = w[12];
  const oy = w[13];
  const oz = w[14];
  let count = 0;
  for (const light of scene.lights) {
    if (count >= MAX_LIGHTS) {
      break;
    }
    if (!light._writeLightUbo) {
      continue;
    }
    const o = 4 + count * LIGHT_ENTRY_FLOATS;
    const type = data[o + 3];
    if (type !== 1 && type !== 3) {
      const lw = light.worldMatrix;
      data[o] = lw[12] - ox;
      data[o + 1] = lw[13] - oy;
      data[o + 2] = lw[14] - oz;
    }
    count++;
  }
}
function wrapRenderableForFO(inner, scene, invalidate) {
  let _lastCameraVersion = -1;
  let _lastCamera;
  return () => {
    const cam = scene.camera;
    const cv = cam ? cam.worldMatrixVersion : -1;
    if (cv !== _lastCameraVersion || cam !== _lastCamera) {
      invalidate();
      _lastCameraVersion = cv;
      _lastCamera = cam;
    }
    inner();
  };
}
var init_floating_origin = __esm({
  "src/large-world/floating-origin.ts"() {
    "use strict";
    init_types();
  }
});

// src/large-world/pack-mat4-with-offset.ts
var pack_mat4_with_offset_exports = {};
__export(pack_mat4_with_offset_exports, {
  makePackMeshWorld: () => makePackMeshWorld,
  packMat4IntoF32WithOffset: () => packMat4IntoF32WithOffset
});
function packMat4IntoF32WithOffset(view, mat, offsetFloats, srcOffsetFloats, offsetX, offsetY, offsetZ) {
  const src = mat;
  const s = srcOffsetFloats;
  const o = offsetFloats;
  view[o + 0] = src[s + 0];
  view[o + 1] = src[s + 1];
  view[o + 2] = src[s + 2];
  view[o + 3] = src[s + 3];
  view[o + 4] = src[s + 4];
  view[o + 5] = src[s + 5];
  view[o + 6] = src[s + 6];
  view[o + 7] = src[s + 7];
  view[o + 8] = src[s + 8];
  view[o + 9] = src[s + 9];
  view[o + 10] = src[s + 10];
  view[o + 11] = src[s + 11];
  view[o + 12] = src[s + 12] - offsetX;
  view[o + 13] = src[s + 13] - offsetY;
  view[o + 14] = src[s + 14] - offsetZ;
  view[o + 15] = src[s + 15];
}
function makePackMeshWorld(scene) {
  return (view, mat, offsetFloats, srcOffsetFloats) => {
    const cam = scene.camera;
    if (!cam) {
      packMat4IntoF32WithOffset(view, mat, offsetFloats, srcOffsetFloats, 0, 0, 0);
      return;
    }
    const w = cam.worldMatrix;
    packMat4IntoF32WithOffset(view, mat, offsetFloats, srcOffsetFloats, w[12], w[13], w[14]);
  };
}
var init_pack_mat4_with_offset = __esm({
  "src/large-world/pack-mat4-with-offset.ts"() {
    "use strict";
  }
});

// src/engine/engine.ts
function bumpVisibilityEpoch() {
  _vis = _vis + 1 | 0;
}
function isRenderingContextRegistered(surface, context) {
  return surface._renderingContexts.indexOf(context) !== -1;
}
function registerRenderingContext(surface, context) {
  if (surface._renderingContexts.indexOf(context) !== -1) {
    return false;
  }
  surface._renderingContexts.push(context);
  return true;
}
function unregisterRenderingContext(surface, context) {
  const list = surface._renderingContexts;
  const i = list.indexOf(context);
  if (i === -1) {
    return false;
  }
  list.splice(i, 1);
  return true;
}
async function createEngine(canvas, options) {
  const useHpm = !!options?.useHighPrecisionMatrix;
  const useFO = !!options?.useFloatingOrigin;
  if (useFO && !useHpm) {
    throw new Error("Babylon Lite: useFloatingOrigin requires useHighPrecisionMatrix on the engine.");
  }
  if (useHpm) {
    const { allocateF64Mat4: allocateF64Mat42 } = await Promise.resolve().then(() => (init_mat4_storage_f64(), mat4_storage_f64_exports));
    _setHpmAllocator(allocateF64Mat42);
  }
  let _wrapRenderableForFO;
  let _makePackMeshWorld;
  let _applyLightFoOffset;
  if (useFO) {
    const [{ wrapRenderableForFO: wrapRenderableForFO2, applyLightFoOffset: applyLightFoOffset2 }, { makePackMeshWorld: makePackMeshWorld2 }] = await Promise.all([
      Promise.resolve().then(() => (init_floating_origin(), floating_origin_exports)),
      Promise.resolve().then(() => (init_pack_mat4_with_offset(), pack_mat4_with_offset_exports))
    ]);
    _wrapRenderableForFO = wrapRenderableForFO2;
    _makePackMeshWorld = makePackMeshWorld2;
    _applyLightFoOffset = applyLightFoOffset2;
  }
  const deviceContext = options?.device ?? await createDevice(options);
  if (deviceContext._claimed) {
    throw new Error("A DeviceContext can be used by only one engine and not after disposeDevice.");
  }
  console.log(`${_ENGINE_TAG} - WebGPU engine`);
  const engine = { _device: deviceContext._device };
  const surfaces = [engine];
  Object.assign(
    engine,
    {
      surfaces,
      // public readonly view of `_surfaces` (same underlying array)
      _surfaces: surfaces,
      device: deviceContext,
      drawCallCount: 0,
      gpuFrameTimeMs: 0,
      useHighPrecisionMatrix: useHpm,
      useFloatingOrigin: useFO,
      _animFrameId: 0,
      _renderFn: null,
      _currentEncoder: void 0,
      _currentDelta: 0,
      _cbs: [],
      _wrapRenderableForFO,
      _makePackMeshWorld,
      _applyLightFoOffset
    },
    _buildSurface(engine, canvas, options)
  );
  resizeSurface(engine);
  _refreshScRT(engine);
  deviceContext._claimed = true;
  return engine;
}
function setEngineSize(engine, widthPx, heightPx) {
  setSurfaceSize(engine, widthPx, heightPx);
}
function stopEngine(engine) {
  if (engine._animFrameId) {
    cancelAnimationFrame(engine._animFrameId);
  }
  engine._animFrameId = 0;
  engine._renderFn = null;
  engine._flushGpuRetirements?.(engine);
}
function renderFrame(engine, delta, surfaces = engine.surfaces) {
  if (surfaces !== engine.surfaces) {
    for (let i = surfaces.length; i--; ) {
      if (surfaces[i].engine !== engine) {
        throw new Error("renderFrame: surface belongs to a different engine.");
      }
    }
  }
  _renderFrame(engine, delta, surfaces);
}
function _renderFrame(engine, delta, surfaces = engine._surfaces) {
  let total = 0;
  for (let i = surfaces.length; i--; ) {
    total += surfaces[i]._renderingContexts.length;
  }
  if (!total) {
    engine.drawCallCount = 0;
    return engine._flushGpuRetirements?.(engine);
  }
  const encoder = engine._device.createCommandEncoder({ label: "frame" });
  engine._currentEncoder = encoder;
  engine._currentDelta = delta;
  let submitted = false;
  try {
    engine._gpuTimerBegin?.(encoder);
    total = 0;
    for (let i = 0; i < surfaces.length; i++) {
      const surface = surfaces[i];
      surface._capturePreFrame?.(surface);
      _refreshScRT(surface);
      const ctxs = surface._renderingContexts;
      for (let j = 0; j < ctxs.length; j++) {
        const s = ctxs[j];
        s._update();
        total += s._drawCallsPre + s._record();
      }
    }
    const finalEncoder = engine._currentEncoder;
    for (let i = 0; i < surfaces.length; i++) {
      const surface = surfaces[i];
      surface._captureService?.(surface, finalEncoder);
    }
    engine._gpuTimerEnd?.(finalEncoder);
    engine._cbs[0] = finalEncoder.finish();
    engine._device.queue.submit(engine._cbs);
    submitted = true;
    engine._flushGpuRetirements?.(engine);
    engine.drawCallCount = total;
    engine._gpuTimerResolve?.();
  } finally {
    engine._currentEncoder = void 0;
    engine._finishOptionalFrame?.(submitted);
  }
}
var _vis;
var init_engine = __esm({
  "src/engine/engine.ts"() {
    "use strict";
    init_matrix_allocator();
    init_surface();
    init_version();
    init_device();
    _vis = 0;
  }
});

// src/engine/gpu-resource-retirement.ts
function runBatch(batch) {
  runGpuResourceCallbacks(batch.splice(0));
}
function runGpuResourceCallbacks(disposers) {
  for (const retire of disposers) {
    try {
      retire();
    } catch (error) {
      console.error("GPU resource retirement failed.", error);
    }
  }
}
function retireGpuResources(engine, retirement) {
  engine._flushGpuRetirements ??= flushGpuResourceRetirements;
  (engine._retirements ??= []).push(retirement);
}
function retireGpuResourceBatch(engine, disposers) {
  if (!disposers.length) {
    return;
  }
  const batch = disposers.slice();
  retireGpuResources(engine, () => runGpuResourceCallbacks(batch));
}
function flushGpuResourceRetirements(engine) {
  const batch = engine._retirements;
  if (!batch) {
    return;
  }
  engine._retirements = null;
  const inFlight = engine._retiring ??= /* @__PURE__ */ new Set();
  inFlight.add(batch);
  queueMicrotask(() => {
    void engine._device.queue.onSubmittedWorkDone().then(() => {
      inFlight.delete(batch);
      runBatch(batch);
    }).catch(() => void 0);
  });
}
function disposeGpuResourceRetirements(engine) {
  const batch = engine._retirements;
  const inFlight = engine._retiring;
  engine._retirements = null;
  engine._retiring = null;
  if (batch) {
    runBatch(batch);
  }
  inFlight?.forEach(runBatch);
}
var init_gpu_resource_retirement = __esm({
  "src/engine/gpu-resource-retirement.ts"() {
    "use strict";
  }
});

// src/scene/scene-runtime-build-hooks.ts
var scene_runtime_build_hooks_exports = {};
__export(scene_runtime_build_hooks_exports, {
  X: () => X,
  installRuntimeBuilds: () => installRuntimeBuilds,
  retireMeshRenderable: () => retireMeshRenderable
});
function holdPendingDisposers(state, mesh, disposers) {
  state.pendingDisposers.set(mesh, disposers);
}
function releasePendingDisposers(state, mesh, disposers) {
  if (disposers && state.pendingDisposers.get(mesh) === disposers) {
    state.pendingDisposers.delete(mesh);
  }
}
function X(scene, builder, work) {
  if (scene._z) {
    return Promise.resolve(void 0);
  }
  return (scene._runtimeBuilds ?? installRuntimeBuilds(scene)).exclusive(builder, work);
}
function installRuntimeBuilds(scene) {
  const state = {
    disposed: false,
    error: null,
    active: /* @__PURE__ */ new Set(),
    chains: /* @__PURE__ */ new WeakMap(),
    generations: /* @__PURE__ */ new WeakMap(),
    installed: /* @__PURE__ */ new WeakMap(),
    installedMeshes: /* @__PURE__ */ new Set(),
    pendingDisposers: /* @__PURE__ */ new WeakMap(),
    tail: null
  };
  const pbrState = scene;
  const hooks = {
    queue: (builder, mesh) => {
      const generation = (state.generations.get(mesh) ?? 0) + 1;
      const material = mesh.material;
      state.generations.set(mesh, generation);
      const previous = state.chains.get(mesh);
      const waits = [state.tail, _builderTails?.get(builder)].filter((wait) => !!wait);
      let release2 = () => void 0;
      const reservation = new Promise((resolve) => {
        release2 = resolve;
      });
      state.tail = reservation;
      (_builderTails ??= /* @__PURE__ */ new WeakMap()).set(builder, reservation);
      const request = (previous ? previous.catch(() => void 0) : Promise.resolve()).then(() => Promise.all(waits)).then(() => materializeRuntimeMesh(scene, state, builder, mesh, material, generation)).catch((error) => {
        if (isLiveRequest(scene, state, builder, mesh, material, generation)) {
          state.error = error instanceof Error ? error : new Error("Runtime mesh build failed", { cause: error });
        }
        throw error;
      }).finally(() => {
        release2();
        if (state.tail === reservation) {
          state.tail = null;
        }
        if (_builderTails?.get(builder) === reservation) {
          _builderTails.delete(builder);
        }
      });
      const tracked = request.finally(() => {
        if (state.chains.get(mesh) === tracked) {
          state.chains.delete(mesh);
        }
      });
      state.chains.set(mesh, tracked);
      return hooks.track(tracked);
    },
    all: () => Promise.all(state.active).then(() => void 0),
    track: (promise) => {
      const tracked = promise.finally(() => state.active.delete(tracked));
      state.active.add(tracked);
      return Promise.all(state.active).then(() => void 0);
    },
    base: (builder, rebuild) => {
      const runtime = _runtimeRebuilders?.get(builder);
      if (runtime) {
        runtime.bases.set(scene, rebuild);
      }
      return runtime?.dispatch ?? rebuild;
    },
    get w() {
      return !!state.tail;
    },
    pendingDisposers: (mesh) => state.pendingDisposers.get(mesh),
    holdPendingDisposers: (mesh, disposers) => holdPendingDisposers(state, mesh, disposers),
    releasePendingDisposers: (mesh, disposers) => releasePendingDisposers(state, mesh, disposers),
    reset: (mesh) => {
      resetRuntimeRebuild(scene, state, mesh);
      pbrState._pbrMeshGeomContexts?.delete(mesh);
    },
    remove: (mesh) => {
      state.generations.set(mesh, (state.generations.get(mesh) ?? 0) + 1);
      state.chains.delete(mesh);
      clearRuntimeRebuild(scene, state, mesh);
      pbrState._pbrMeshGeomContexts?.delete(mesh);
    },
    dropBase: (builder) => {
      const runtime = _runtimeRebuilders?.get(builder);
      if (runtime) {
        runtime.bases.delete(scene);
        runtime.scenes.delete(scene);
      }
    },
    wait: async (meshes) => {
      const pending = /* @__PURE__ */ new Set();
      for (const mesh of meshes) {
        const task = state.chains.get(mesh);
        if (task) {
          pending.add(task);
        }
      }
      await Promise.all(pending);
    },
    inFlight: () => state.tail ? [...state.active, state.tail] : [...state.active],
    _e: (clear = true) => {
      if (state.error) {
        const error = state.error;
        if (clear) {
          state.error = null;
        }
        throw error;
      }
    },
    _x: (error) => {
      state.error = error instanceof Error ? error : new Error("Runtime mesh build failed", { cause: error });
    },
    _d: () => state.disposed,
    exclusive: (builder, work) => {
      const waits = [];
      if (state.tail) {
        waits.push(state.tail);
      }
      const builderTail = _builderTails?.get(builder);
      if (builderTail) {
        waits.push(builderTail);
      }
      const task = Promise.all(waits).then(work);
      const tail = task.then(
        () => void 0,
        () => void 0
      );
      state.tail = tail;
      (_builderTails ??= /* @__PURE__ */ new WeakMap()).set(builder, tail);
      void tail.then(() => {
        if (state.tail === tail) {
          state.tail = null;
        }
        if (_builderTails?.get(builder) === tail) {
          _builderTails.delete(builder);
        }
      });
      return task;
    }
  };
  scene._runtimeBuilds = hooks;
  (scene._beforeRender ??= []).push(() => {
    hooks._e();
  });
  scene._disposables.push(() => {
    state.disposed = true;
    state.active.clear();
    for (const mesh of state.installedMeshes) {
      resetRuntimeRebuild(scene, state, mesh);
    }
    for (const builder of scene._groups.keys()) {
      _runtimeRebuilders?.get(builder)?.bases.delete(scene);
    }
    scene._runtimeBuilds = void 0;
    pbrState._pbrMeshGeomContexts = void 0;
  });
  return hooks;
}
async function materializeRuntimeMesh(scene, state, builder, mesh, material, generation) {
  if (!isLiveRequest(scene, state, builder, mesh, material, generation)) {
    return;
  }
  const previousDisposers = scene._meshDisposables.get(mesh);
  if (previousDisposers) {
    scene._meshDisposables.delete(mesh);
    holdPendingDisposers(state, mesh, previousDisposers);
  }
  const previousRebuild = builder._rebuildSingle;
  const runtimeRebuilder = _runtimeRebuilders?.get(builder);
  const previousSceneBase = runtimeRebuilder?.bases.get(scene) ?? scene._groups.get(builder)?.r;
  const hadBuiltGroup = !!scene._groups.get(builder)?.r;
  const disposableStart = scene._disposables.length;
  const pbrState = scene;
  const previousPbrContext = pbrState._pbrGeomContext;
  let builtPbrContext;
  let result;
  try {
    result = await builder(scene, [mesh]);
    builtPbrContext = pbrState._pbrGeomContext;
  } catch (error) {
    discardMeshBuild(scene, state, mesh, previousDisposers);
    discardDisposedSceneCallbacks(scene, state);
    if (!isLiveRequest(scene, state, builder, mesh, material, generation)) {
      return;
    }
    throw error;
  } finally {
    builder._rebuildSingle = previousRebuild;
    if (builder._materialFamily === "pbr" && hadBuiltGroup) {
      pbrState._pbrGeomContext = previousPbrContext;
    }
  }
  if (!isLiveRequest(scene, state, builder, mesh, material, generation)) {
    discardMeshBuild(scene, state, mesh, previousDisposers);
    discardDisposedSceneCallbacks(scene, state);
    return;
  }
  retireMeshRenderable(scene, mesh, previousDisposers);
  releasePendingDisposers(state, mesh, previousDisposers);
  scene._renderables.push(...result.renderables);
  const runtimeGroup = scene._groups.get(builder);
  if (runtimeGroup) {
    runtimeGroup.o = [...(runtimeGroup.o ?? []).filter((renderable) => renderable.mesh !== mesh), ...result.renderables];
  }
  if (result.updater) {
    scene._uniformUpdaters.push(result.updater);
  }
  if (hadBuiltGroup) {
    dedupeGroupCleanup(scene, disposableStart);
  }
  if (builder._materialFamily === "pbr" && hadBuiltGroup && builtPbrContext) {
    (pbrState._pbrMeshGeomContexts ??= /* @__PURE__ */ new WeakMap()).set(mesh, builtPbrContext);
  }
  installRuntimeRebuild(scene, state, builder, mesh, result.rebuildSingle, hadBuiltGroup ? previousSceneBase : result.rebuildSingle);
  mesh._renderableGen = -~mesh._renderableGen;
  const group = scene._groups.get(builder);
  if (group && !hadBuiltGroup) {
    group.r = result.rebuildSingle;
  }
  scene._renderables.sort(byOrder);
  scene._renderableVersion++;
  scene._materialEpoch++;
}
function retireMeshRenderable(scene, mesh, disposers) {
  for (let i = scene._renderables.length - 1; i >= 0; i--) {
    if (scene._renderables[i].mesh === mesh) {
      scene._renderables.splice(i, 1);
    }
  }
  if (disposers) {
    for (const dispose of disposers) {
      const lifetimeIndex = scene._disposables.indexOf(dispose);
      if (lifetimeIndex >= 0) {
        scene._disposables.splice(lifetimeIndex, 1);
      }
      const packet = dispose.p;
      if (packet) {
        packet._disposed = true;
        const owner = packet._owner;
        if (owner) {
          const index = owner.indexOf(packet);
          if (index >= 0) {
            owner.splice(index, 1);
          }
          packet._owner = void 0;
          if (owner.length === 0) {
            packet._onOwnerEmpty?.();
          }
        } else {
          packet._onOwnerEmpty?.();
        }
        if (packet._onOwnerEmpty) {
          packet._onOwnerEmpty = void 0;
        }
      }
    }
    retireGpuResources(scene.surface.engine, () => {
      for (const dispose of disposers) {
        dispose();
      }
    });
  }
}
function installRuntimeRebuild(scene, state, builder, mesh, rebuild, sceneBase) {
  let runtime = _runtimeRebuilders?.get(builder);
  if (!runtime) {
    const scenes = /* @__PURE__ */ new WeakMap();
    const bases = /* @__PURE__ */ new WeakMap();
    const dispatch = (targetScene, targetMesh, override, resources) => {
      const specialized = scenes.get(targetScene)?.get(targetMesh);
      if (specialized) {
        return specialized(targetScene, targetMesh, override, resources);
      }
      const base = bases.get(targetScene) ?? targetScene._groups.get(builder)?.r;
      if (base) {
        return base(targetScene, targetMesh, override, resources);
      }
      throw new Error("Material group has not completed its initial build");
    };
    runtime = { bases, dispatch, scenes };
    (_runtimeRebuilders ??= /* @__PURE__ */ new WeakMap()).set(builder, runtime);
  }
  let meshes = runtime.scenes.get(scene);
  if (!meshes) {
    meshes = /* @__PURE__ */ new WeakMap();
    runtime.scenes.set(scene, meshes);
  }
  meshes.set(mesh, rebuild);
  if (!runtime.bases.has(scene)) {
    runtime.bases.set(scene, sceneBase ?? rebuild);
  }
  const group = scene._groups.get(builder);
  if (group) {
    group.r = runtime.dispatch;
  }
  let installed = state.installed.get(mesh);
  if (!installed) {
    installed = /* @__PURE__ */ new Set();
    state.installed.set(mesh, installed);
  }
  installed.add(builder);
  state.installedMeshes.add(mesh);
}
function clearRuntimeRebuild(scene, state, mesh) {
  const builders = state.installed.get(mesh);
  if (builders) {
    for (const builder of builders) {
      _runtimeRebuilders?.get(builder)?.scenes.get(scene)?.delete(mesh);
    }
    state.installed.delete(mesh);
    state.installedMeshes.delete(mesh);
  }
}
function resetRuntimeRebuild(scene, state, mesh) {
  clearRuntimeRebuild(scene, state, mesh);
}
function isLiveRequest(scene, state, builder, mesh, material, generation) {
  return !state.disposed && state.generations.get(mesh) === generation && scene.meshes.includes(mesh) && mesh.material === material && material._buildGroup === builder;
}
function discardMeshBuild(scene, state, mesh, previousDisposers) {
  const builtDisposers = scene._meshDisposables.get(mesh);
  if (builtDisposers && builtDisposers !== previousDisposers) {
    scene._meshDisposables.delete(mesh);
    for (const dispose of builtDisposers) {
      dispose();
    }
  }
  if (previousDisposers) {
    if (scene.meshes.includes(mesh)) {
      scene._meshDisposables.set(mesh, previousDisposers);
    } else if (state.disposed) {
      for (const dispose of previousDisposers) {
        dispose();
      }
    } else {
      retireGpuResources(scene.surface.engine, () => {
        for (const dispose of previousDisposers) {
          dispose();
        }
      });
    }
  }
  releasePendingDisposers(state, mesh, previousDisposers);
}
function discardDisposedSceneCallbacks(scene, state) {
  if (!state.disposed) {
    return;
  }
  const callbacks = scene._disposables.splice(0);
  for (const dispose of callbacks) {
    dispose();
  }
}
function dedupeGroupCleanup(scene, start) {
  const existing = new Set(scene._disposables.slice(0, start));
  for (let i = scene._disposables.length - 1; i >= start; i--) {
    if (existing.has(scene._disposables[i])) {
      scene._disposables.splice(i, 1);
    }
  }
}
var byOrder, _builderTails, _runtimeRebuilders;
var init_scene_runtime_build_hooks = __esm({
  "src/scene/scene-runtime-build-hooks.ts"() {
    "use strict";
    init_gpu_resource_retirement();
    byOrder = (a, b) => a.order - b.order;
    _builderTails = null;
    _runtimeRebuilders = null;
  }
});

// src/scene/scene-material-group.ts
function getMaterialGroup(ctx, build) {
  let group = ctx._groups.get(build);
  if (!group) {
    group = [];
    ctx._groups.set(build, group);
    if (!ctx._built) {
      ctx._deferredBuilders.push(async () => {
        for (let i = group.length; i--; ) {
          if (group[i].material?._buildGroup !== build) {
            group.splice(i, 1);
          }
        }
        if (!group[0]) {
          ctx._groups.delete(build);
          return;
        }
        const result = await build(ctx, group);
        ctx._renderables.push(...result.renderables);
        group.o = result.renderables;
        if (result.updater) {
          ctx._uniformUpdaters.push(result.updater);
        }
        group.r = result.rebuildSingle;
      });
    }
  }
  return group;
}
var init_scene_material_group = __esm({
  "src/scene/scene-material-group.ts"() {
    "use strict";
  }
});

// src/scene/scene-rebuild.ts
var scene_rebuild_exports = {};
__export(scene_rebuild_exports, {
  rebuildScenePbrPipelines: () => rebuildScenePbrPipelines,
  rebuildSceneRenderables: () => rebuildSceneRenderables
});
async function rebuildScenePbrPipelines(scene, force = false) {
  await rebuildSceneGroups(scene, "pbr", force);
}
async function rebuildSceneRenderables(scene) {
  await rebuildSceneGroups(scene, void 0, false);
}
async function rebuildSceneGroups(scene, family, force) {
  const ctx = scene;
  if (!ctx._built && !force) {
    return;
  }
  const generation = ctx._lightListVersion ?? 0;
  const engine = ctx.surface.engine;
  const retireOld = (disposers) => {
    if (ctx._z) {
      disposers.forEach((dispose) => dispose());
    } else {
      retireGpuResources(engine, () => disposers.forEach((dispose) => dispose()));
    }
  };
  let changed = false;
  let aborted = false;
  let completed = false;
  let rearmed = false;
  try {
    for (let pass = 1; ; pass++) {
      if (family !== void 0) {
        await rebuildEachGroup();
        break;
      }
      reconcileGroups(ctx);
      await rebuildEachGroup();
      if (!membershipDrifted(ctx)) {
        break;
      }
      if (pass >= MAX_RECONCILE_PASSES) {
        ctx._rebuildHook = rearmRebuild;
        rearmed = true;
        aborted = true;
        break;
      }
    }
    completed = true;
  } finally {
    if (changed) {
      ctx._renderables.sort(byOrder2);
      ctx._renderableVersion++;
      ctx._materialEpoch++;
      if (ctx._built) {
        ctx._frameGraph.build();
      }
    }
    if (family === void 0 && completed && !aborted && (ctx._lightListVersion ?? 0) === generation) {
      const pending = ctx._pendingTopologyRetirements?.splice(0);
      if (pending?.length) {
        retireOld(pending);
      }
      if (!rearmed) {
        ctx._rebuildHook = void 0;
      }
    }
  }
  async function rebuildEachGroup() {
    for (const [builder, meshes] of ctx._groups) {
      if (family !== void 0 && builder._materialFamily !== family) {
        continue;
      }
      if (meshes.length === 0) {
        if (meshes.o || meshes.r) {
          dropGroupOutput(builder, meshes);
          changed = true;
        }
        continue;
      }
      const runtime = ctx._runtimeBuilds;
      await runtime?.wait(meshes);
      let unstable = false;
      const rebuild = async () => {
        const buildHooks = ctx._runtimeBuilds;
        const groupMeshes = [...meshes].filter((mesh) => ctx.meshes.includes(mesh) && mesh.material?._buildGroup === builder);
        if (groupMeshes.length === 0) {
          dropGroupOutput(builder, meshes);
          return;
        }
        const hadBuiltGroup = !!meshes.r;
        const cleanupStart = ctx._disposables.length;
        const oldByMesh = /* @__PURE__ */ new Map();
        const materials = new Map(groupMeshes.map((mesh) => [mesh, mesh.material]));
        for (const mesh of groupMeshes) {
          const disposers = ctx._meshDisposables.get(mesh);
          if (disposers) {
            oldByMesh.set(mesh, disposers);
            ctx._meshDisposables.delete(mesh);
            buildHooks?.holdPendingDisposers(mesh, disposers);
          }
        }
        let result;
        let transmission;
        ctx._p = (value) => {
          transmission = value;
          return true;
        };
        try {
          result = await builder(ctx, groupMeshes);
        } catch (error) {
          transmission?.[1]();
          for (const mesh of groupMeshes) {
            const previous = oldByMesh.get(mesh);
            const built = ctx._meshDisposables.get(mesh);
            if (built && built !== previous) {
              for (const dispose of built) {
                dispose();
              }
            }
            const live = ctx.meshes.includes(mesh) && mesh.material === materials.get(mesh) && mesh.material?._buildGroup === builder && meshes.includes(mesh);
            if (previous && live) {
              ctx._meshDisposables.set(mesh, previous);
            } else {
              ctx._meshDisposables.delete(mesh);
              if (previous) {
                retireOld(previous);
              }
            }
            if (previous) {
              buildHooks?.releasePendingDisposers(mesh, previous);
            }
          }
          throw error;
        } finally {
          delete ctx._p;
        }
        if (ctx._z || runtime?._d()) {
          transmission?.[1]();
          for (const mesh of groupMeshes) {
            const built = ctx._meshDisposables.get(mesh);
            const previous = oldByMesh.get(mesh);
            if (built && built !== previous) {
              for (const dispose of built) {
                dispose();
              }
            }
            ctx._meshDisposables.delete(mesh);
          }
          for (const dispose of ctx._disposables.splice(0)) {
            dispose();
          }
          const oldDisposers2 = [...oldByMesh.values()].flat();
          retireOld(oldDisposers2);
          for (const [mesh, disposers] of oldByMesh) {
            buildHooks?.releasePendingDisposers(mesh, disposers);
          }
          return;
        }
        transmission?.[0]();
        builder._rebuildSingle = result.rebuildSingle;
        meshes.r = ctx._runtimeBuilds?.base(builder, result.rebuildSingle) ?? result.rebuildSingle;
        if (result._w !== void 0) {
          meshes._w = result._w;
        }
        if (hadBuiltGroup) {
          dedupeGroupCleanup2(ctx, cleanupStart);
        }
        const liveMeshes = new Set(
          groupMeshes.filter(
            (mesh) => ctx.meshes.includes(mesh) && mesh.material === materials.get(mesh) && mesh.material?._buildGroup === builder && meshes.includes(mesh)
          )
        );
        if (liveMeshes.size !== groupMeshes.length && result.renderables.some((renderable) => !renderable.mesh)) {
          for (const mesh of groupMeshes) {
            const built = ctx._meshDisposables.get(mesh);
            const previous = oldByMesh.get(mesh);
            if (built && built !== previous) {
              for (const dispose of built) {
                dispose();
              }
            }
            if (previous && ctx.meshes.includes(mesh)) {
              ctx._meshDisposables.set(mesh, previous);
            } else {
              ctx._meshDisposables.delete(mesh);
              if (previous) {
                retireOld(previous);
              }
            }
            if (previous) {
              buildHooks?.releasePendingDisposers(mesh, previous);
            }
          }
          unstable = true;
          return;
        }
        const rebuiltMaterials = /* @__PURE__ */ new Set();
        for (const mesh of groupMeshes) {
          if (!liveMeshes.has(mesh)) {
            const previous = oldByMesh.get(mesh);
            const built = ctx._meshDisposables.get(mesh);
            if (built && built !== previous) {
              for (const dispose of built) {
                dispose();
              }
            }
            if (previous && ctx.meshes.includes(mesh)) {
              ctx._meshDisposables.set(mesh, previous);
              oldByMesh.delete(mesh);
              buildHooks?.releasePendingDisposers(mesh, previous);
            } else {
              ctx._meshDisposables.delete(mesh);
            }
            continue;
          }
          rebuiltMaterials.add(mesh.material);
          mesh._renderableGen = -~mesh._renderableGen;
          ctx._runtimeBuilds?.reset(mesh);
        }
        for (const material of rebuiltMaterials) {
          material._csmGen = (material._csmGen ?? 0) + 1;
        }
        const stale = meshes.o;
        const staleSet = stale?.length ? new Set(stale) : null;
        for (let i = ctx._renderables.length - 1; i >= 0; i--) {
          const existing = ctx._renderables[i];
          if (liveMeshes.has(existing.mesh) || staleSet?.has(existing)) {
            ctx._renderables.splice(i, 1);
          }
        }
        const kept = result.renderables.filter((renderable) => !renderable.mesh || liveMeshes.has(renderable.mesh));
        ctx._renderables.push(...kept);
        meshes.o = kept;
        const oldDisposers = [...oldByMesh.values()].flat();
        retireOld(oldDisposers);
        for (const [mesh, disposers] of oldByMesh) {
          buildHooks?.releasePendingDisposers(mesh, disposers);
        }
      };
      const MAX_ATTEMPTS = 3;
      for (let attempt = 1; ; attempt++) {
        unstable = false;
        const hooks = ctx._runtimeBuilds;
        if (hooks) {
          if (!ctx._z) {
            await hooks.exclusive(builder, rebuild);
          }
        } else {
          await (await Promise.resolve().then(() => (init_scene_runtime_build_hooks(), scene_runtime_build_hooks_exports))).X(ctx, builder, rebuild);
        }
        if (ctx._z || runtime?._d()) {
          aborted = true;
          return;
        }
        if (!unstable) {
          break;
        }
        if (attempt >= MAX_ATTEMPTS) {
          dropGroupOutput(builder, meshes);
          ctx._rebuildHook = rearmRebuild;
          rearmed = true;
          aborted = true;
          break;
        }
      }
      if (unstable) {
        changed = true;
        continue;
      }
      changed = true;
    }
  }
  function membershipDrifted(scene2) {
    for (const mesh of scene2.meshes) {
      const build = mesh.material?._buildGroup;
      if (build && !scene2._groups.get(build)?.includes(mesh)) {
        return true;
      }
    }
    return false;
  }
  function reconcileGroups(scene2) {
    const wanted = /* @__PURE__ */ new Map();
    for (const mesh of scene2.meshes) {
      const build = mesh.material?._buildGroup;
      if (!build) {
        continue;
      }
      const list = wanted.get(build);
      if (list) {
        list.push(mesh);
      } else {
        wanted.set(build, [mesh]);
      }
    }
    for (const [build, group] of scene2._groups) {
      const next = wanted.get(build) ?? [];
      if (group.length !== next.length || next.some((mesh, i) => group[i] !== mesh)) {
        group.length = 0;
        group.push(...next);
      }
      wanted.delete(build);
    }
    for (const [build, next] of wanted) {
      const group = next;
      scene2._groups.set(build, group);
    }
  }
  function dropGroupOutput(builder, meshes) {
    const owned = meshes.o;
    if (owned?.length) {
      const ownedSet = new Set(owned);
      for (let i = ctx._renderables.length - 1; i >= 0; i--) {
        if (ownedSet.has(ctx._renderables[i])) {
          ctx._renderables.splice(i, 1);
        }
      }
    }
    meshes.o = void 0;
    meshes.r = void 0;
    ctx._runtimeBuilds?.dropBase(builder);
    ctx._rebuildHook = rearmRebuild;
    rearmed = true;
  }
  function dedupeGroupCleanup2(scene2, start) {
    const existing = new Set(scene2._disposables.slice(0, start));
    for (let i = scene2._disposables.length - 1; i >= start; i--) {
      if (existing.has(scene2._disposables[i])) {
        scene2._disposables.splice(i, 1);
      }
    }
  }
}
var byOrder2, MAX_RECONCILE_PASSES, rearmRebuild;
var init_scene_rebuild = __esm({
  "src/scene/scene-rebuild.ts"() {
    "use strict";
    init_gpu_resource_retirement();
    byOrder2 = (a, b) => a.order - b.order;
    MAX_RECONCILE_PASSES = 8;
    rearmRebuild = (scene) => rebuildSceneRenderables(scene);
  }
});

// src/scene/scene-runtime-mesh-build.ts
var scene_runtime_mesh_build_exports = {};
__export(scene_runtime_mesh_build_exports, {
  A: () => A,
  B: () => B,
  C: () => C
});
function A(scene, material, mesh, pending) {
  if (!material || mesh.material !== material) {
    return pending ?? Promise.resolve();
  }
  const current = B(scene, material._buildGroup, mesh);
  return pending ? Promise.all([pending, current]).then(() => void 0) : current;
}
function C(scene, requests, pending) {
  let chain = pending;
  for (const [mesh, material] of requests) {
    chain = A(scene, material, mesh, chain);
  }
  return (chain ?? Promise.resolve()).catch((error) => {
    scene._runtimeBuilds?._x(error);
  });
}
function B(scene, builder, mesh) {
  if (scene._z || !scene.meshes.includes(mesh)) {
    return scene._runtimeBuilds?.all().catch(() => void 0) ?? Promise.resolve();
  }
  if (!scene._built && !scene._groups.get(builder)?.r) {
    const disposers = scene._meshDisposables.get(mesh);
    scene._meshDisposables.delete(mesh);
    retireMeshRenderable(scene, mesh, disposers);
    moveRuntimeMeshToGroup(scene, builder, mesh);
    return Promise.resolve();
  }
  moveRuntimeMeshToGroup(scene, builder, mesh);
  const hooks = scene._runtimeBuilds ?? installRuntimeBuilds(scene);
  if (builder._materialFamily === "pbr" && (scene._built || scene._groups.get(builder)?.r)) {
    if (!hooks._n) {
      hooks._l = Promise.resolve(hooks._l).then(() => Promise.resolve().then(() => (init_scene_rebuild(), scene_rebuild_exports))).finally(() => {
        hooks._n = void 0;
      }).then(({ rebuildScenePbrPipelines: rebuildScenePbrPipelines2 }) => scene._z ? void 0 : rebuildScenePbrPipelines2(scene, true)).catch((error) => {
        scene._runtimeBuilds?._x(error);
      });
      hooks._n = hooks.track(hooks._l);
    }
    return hooks._n;
  }
  return hooks.queue(builder, mesh).catch(() => void 0);
}
function moveRuntimeMeshToGroup(scene, builder, mesh) {
  for (const [groupBuilder, meshes] of scene._groups) {
    if (groupBuilder !== builder) {
      const index = meshes.indexOf(mesh);
      if (index >= 0) {
        meshes.splice(index, 1);
      }
    }
  }
  const target = getMaterialGroup(scene, builder);
  if (!target.includes(mesh)) {
    target.push(mesh);
  }
}
var init_scene_runtime_mesh_build = __esm({
  "src/scene/scene-runtime-mesh-build.ts"() {
    "use strict";
    init_scene_runtime_build_hooks();
    init_scene_material_group();
  }
});

// src/math/multiply-mat4-into-buffer.ts
function multiplyMat4IntoBuffer(dst, d, a, i, b, j) {
  const a0 = a[i], a1 = a[i + 1], a2 = a[i + 2], a3 = a[i + 3];
  const a4 = a[i + 4], a5 = a[i + 5], a6 = a[i + 6], a7 = a[i + 7];
  const a8 = a[i + 8], a9 = a[i + 9], a10 = a[i + 10], a11 = a[i + 11];
  const a12 = a[i + 12], a13 = a[i + 13], a14 = a[i + 14], a15 = a[i + 15];
  let b0 = b[j], b1 = b[j + 1], b2 = b[j + 2], b3 = b[j + 3];
  dst[d] = a0 * b0 + a4 * b1 + a8 * b2 + a12 * b3;
  dst[d + 1] = a1 * b0 + a5 * b1 + a9 * b2 + a13 * b3;
  dst[d + 2] = a2 * b0 + a6 * b1 + a10 * b2 + a14 * b3;
  dst[d + 3] = a3 * b0 + a7 * b1 + a11 * b2 + a15 * b3;
  b0 = b[j + 4];
  b1 = b[j + 5];
  b2 = b[j + 6];
  b3 = b[j + 7];
  dst[d + 4] = a0 * b0 + a4 * b1 + a8 * b2 + a12 * b3;
  dst[d + 5] = a1 * b0 + a5 * b1 + a9 * b2 + a13 * b3;
  dst[d + 6] = a2 * b0 + a6 * b1 + a10 * b2 + a14 * b3;
  dst[d + 7] = a3 * b0 + a7 * b1 + a11 * b2 + a15 * b3;
  b0 = b[j + 8];
  b1 = b[j + 9];
  b2 = b[j + 10];
  b3 = b[j + 11];
  dst[d + 8] = a0 * b0 + a4 * b1 + a8 * b2 + a12 * b3;
  dst[d + 9] = a1 * b0 + a5 * b1 + a9 * b2 + a13 * b3;
  dst[d + 10] = a2 * b0 + a6 * b1 + a10 * b2 + a14 * b3;
  dst[d + 11] = a3 * b0 + a7 * b1 + a11 * b2 + a15 * b3;
  b0 = b[j + 12];
  b1 = b[j + 13];
  b2 = b[j + 14];
  b3 = b[j + 15];
  dst[d + 12] = a0 * b0 + a4 * b1 + a8 * b2 + a12 * b3;
  dst[d + 13] = a1 * b0 + a5 * b1 + a9 * b2 + a13 * b3;
  dst[d + 14] = a2 * b0 + a6 * b1 + a10 * b2 + a14 * b3;
  dst[d + 15] = a3 * b0 + a7 * b1 + a11 * b2 + a15 * b3;
}
var init_multiply_mat4_into_buffer = __esm({
  "src/math/multiply-mat4-into-buffer.ts"() {
    "use strict";
  }
});

// src/math/write-perspective-mat4-lh-into-buffer.ts
function writePerspectiveMat4LHIntoBuffer(out, fov, aspect, near, far) {
  const tan = 1 / Math.tan(fov * 0.5);
  const range = far - near;
  out[0] = tan / aspect;
  out[5] = tan;
  out[10] = -near / range;
  out[11] = 1;
  out[14] = far * near / range;
}
var init_write_perspective_mat4_lh_into_buffer = __esm({
  "src/math/write-perspective-mat4-lh-into-buffer.ts"() {
    "use strict";
  }
});

// src/engine/coordinate-system-rh.ts
var _rightHanded;
var init_coordinate_system_rh = __esm({
  "src/engine/coordinate-system-rh.ts"() {
    "use strict";
    _rightHanded = true;
  }
});

// src/camera/camera.ts
function getViewMatrix(camera) {
  const ver = camera.worldMatrixVersion;
  if (camera._viewVer === ver) {
    return camera._viewCache;
  }
  const v = camera._viewCache;
  const w = camera.worldMatrix;
  const useFO = camera._useFloatingOrigin;
  const cx = useFO ? 0 : w[12];
  const cy = useFO ? 0 : w[13];
  const cz = useFO ? 0 : w[14];
  v[0] = w[0];
  v[1] = w[4];
  v[2] = w[8];
  v[3] = 0;
  v[4] = w[1];
  v[5] = w[5];
  v[6] = w[9];
  v[7] = 0;
  v[8] = w[2];
  v[9] = w[6];
  v[10] = w[10];
  v[11] = 0;
  v[12] = -(w[0] * cx + w[1] * cy + w[2] * cz);
  v[13] = -(w[4] * cx + w[5] * cy + w[6] * cz);
  v[14] = -(w[8] * cx + w[9] * cy + w[10] * cz);
  v[15] = 1;
  if (_rightHanded !== null) {
    v[2] = -v[2];
    v[6] = -v[6];
    v[10] = -v[10];
    v[14] = -v[14];
  }
  camera._viewVer = ver;
  return v;
}
function _cameraChangeKey(camera) {
  if (camera._projFov !== camera.fov || camera._projNear !== camera.nearPlane || camera._projFar !== camera.farPlane) {
    camera._projFov = camera.fov;
    camera._projNear = camera.nearPlane;
    camera._projFar = camera.farPlane;
    camera._projRev = (camera._projRev ?? 0) + 1;
  }
  return camera.worldMatrixVersion + (camera._projRev ?? 0);
}
function getProjectionMatrix(camera, aspectRatio) {
  const ver = _cameraChangeKey(camera);
  if (camera._projVer === ver && camera._projAspect === aspectRatio) {
    return camera._projCache;
  }
  const p = camera._projCache;
  if (_orthoProjector !== null && camera.ortho) {
    _orthoProjector(camera, aspectRatio, p);
  } else {
    writePerspectiveMat4LHIntoBuffer(p, camera.fov, aspectRatio, camera.nearPlane, camera.farPlane);
  }
  camera._projVer = ver;
  camera._projAspect = aspectRatio;
  return p;
}
function getViewProjectionMatrix(camera, aspectRatio) {
  const ver = _cameraChangeKey(camera);
  if (camera._vpVer === ver && camera._vpAspect === aspectRatio) {
    return camera._vpCache;
  }
  const vp = camera._vpCache;
  multiplyMat4IntoBuffer(vp, 0, getProjectionMatrix(camera, aspectRatio), 0, getViewMatrix(camera), 0);
  camera._vpVer = ver;
  camera._vpAspect = aspectRatio;
  return vp;
}
function _applyCameraViewport(pass, camera, targetWidth, targetHeight) {
  const v = camera?.viewport;
  if (!v) {
    return;
  }
  const x = Math.floor(v.x * targetWidth);
  const y = Math.floor((1 - v.y - v.height) * targetHeight);
  const width = Math.ceil((v.x + v.width) * targetWidth) - x;
  const height = Math.ceil((1 - v.y) * targetHeight) - y;
  pass.setViewport(x, y, width, height, 0, 1);
  pass.setScissorRect(x, y, width, height);
}
var _orthoProjector;
var init_camera = __esm({
  "src/camera/camera.ts"() {
    "use strict";
    init_multiply_mat4_into_buffer();
    init_write_perspective_mat4_lh_into_buffer();
    init_coordinate_system_rh();
    _orthoProjector = null;
  }
});

// src/render/scene-helpers.ts
function getSceneBindGroupLayout(engine) {
  const device = engine._device;
  const layouts = _sceneLayouts ??= /* @__PURE__ */ new WeakMap();
  let layout = layouts.get(device);
  if (!layout) {
    layout = device.createBindGroupLayout({
      label: "scene",
      entries: [
        { binding: 0, visibility: SS.VERTEX | SS.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 1, visibility: SS.FRAGMENT, buffer: { type: "uniform" } }
      ]
    });
    layouts.set(device, layout);
  }
  return layout;
}
var _sceneLayouts;
var init_scene_helpers = __esm({
  "src/render/scene-helpers.ts"() {
    "use strict";
    init_gpu_flags();
    _sceneLayouts = null;
  }
});

// src/math/pack-mat4-into-f32.ts
function packMat4IntoF32(view, mat, offsetFloats = 0, srcOffsetFloats = 0) {
  const src = mat;
  if (srcOffsetFloats === 0 && src.length === 16) {
    view.set(src, offsetFloats);
    return;
  }
  const s = srcOffsetFloats;
  const o = offsetFloats;
  view[o + 0] = src[s + 0];
  view[o + 1] = src[s + 1];
  view[o + 2] = src[s + 2];
  view[o + 3] = src[s + 3];
  view[o + 4] = src[s + 4];
  view[o + 5] = src[s + 5];
  view[o + 6] = src[s + 6];
  view[o + 7] = src[s + 7];
  view[o + 8] = src[s + 8];
  view[o + 9] = src[s + 9];
  view[o + 10] = src[s + 10];
  view[o + 11] = src[s + 11];
  view[o + 12] = src[s + 12];
  view[o + 13] = src[s + 13];
  view[o + 14] = src[s + 14];
  view[o + 15] = src[s + 15];
}
var init_pack_mat4_into_f32 = __esm({
  "src/math/pack-mat4-into-f32.ts"() {
    "use strict";
  }
});

// src/resource/buffer-alignment.ts
function align(n, to) {
  return Math.ceil(n / to) * to;
}
var init_buffer_alignment = __esm({
  "src/resource/buffer-alignment.ts"() {
    "use strict";
  }
});

// src/resource/empty-uniform-buffer.ts
function createEmptyUniformBuffer(engine, byteLength, label) {
  return engine._device.createBuffer({
    label,
    size: align(byteLength, 16),
    usage: BU.UNIFORM | BU.COPY_DST
  });
}
var init_empty_uniform_buffer = __esm({
  "src/resource/empty-uniform-buffer.ts"() {
    "use strict";
    init_gpu_flags();
    init_buffer_alignment();
  }
});

// src/shader/scene-uniforms-size.ts
var SCENE_UBO_BYTES;
var init_scene_uniforms_size = __esm({
  "src/shader/scene-uniforms-size.ts"() {
    "use strict";
    SCENE_UBO_BYTES = 368;
  }
});

// src/resource/uniform-buffer.ts
function createUniformBuffer(engine, data, label) {
  const device = engine._device;
  const buffer = createEmptyUniformBuffer(engine, data.byteLength, label);
  try {
    device.queue.writeBuffer(buffer, 0, data.buffer, data.byteOffset, data.byteLength);
  } catch (error) {
    buffer.destroy();
    throw error;
  }
  return buffer;
}
var init_uniform_buffer = __esm({
  "src/resource/uniform-buffer.ts"() {
    "use strict";
    init_empty_uniform_buffer();
  }
});

// src/frame-graph/shadow-inputs.ts
function getShadowTaskInputs() {
  shadowTaskInputs ??= /* @__PURE__ */ new WeakMap();
  return shadowTaskInputs;
}
function setShadowTaskCasterMeshes(shadowGenerator, casterMeshes) {
  getShadowTaskInputs().set(shadowGenerator, casterMeshes);
  if (!shadowTaskInputPreloader) {
    return;
  }
  void shadowTaskInputPreloader(shadowGenerator, casterMeshes).catch((error) => console.error(error));
}
function _getShadowTaskCasterMeshes(shadowGenerator) {
  return shadowTaskInputs?.get(shadowGenerator);
}
function _preloadRegisteredShadowCasters(shadowGenerator) {
  const casterMeshes = shadowTaskInputs?.get(shadowGenerator);
  if (casterMeshes && !shadowGenerator._preloadPending) {
    setShadowTaskCasterMeshes(shadowGenerator, casterMeshes);
  }
}
function _setShadowTaskInputPreloader(preloader) {
  shadowTaskInputPreloader = preloader;
}
var shadowTaskInputs, shadowTaskInputPreloader;
var init_shadow_inputs = __esm({
  "src/frame-graph/shadow-inputs.ts"() {
    "use strict";
    shadowTaskInputs = null;
    shadowTaskInputPreloader = null;
  }
});

// src/frame-graph/shadow-task.ts
var shadow_task_exports = {};
__export(shadow_task_exports, {
  createShadowTask: () => createShadowTask
});
function createShadowTask(engine, scene) {
  const shadowGenerators = /* @__PURE__ */ new Set();
  _setShadowTaskInputPreloader(preloadShadowTaskInput);
  const task = {
    name: "shadow",
    engine,
    scene,
    _passes: [],
    async _preload() {
      const loads = [];
      for (const light of scene.lights) {
        const sg = light.shadowGenerator;
        const casterMeshes = sg ? _getShadowTaskCasterMeshes(sg) : null;
        if (sg?._preloadShadowTask && casterMeshes) {
          loads.push(preloadShadowTaskInput(sg, casterMeshes));
        }
      }
      await Promise.all(loads);
    },
    record() {
      task._passes.length = 0;
      for (const light of scene.lights) {
        const sg = light.shadowGenerator;
        const casterMeshes = sg ? _getShadowTaskCasterMeshes(sg) : null;
        if (sg?._ensureShadowTaskState && casterMeshes && !sg._preloadPending) {
          shadowGenerators.add(sg);
          const state = sg._ensureShadowTaskState(engine, scene, casterMeshes);
          const version = scene._renderableVersion;
          state._task.record();
          state._recordedVersion = version;
        }
      }
    },
    execute() {
      let draws = 0;
      for (const light of scene.lights) {
        const sg = light.shadowGenerator;
        const casterMeshes = sg ? _getShadowTaskCasterMeshes(sg) : null;
        if (sg?._ensureShadowTaskState && sg._renderShadowMap && casterMeshes && !sg._preloadPending) {
          shadowGenerators.add(sg);
          const existing = sg._shadowTaskState ?? null;
          const state = sg._ensureShadowTaskState(engine, scene, casterMeshes);
          if (state !== existing || state._recordedVersion !== scene._renderableVersion) {
            const version = scene._renderableVersion;
            state._task.record();
            state._recordedVersion = version;
          }
          draws += sg._renderShadowMap(engine, state);
        }
      }
      return draws;
    },
    dispose() {
      task._passes.length = 0;
      for (const sg of shadowGenerators) {
        const state = sg._shadowTaskState;
        if (state) {
          state._task.dispose();
          sg._shadowTaskState = void 0;
        }
      }
      shadowGenerators.clear();
    }
  };
  return task;
}
async function preloadShadowTaskInput(shadowGenerator, casterMeshes) {
  shadowGenerator._preloadPending = casterMeshes;
  const ready = Promise.resolve(shadowGenerator._preloadShadowTask?.(casterMeshes)).then();
  shadowGenerator._preloadReady = ready;
  shadowGenerator._onPreloadChange?.();
  await ready;
  if (shadowGenerator._preloadReady === ready) {
    shadowGenerator._preloadPending = void 0;
  }
}
var init_shadow_task = __esm({
  "src/frame-graph/shadow-task.ts"() {
    "use strict";
    init_shadow_inputs();
  }
});

// src/material/material-view.ts
function createMaterialView(source, renderFeatures) {
  const src = getMaterialSource(source);
  const view = Object.create(src, {
    source: { value: src, enumerable: true },
    _renderFeatures: {
      value: {
        features: renderFeatures.features,
        features2: renderFeatures.features2
      },
      writable: true,
      enumerable: true,
      configurable: true
    }
  });
  return view;
}
function isMaterialView(material) {
  const maybeView = material;
  return !!maybeView.source && !!maybeView._renderFeatures;
}
function getMaterialSource(material) {
  return isMaterialView(material) ? material.source : material;
}
var init_material_view = __esm({
  "src/material/material-view.ts"() {
    "use strict";
  }
});

// src/material/standard/standard-flags.ts
function _getStdExts() {
  return _stdExts ??= /* @__PURE__ */ new Map();
}
function _computeStandardMaterialFeatures(material) {
  let features = 0;
  if (material.diffuseTexture) {
    features |= HAS_DIFFUSE_TEXTURE;
    if (material.diffuseCoordIndex === 1) {
      features |= DIFFUSE_USES_UV2;
    }
  }
  if (!material.backFaceCulling) {
    features |= DOUBLE_SIDED;
  }
  if (material.disableLighting) {
    features |= DISABLE_LIGHTING;
  }
  if (material.alpha < 1) {
    features |= MATERIAL_ALPHA_BLEND;
  }
  for (const extension of _getStdExts().values()) {
    if (extension._detect) {
      features |= extension._detect(material);
    }
  }
  return features;
}
var HAS_DIFFUSE_TEXTURE, HAS_EMISSIVE_TEXTURE, HAS_BUMP_TEXTURE, HAS_SPECULAR_TEXTURE, HAS_AMBIENT_TEXTURE, HAS_LIGHTMAP_TEXTURE, HAS_OPACITY_TEXTURE, LIGHTMAP_USES_UV2, AMBIENT_USES_UV2, DOUBLE_SIDED, DIFFUSE_USES_UV2, SPECULAR_USES_UV2, OPACITY_FROM_RGB, HAS_REFLECTION_TEXTURE, DISABLE_LIGHTING, MATERIAL_ALPHA_BLEND, HAS_CUBE_REFLECTION, NO_COLOR_OUTPUT, HAS_DEPTH_EMISSIVE_TEXTURE, ESM_SHADOW_OUTPUT, GEOMETRY_OUTPUT, LIGHTMAP_SHADOWMAP, LIGHTMAP_FLIP_V, VERTEX_ALPHA, HAS_SKELETON, HAS_SKELETON_8, STD_SCENE_FOG, STD_SCENE_LINEAR, _stdExts, NEEDS_UV, NEEDS_UV2;
var init_standard_flags = __esm({
  "src/material/standard/standard-flags.ts"() {
    "use strict";
    HAS_DIFFUSE_TEXTURE = 1 << 0;
    HAS_EMISSIVE_TEXTURE = 1 << 1;
    HAS_BUMP_TEXTURE = 1 << 2;
    HAS_SPECULAR_TEXTURE = 1 << 3;
    HAS_AMBIENT_TEXTURE = 1 << 4;
    HAS_LIGHTMAP_TEXTURE = 1 << 5;
    HAS_OPACITY_TEXTURE = 1 << 6;
    LIGHTMAP_USES_UV2 = 1 << 7;
    AMBIENT_USES_UV2 = 1 << 8;
    DOUBLE_SIDED = 1 << 9;
    DIFFUSE_USES_UV2 = 1 << 10;
    SPECULAR_USES_UV2 = 1 << 11;
    OPACITY_FROM_RGB = 1 << 12;
    HAS_REFLECTION_TEXTURE = 1 << 13;
    DISABLE_LIGHTING = 1 << 14;
    MATERIAL_ALPHA_BLEND = 1 << 16;
    HAS_CUBE_REFLECTION = 1 << 17;
    NO_COLOR_OUTPUT = 1 << 18;
    HAS_DEPTH_EMISSIVE_TEXTURE = 1 << 19;
    ESM_SHADOW_OUTPUT = 1 << 20;
    GEOMETRY_OUTPUT = 1 << 21;
    LIGHTMAP_SHADOWMAP = 1 << 15;
    LIGHTMAP_FLIP_V = 1 << 22;
    VERTEX_ALPHA = 1 << 24;
    HAS_SKELETON = 1 << 26;
    HAS_SKELETON_8 = 1 << 27;
    STD_SCENE_FOG = 1 << 0;
    STD_SCENE_LINEAR = 1 << 3;
    _stdExts = null;
    NEEDS_UV = HAS_DIFFUSE_TEXTURE | HAS_EMISSIVE_TEXTURE | HAS_BUMP_TEXTURE | HAS_SPECULAR_TEXTURE | HAS_AMBIENT_TEXTURE | HAS_LIGHTMAP_TEXTURE | HAS_OPACITY_TEXTURE;
    NEEDS_UV2 = LIGHTMAP_USES_UV2 | AMBIENT_USES_UV2 | DIFFUSE_USES_UV2 | SPECULAR_USES_UV2;
  }
});

// src/material/standard/no-color-view.ts
var no_color_view_exports = {};
__export(no_color_view_exports, {
  createStandardNoColorMaterialView: () => createStandardNoColorMaterialView
});
function createStandardNoColorMaterialView(source) {
  const features = source._renderFeatures ??= { features: _computeStandardMaterialFeatures(source) };
  return createMaterialView(source, { features: features.features | NO_COLOR_OUTPUT });
}
var init_no_color_view = __esm({
  "src/material/standard/no-color-view.ts"() {
    "use strict";
    init_material_view();
    init_standard_flags();
  }
});

// src/material/pbr/pbr-flag-bits.ts
var PBR_HAS_NORMAL_MAP, PBR_HAS_EMISSIVE, PBR_HAS_ENV, PBR_HAS_ALPHA_TEST, PBR_HAS_TONEMAP, PBR_HAS_FOG, PBR_HAS_ALPHA_BLEND, PBR_HAS_SPEC_GLOSS, PBR_HAS_DOUBLE_SIDED, PBR_HAS_COTANGENT_NORMAL, PBR_HAS_METALLIC_REFLECTANCE_MAP, PBR_HAS_REFLECTANCE_MAP, PBR_HAS_USE_ALPHA_ONLY_MR, PBR_HAS_OCCLUSION, PBR_HAS_SPECULAR_AA, PBR_HAS_EMISSIVE_COLOR, PBR_HAS_SHEEN, PBR_HAS_GAMMA_ALBEDO, PBR_HAS_ANISOTROPY, PBR_HAS_SUBSURFACE, PBR_HAS_THICKNESS_MAP, PBR_HAS_SKYBOX, PBR2_HAS_REFRACTION, PBR2_HAS_UV_TRANSFORM, PBR2_HAS_REFLECTANCE_FACTORS, PBR2_HAS_UV2, PBR2_HAS_BASE_COLOR_FACTOR, PBR2_NO_COLOR_OUTPUT, PBR2_ESM_SHADOW_OUTPUT;
var init_pbr_flag_bits = __esm({
  "src/material/pbr/pbr-flag-bits.ts"() {
    "use strict";
    PBR_HAS_NORMAL_MAP = 1 << 0;
    PBR_HAS_EMISSIVE = 1 << 1;
    PBR_HAS_ENV = 1 << 2;
    PBR_HAS_ALPHA_TEST = 1 << 3;
    PBR_HAS_TONEMAP = 1 << 4;
    PBR_HAS_FOG = 1 << 5;
    PBR_HAS_ALPHA_BLEND = 1 << 6;
    PBR_HAS_SPEC_GLOSS = 1 << 7;
    PBR_HAS_DOUBLE_SIDED = 1 << 8;
    PBR_HAS_COTANGENT_NORMAL = 1 << 9;
    PBR_HAS_METALLIC_REFLECTANCE_MAP = 1 << 10;
    PBR_HAS_REFLECTANCE_MAP = 1 << 11;
    PBR_HAS_USE_ALPHA_ONLY_MR = 1 << 12;
    PBR_HAS_OCCLUSION = 1 << 15;
    PBR_HAS_SPECULAR_AA = 1 << 17;
    PBR_HAS_EMISSIVE_COLOR = 1 << 21;
    PBR_HAS_SHEEN = 1 << 22;
    PBR_HAS_GAMMA_ALBEDO = 1 << 25;
    PBR_HAS_ANISOTROPY = 1 << 26;
    PBR_HAS_SUBSURFACE = 1 << 27;
    PBR_HAS_THICKNESS_MAP = 1 << 28;
    PBR_HAS_SKYBOX = 1 << 29;
    PBR2_HAS_REFRACTION = 1 << 4;
    PBR2_HAS_UV_TRANSFORM = 1 << 9;
    PBR2_HAS_REFLECTANCE_FACTORS = 1 << 10;
    PBR2_HAS_UV2 = 1 << 11;
    PBR2_HAS_BASE_COLOR_FACTOR = 1 << 12;
    PBR2_NO_COLOR_OUTPUT = 1 << 15;
    PBR2_ESM_SHADOW_OUTPUT = 1 << 16;
  }
});

// src/material/pbr/pbr-scene-hooks.ts
function _getPbrSceneHooks() {
  return _pbrSceneHooks ?? [];
}
var _pbrSceneHooks;
var init_pbr_scene_hooks = __esm({
  "src/material/pbr/pbr-scene-hooks.ts"() {
    "use strict";
    _pbrSceneHooks = null;
  }
});

// src/material/pbr/pbr-flags.ts
function _registerPbrExt(ext) {
  (_pbrExts ??= /* @__PURE__ */ new Map()).set(ext.id, ext);
  _pbrExtsSorted = null;
}
function _getPbrExts() {
  return _pbrExts ??= /* @__PURE__ */ new Map();
}
function _getPbrExtsSorted() {
  if (!_pbrExtsSorted) {
    const map = _pbrExts;
    _pbrExtsSorted = map ? Array.from(map.values()).sort((a, b) => a.id.localeCompare(b.id)) : [];
  }
  return _pbrExtsSorted;
}
function _computePbrMaterialFeatures(mat) {
  let features = (mat.emissiveTexture ? PBR_HAS_EMISSIVE : 0) | (mat.normalTexture ? PBR_HAS_NORMAL_MAP : 0) | (mat.alphaBlend === true || (mat._alphaCutOff ?? 0) <= 0 && mat.alpha < 1 ? PBR_HAS_ALPHA_BLEND : 0) | (mat.specGlossTexture ? PBR_HAS_SPEC_GLOSS : 0) | (mat.doubleSided ? PBR_HAS_DOUBLE_SIDED : 0);
  if ((mat.occlusionStrength ?? 1) > 0) {
    features |= PBR_HAS_OCCLUSION;
  }
  if (mat.enableSpecularAA) {
    features |= PBR_HAS_SPECULAR_AA;
  }
  let features2 = 0;
  for (const ext of _getPbrExts().values()) {
    if (ext.detect) {
      const d = ext.detect(mat);
      features |= d.f;
      features2 |= d.f2;
    }
  }
  if (mat._uv2Mask) {
    features2 |= PBR2_HAS_UV2;
  }
  if (mat.baseColorFactor) {
    features2 |= PBR2_HAS_BASE_COLOR_FACTOR;
  }
  return { features, features2 };
}
var _pbrExts, _pbrExtsSorted;
var init_pbr_flags = __esm({
  "src/material/pbr/pbr-flags.ts"() {
    "use strict";
    init_pbr_flag_bits();
    init_pbr_flag_bits();
    init_pbr_scene_hooks();
    _pbrExts = null;
    _pbrExtsSorted = null;
  }
});

// src/material/pbr/no-color-view.ts
var no_color_view_exports2 = {};
__export(no_color_view_exports2, {
  createPbrNoColorMaterialView: () => createPbrNoColorMaterialView
});
function createPbrNoColorMaterialView(source) {
  const features = source._renderFeatures ??= _computePbrMaterialFeatures(source);
  return createMaterialView(source, {
    features: features.features & ~(PBR_HAS_ALPHA_BLEND | PBR_HAS_NORMAL_MAP | PBR_HAS_SPEC_GLOSS),
    features2: (features.features2 ?? 0) & ~PBR2_HAS_REFRACTION | PBR2_NO_COLOR_OUTPUT
  });
}
var init_no_color_view2 = __esm({
  "src/material/pbr/no-color-view.ts"() {
    "use strict";
    init_material_view();
    init_pbr_flags();
  }
});

// src/material/node/node-flags.ts
var NODE_NO_COLOR_OUTPUT, NODE_ESM_SHADOW_OUTPUT, NODE_GEOMETRY_OUTPUT;
var init_node_flags = __esm({
  "src/material/node/node-flags.ts"() {
    "use strict";
    NODE_NO_COLOR_OUTPUT = 1 << 0;
    NODE_ESM_SHADOW_OUTPUT = 1 << 1;
    NODE_GEOMETRY_OUTPUT = 1 << 2;
  }
});

// src/material/node/no-color-view.ts
var no_color_view_exports3 = {};
__export(no_color_view_exports3, {
  createNodeNoColorMaterialView: () => createNodeNoColorMaterialView
});
function createNodeNoColorMaterialView(source) {
  const features = source._renderFeatures ?? { features: 0 };
  return createMaterialView(source, { features: features.features | NODE_NO_COLOR_OUTPUT });
}
var init_no_color_view3 = __esm({
  "src/material/node/no-color-view.ts"() {
    "use strict";
    init_material_view();
    init_node_flags();
  }
});

// src/material/shader/no-color-view.ts
var no_color_view_exports4 = {};
__export(no_color_view_exports4, {
  createShaderNoColorMaterialView: () => createShaderNoColorMaterialView
});
function createShaderNoColorMaterialView(source) {
  return createMaterialView(source, { features: 0 });
}
var init_no_color_view4 = __esm({
  "src/material/shader/no-color-view.ts"() {
    "use strict";
    init_material_view();
  }
});

// src/engine/render-target-signature.ts
function targetSignatureKey(desc) {
  return `${desc._colorFormat ?? "-"}|${desc._depthStencilFormat ?? "-"}|${desc._depthCompare ?? ""}|${desc._sampleCount}`;
}
var init_render_target_signature = __esm({
  "src/engine/render-target-signature.ts"() {
    "use strict";
  }
});

// src/shader/wgsl.ts
function wgsl(strings, ...values) {
  let source = strings[0];
  for (let i = 0; i < values.length; i++) {
    source += String(values[i]) + strings[i + 1];
  }
  return source;
}
var init_wgsl = __esm({
  "src/shader/wgsl.ts"() {
    "use strict";
  }
});

// src/resource/texture-reference-store.ts
function getTextureReferenceStore() {
  return _textureReferences ??= /* @__PURE__ */ new WeakMap();
}
var _textureReferences;
var init_texture_reference_store = __esm({
  "src/resource/texture-reference-store.ts"() {
    "use strict";
    _textureReferences = null;
  }
});

// src/resource/gpu-texture-acquire.ts
function acquireGPUTexture(texture) {
  const references = getTextureReferenceStore();
  references.set(texture, (references.get(texture) ?? 0) + 1);
}
var init_gpu_texture_acquire = __esm({
  "src/resource/gpu-texture-acquire.ts"() {
    "use strict";
    init_texture_reference_store();
  }
});

// src/resource/texture-acquire.ts
function acquireTexture(texture) {
  acquireGPUTexture(texture.texture);
}
var init_texture_acquire = __esm({
  "src/resource/texture-acquire.ts"() {
    "use strict";
    init_gpu_texture_acquire();
  }
});

// src/material/mesh-features.ts
function _meshTangentFeature(mesh) {
  return mesh._gpu.tangentBuffer ? MSH_HAS_TANGENTS : 0;
}
function _computeMeshFeatures(mesh, receiveShadows = false) {
  const gpu = mesh._gpu;
  let features = _meshTangentFeature(mesh);
  if (mesh.vat) {
    features |= MSH_VAT;
    if (mesh.vat.joints1Buffer) {
      features |= MSH_HAS_SKELETON_8;
    }
  } else if (mesh.skeleton) {
    features |= MSH_HAS_SKELETON;
    if (mesh.skeleton.joints1Buffer) {
      features |= MSH_HAS_SKELETON_8;
    }
  }
  if (mesh.morphTargets) {
    features |= MSH_HAS_MORPH_TARGETS;
  }
  if (mesh.thinInstances) {
    features |= MSH_HAS_THIN_INSTANCES;
    if (mesh.thinInstances.colors) {
      features |= MSH_HAS_INSTANCE_COLOR;
    }
  }
  if (gpu.colorBuffer) {
    features |= MSH_HAS_VERTEX_COLOR;
  }
  if (gpu.uv2Buffer) {
    features |= MSH_HAS_UV2;
  }
  if (mesh._flatNormal) {
    features |= MSH_FLAT_NORMAL;
  }
  if (receiveShadows) {
    features |= MSH_RECEIVE_SHADOWS;
  }
  if (_meshFeatureExtra) {
    features |= _meshFeatureExtra(mesh);
  }
  if (_rightHanded) {
    features |= (mesh._primitiveFeatures ?? 0) & 1 << 11;
  }
  return features;
}
var MSH_HAS_TANGENTS, MSH_HAS_SKELETON, MSH_HAS_SKELETON_8, MSH_HAS_MORPH_TARGETS, MSH_HAS_THIN_INSTANCES, MSH_HAS_INSTANCE_COLOR, MSH_HAS_VERTEX_COLOR, MSH_HAS_UV2, MSH_RECEIVE_SHADOWS, MSH_VAT, MSH_FLAT_NORMAL, _meshFeatureExtra;
var init_mesh_features = __esm({
  "src/material/mesh-features.ts"() {
    "use strict";
    init_coordinate_system_rh();
    MSH_HAS_TANGENTS = 1 << 0;
    MSH_HAS_SKELETON = 1 << 1;
    MSH_HAS_SKELETON_8 = 1 << 2;
    MSH_HAS_MORPH_TARGETS = 1 << 3;
    MSH_HAS_THIN_INSTANCES = 1 << 4;
    MSH_HAS_INSTANCE_COLOR = 1 << 5;
    MSH_HAS_VERTEX_COLOR = 1 << 6;
    MSH_HAS_UV2 = 1 << 7;
    MSH_RECEIVE_SHADOWS = 1 << 8;
    MSH_VAT = 1 << 9;
    MSH_FLAT_NORMAL = 1 << 10;
    _meshFeatureExtra = null;
  }
});

// src/render/alpha-to-coverage-hook.ts
function _getAlphaToCoverageResolver() {
  return _resolver;
}
var _resolver;
var init_alpha_to_coverage_hook = __esm({
  "src/render/alpha-to-coverage-hook.ts"() {
    "use strict";
    _resolver = null;
  }
});

// src/material/pbr/pbr-pipeline.ts
function _installPbrFallbackResolver(resolve) {
  _pbrFallbackResolver = resolve;
}
function ensureDevice(engine) {
  if (_cachedDevice !== engine._device) {
    _bindingsCache.clear();
    _cachedDevice = engine._device;
  }
}
function clearPbrPipelineCache() {
  _bindingsCache.clear();
  _cachedDevice = null;
}
function getOrCreatePbrBindings(engine, features, features2, meshFeatures, sceneFeatures, composed, shaderKey = "", stencil = null) {
  ensureDevice(engine);
  const resolvedStencil = stencil && _stencilResolver ? _stencilResolver(stencil) : null;
  const key = `${features}:${features2}:${meshFeatures}:${sceneFeatures}:${shaderKey}${resolvedStencil ? resolvedStencil._key : ""}`;
  const cached = _bindingsCache.get(key);
  if (cached) {
    return cached;
  }
  const device = engine._device;
  const meshBGL = device.createBindGroupLayout(composed._meshBGLDescriptor);
  let shadowBGL = null;
  if (composed._shadowBGLDescriptor) {
    shadowBGL = device.createBindGroupLayout(composed._shadowBGLDescriptor);
  }
  const bindings = {
    _features: features,
    _features2: features2,
    _meshFeatures: meshFeatures,
    _meshBGL: meshBGL,
    _shadowBGL: shadowBGL,
    _composed: composed,
    _pipelines: /* @__PURE__ */ new Map()
  };
  if (resolvedStencil) {
    bindings._stencil = resolvedStencil._desc;
  }
  _bindingsCache.set(key, bindings);
  return bindings;
}
function getOrCreatePbrPipeline(engine, sig, bindings, material) {
  ensureDevice(engine);
  const alphaToCoverageResolver = _getAlphaToCoverageResolver();
  const useAlphaToCoverage = sig._sampleCount > 1 && !!alphaToCoverageResolver?.(material);
  const key = `${targetSignatureKey(sig)}${useAlphaToCoverage ? ":a2c" : ""}`;
  const cached = bindings._pipelines.get(key);
  if (cached) {
    return cached;
  }
  const device = engine._device;
  const { _features: features, _features2: features2, _composed: composed } = bindings;
  const esmShadowOutput = (features2 & PBR2_ESM_SHADOW_OUTPUT) !== 0;
  const hasAlpha = !esmShadowOutput && (features & PBR_HAS_ALPHA_BLEND) !== 0;
  const hasDoubleSided = (features & PBR_HAS_DOUBLE_SIDED) !== 0;
  const sceneBGL = getSceneBindGroupLayout(engine);
  const bgls = bindings._shadowBGL ? [sceneBGL, bindings._meshBGL, bindings._shadowBGL] : [sceneBGL, bindings._meshBGL];
  const vertModule = alphaToCoverageResolver ? bindings._a2cVertModule ??= device.createShaderModule({ code: composed._vertexWGSL }) : device.createShaderModule({ code: composed._vertexWGSL });
  const noColorOutput = (features2 & PBR2_NO_COLOR_OUTPUT) !== 0;
  const fragModule = !sig._colorFormat && !noColorOutput ? null : alphaToCoverageResolver ? bindings._a2cFragModule ??= device.createShaderModule({ code: composed._fragmentWGSL }) : device.createShaderModule({ code: composed._fragmentWGSL });
  const fragTarget = noColorOutput ? null : { format: sig._colorFormat, writeMask: CW.ALL };
  if (hasAlpha && fragTarget) {
    fragTarget.blend = {
      color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
      alpha: { srcFactor: "one", dstFactor: "one", operation: "add" }
    };
  }
  const pipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: bgls }),
    vertex: { module: vertModule, entryPoint: "main", buffers: composed._vertexBufferLayouts },
    ...fragModule ? { fragment: { module: fragModule, entryPoint: "main", targets: fragTarget ? [fragTarget] : [] } } : {},
    ...sig._depthStencilFormat ? {
      depthStencil: {
        format: sig._depthStencilFormat,
        depthCompare: sig._depthCompare ?? REVERSE_DEPTH_COMPARE,
        depthWriteEnabled: noColorOutput || esmShadowOutput || !hasAlpha,
        // Pre-baked stencil sub-fields, applied only on a stencil-capable target — the same
        // material in the depth32float shadow/depth pass keeps plain depth state (no stencil → no
        // format mismatch). Gated on `_stencilResolver` (the opt-in hook) so the entire branch —
        // including the `bindings._stencil` reads — folds out of stencil-free bundles.
        ..._stencilResolver && bindings._stencil && sig._depthStencilFormat.includes("stencil") ? bindings._stencil : {}
      }
    } : {},
    multisample: useAlphaToCoverage ? { count: sig._sampleCount, alphaToCoverageEnabled: true } : { count: sig._sampleCount },
    // `topology` and `frontFace` remain omitted from the ordinary state so WebGPU supplies its defaults;
    // non-default topology, strip index format, or mirrored winding arrives through `composed._prim`.
    // A right-handed engine reverses whatever winding results (its view matrix mirrors Z).
    primitive: {
      cullMode: hasDoubleSided ? "none" : "back",
      ...composed._prim,
      ..._rightHanded && { frontFace: composed._prim?.frontFace === "cw" ? "ccw" : "cw" }
    }
  });
  bindings._pipelines.set(key, pipeline);
  return pipeline;
}
function createPbrMeshBindGroup(engine, bindings, composed, meshUBO, materialUBO, material, env, meshCtx, refractionTexture, lightingId, disposers, taskExtension) {
  const device = engine._device;
  const features = bindings._features;
  const features2 = bindings._features2;
  const meshFeatures = bindings._meshFeatures;
  const hasNormal = (features & PBR_HAS_NORMAL_MAP) !== 0 && (meshFeatures & MSH_HAS_TANGENTS) !== 0;
  const hasCotangentNormal = (features & PBR_HAS_NORMAL_MAP) !== 0 && (meshFeatures & MSH_HAS_TANGENTS) === 0;
  const hasAnyNormal = hasNormal || hasCotangentNormal;
  const hasEmissive = (features & PBR_HAS_EMISSIVE) !== 0;
  const hasSpecGloss = (features & PBR_HAS_SPEC_GLOSS) !== 0;
  const esmShadowOutput = (features2 & PBR2_ESM_SHADOW_OUTPUT) !== 0;
  const entries = [];
  let b = 0;
  const addTex = (t) => {
    entries.push({ binding: b++, resource: t.view });
    entries.push({ binding: b++, resource: t.sampler });
  };
  const ctx = {
    _engine: engine,
    _features: features,
    _features2: features2,
    _meshFeatures: meshFeatures,
    _material: material,
    _mesh: meshCtx,
    _env: env ?? _pbrIblFallbackResolver?.(material) ?? null,
    _refractionTexture: refractionTexture
  };
  bindingContext?.(ctx, lightingId, disposers);
  const sortedExts = _getPbrExtsSorted();
  const fragIds = composed._fragmentKey ? composed._fragmentKey.split("|").filter((s) => s.length > 0) : [];
  entries.push({ binding: b++, resource: { buffer: meshUBO } });
  entries.push({ binding: b++, resource: { buffer: materialUBO } });
  for (const ext of sortedExts) {
    if (ext.phase === "vertex" && ext.bind) {
      b = ext.bind(ctx, entries, b);
    }
  }
  addTex(material.baseColorTexture ?? _pbrFallbackResolver?.(engine));
  if (hasAnyNormal) {
    addTex(material.normalTexture);
  }
  addTex(material.ormTexture ?? _pbrFallbackResolver?.(engine));
  if ((features2 & PBR2_HAS_UV2) !== 0 && (meshFeatures & MSH_HAS_UV2) !== 0 && material.occlusionTexture && material.occlusionTexCoord === 1) {
    addTex(material.occlusionTexture);
  }
  if (hasEmissive) {
    addTex(material.emissiveTexture);
  }
  if (hasSpecGloss) {
    addTex(material.specGlossTexture);
  }
  if (esmShadowOutput) {
    entries.push({
      binding: b++,
      resource: { buffer: material._esmShadowParamsUBO }
    });
  }
  const seenExts = [];
  for (const fid of fragIds) {
    const ext = sortedExts.find((e) => e.id === fid || fid.startsWith(e.id + "-"));
    if (!ext || ext.phase === "vertex" || !ext.bind || seenExts.includes(ext)) {
      continue;
    }
    seenExts.push(ext);
    b = ext.bind(ctx, entries, b);
  }
  taskBindingWriter?.(taskExtension, ctx, entries, b);
  return device.createBindGroup({ layout: bindings._meshBGL, entries });
}
var _stencilResolver, _pbrFallbackResolver, _pbrIblFallbackResolver, bindingContext, _pbrBindingIdentity, _bindingsCache, _cachedDevice, taskBindingWriter;
var init_pbr_pipeline = __esm({
  "src/material/pbr/pbr-pipeline.ts"() {
    "use strict";
    init_gpu_flags();
    init_pbr_flags();
    init_pbr_flags();
    init_mesh_features();
    init_render_target();
    init_render_target_signature();
    init_scene_helpers();
    init_alpha_to_coverage_hook();
    init_coordinate_system_rh();
    _stencilResolver = null;
    _pbrFallbackResolver = null;
    _pbrIblFallbackResolver = null;
    bindingContext = null;
    _pbrBindingIdentity = null;
    _bindingsCache = /* @__PURE__ */ new Map();
    _cachedDevice = null;
    taskBindingWriter = null;
  }
});

// src/material/pbr/collect-pbr-bound-textures.ts
function collectPbrBoundTextures(mat) {
  const textures = [];
  for (const texture of [mat.baseColorTexture, mat.normalTexture, mat.ormTexture, mat.occlusionTexture, mat.emissiveTexture, mat.specGlossTexture]) {
    if (texture) {
      textures.push(texture);
    }
  }
  for (const extension of _getPbrExts().values()) {
    extension.textures?.(mat, textures);
  }
  return textures;
}
var init_collect_pbr_bound_textures = __esm({
  "src/material/pbr/collect-pbr-bound-textures.ts"() {
    "use strict";
    init_pbr_flags();
  }
});

// src/material/pbr/pbr-binding-decorator.ts
var pbrBindingDecorator;
var init_pbr_binding_decorator = __esm({
  "src/material/pbr/pbr-binding-decorator.ts"() {
    "use strict";
    pbrBindingDecorator = null;
  }
});

// src/resource/texture-allocation-release.ts
function releaseTextureAllocation(allocation, facade) {
  const references = getTextureReferenceStore();
  const count = (references.get(allocation) ?? 1) - 1;
  if (count <= 0) {
    allocation.destroy();
    if (facade) {
      _textureReleaseHook?.(facade);
    }
    references.set(allocation, 0);
    return true;
  }
  references.set(allocation, count);
  return false;
}
var _textureReleaseHook;
var init_texture_allocation_release = __esm({
  "src/resource/texture-allocation-release.ts"() {
    "use strict";
    init_texture_reference_store();
    _textureReleaseHook = null;
  }
});

// src/resource/texture-release.ts
function releaseTexture(texture) {
  return releaseTextureAllocation(texture.texture, texture);
}
var init_texture_release = __esm({
  "src/resource/texture-release.ts"() {
    "use strict";
    init_texture_allocation_release();
  }
});

// src/shader/ubo-layout.ts
function alignUp(offset, alignment) {
  return offset + alignment - 1 & ~(alignment - 1);
}
function typeInfo(type) {
  const info = TYPE_INFO[type];
  if (info) {
    return info;
  }
  const m = /^array<vec4<u32>,\s*(\d+)>$/.exec(type);
  if (m) {
    return { align: 16, size: Number(m[1]) * 16 };
  }
  throw new Error(`Unknown UBO field type: ${type}`);
}
function computeUboLayout(fields) {
  const _offsets = /* @__PURE__ */ new Map();
  const lines = [];
  let cursor = 0;
  for (const field of fields) {
    const info = typeInfo(field._type);
    cursor = alignUp(cursor, info.align);
    _offsets.set(field._name, cursor);
    lines.push(`${field._name}: ${field._type},`);
    cursor += info.size;
  }
  const _totalBytes = alignUp(cursor, 16);
  const _structBody = lines.join("\n");
  return {
    _totalBytes,
    _offsets,
    _structBody
  };
}
var TYPE_INFO;
var init_ubo_layout = __esm({
  "src/shader/ubo-layout.ts"() {
    "use strict";
    TYPE_INFO = {
      f32: { align: 4, size: 4 },
      u32: { align: 4, size: 4 },
      i32: { align: 4, size: 4 },
      "vec2<f32>": { align: 8, size: 8 },
      "vec3<f32>": { align: 16, size: 12 },
      "vec4<f32>": { align: 16, size: 16 },
      "vec4<u32>": { align: 16, size: 16 },
      "mat4x4<f32>": { align: 16, size: 64 }
    };
  }
});

// shaders/scene-uniforms.wgsl?raw
var scene_uniforms_default;
var init_scene_uniforms = __esm({
  "shaders/scene-uniforms.wgsl?raw"() {
    scene_uniforms_default = "struct SceneUniforms {\nviewProjection: mat4x4<f32>,\nview: mat4x4<f32>,\nvEyePosition: vec4<f32>,\nenvRotationY: f32,\n_envPad0: f32, _envPad1: f32, _envPad2: f32,\nvSphericalL00: vec4<f32>,\nvSphericalL1_1: vec4<f32>,\nvSphericalL10: vec4<f32>,\nvSphericalL11: vec4<f32>,\nvSphericalL2_2: vec4<f32>,\nvSphericalL2_1: vec4<f32>,\nvSphericalL20: vec4<f32>,\nvSphericalL21: vec4<f32>,\nvSphericalL22: vec4<f32>,\nvImageInfos: vec4<f32>, // exposureLinear, contrast, lodGenerationScale, toneMappingEnabled\nvFogInfos: vec4<f32>,\nvFogColor: vec4<f32>,\nclipPlane: vec4<f32>,\n}\n@group(0) @binding(0) var<uniform> scene: SceneUniforms;\n";
  }
});

// src/shader/scene-uniforms.ts
var SCENE_UBO_WGSL;
var init_scene_uniforms2 = __esm({
  "src/shader/scene-uniforms.ts"() {
    "use strict";
    init_scene_uniforms();
    SCENE_UBO_WGSL = scene_uniforms_default;
  }
});

// src/shader/binding-extension.ts
var bindingExtension;
var init_binding_extension = __esm({
  "src/shader/binding-extension.ts"() {
    "use strict";
    bindingExtension = null;
  }
});

// src/shader/shader-composer.ts
function replaceSections(template, markers, sections) {
  for (let index = 0; index < markers.length; index++) {
    template = template.replace(markers[index], sections[index]);
  }
  return template;
}
function topoSort(fragments) {
  const nodes = /* @__PURE__ */ new Map();
  for (const f of fragments) {
    if (nodes.has(f._id)) {
      throw Error();
    }
    nodes.set(f._id, { _fragment: f, _remaining: f._dependencies?.length ?? 0, _dependents: [] });
  }
  for (const f of fragments) {
    for (const d of f._dependencies ?? []) {
      const dependency = nodes.get(d);
      if (!dependency) {
        throw Error();
      }
      dependency._dependents.push(f._id);
    }
  }
  const q = [];
  for (const [id, node] of nodes) {
    if (node._remaining === 0) {
      q.push(id);
    }
  }
  q.sort();
  const out = [];
  let qi = 0;
  while (qi < q.length) {
    const id = q[qi++];
    const node = nodes.get(id);
    out.push(node._fragment);
    for (const d of node._dependents) {
      const dependent = nodes.get(d);
      if (--dependent._remaining === 0) {
        let i = qi;
        while (i < q.length && q[i] < d) {
          i++;
        }
        q.splice(i, 0, d);
      }
    }
  }
  if (out.length !== fragments.length) {
    throw Error();
  }
  return out;
}
function dedup(base, extra) {
  const seen = /* @__PURE__ */ new Set();
  const all = [];
  for (const list of [base, extra]) {
    for (const value of list) {
      if (!seen.has(value._name)) {
        seen.add(value._name);
        all.push(value);
      }
    }
  }
  return all;
}
function injectSlots(tpl, sorted, key) {
  return tpl.replace(SLOT_RE, (_, slot) => {
    const parts = [];
    for (const f of sorted) {
      const s = f[key];
      if (s?.[slot]) {
        parts.push(s[slot]);
      }
    }
    return parts.join("\n");
  });
}
function composeShader(template, fragments, meshVertexLayout) {
  const sorted = topoSort(fragments);
  const fragAttrs = [];
  const fragVaryings = [];
  const helpers = [];
  const vHelpers = [];
  const vBuiltins = [];
  for (const f of sorted) {
    if (f._vertexAttributes) {
      fragAttrs.push(...f._vertexAttributes);
    }
    if (f._varyings) {
      fragVaryings.push(...f._varyings);
    }
    if (f._helperFunctions) {
      helpers.push(f._helperFunctions);
    }
    if (f._vertexHelperFunctions) {
      vHelpers.push(f._vertexHelperFunctions);
    }
    for (const b of f._vertexBuiltins ?? []) {
      vBuiltins.push(wgsl`@builtin(${b._builtin}) ${b._name}:${b._type},`);
    }
  }
  const allAttrs = dedup(template._baseVertexAttributes, fragAttrs);
  const inputLines = [];
  const _vertexBufferLayouts = [];
  const groups = /* @__PURE__ */ new Map();
  for (let i = 0; i < allAttrs.length; i++) {
    const a = allAttrs[i];
    const meshLayout = a._stepMode !== "instance" ? meshVertexLayout?.[a._name] : void 0;
    inputLines.push(wgsl`@location(${i}) ${a._name}:${a._type},`);
    let layout = a._bufferGroup ? groups.get(a._bufferGroup) : void 0;
    if (!layout) {
      layout = {
        arrayStride: meshLayout?._stride ?? a._arrayStride,
        stepMode: a._stepMode ?? "vertex",
        attributes: []
      };
      if (a._bufferGroup) {
        groups.set(a._bufferGroup, layout);
      } else {
        _vertexBufferLayouts.push(layout);
      }
    }
    layout.attributes.push({ shaderLocation: i, offset: meshLayout?._offset ?? a._offset ?? 0, format: a._gpuFormat });
  }
  for (const layout of groups.values()) {
    _vertexBufferLayouts.push(layout);
  }
  let nextLoc = allAttrs.length;
  for (const f of sorted) {
    if (f._pipelineVertexBuffers) {
      const r = f._pipelineVertexBuffers(nextLoc);
      _vertexBufferLayouts.push(...r._buffers);
      nextLoc = r._nextLoc;
    }
  }
  const allVary = dedup(template._baseVaryings, fragVaryings);
  const varyBody = wgsl`@builtin(position) clipPos:vec4f,\n` + allVary.map((v, i) => wgsl`@location(${i}) ${v._name}:${v._type},`).join("\n");
  const hasMaterialUbo = !!(template._baseMaterialUboFields && template._baseMaterialUboFields.length > 0);
  const meshFields = [...template._baseMeshUboFields];
  const materialFields = hasMaterialUbo ? [...template._baseMaterialUboFields] : [];
  for (const f of sorted) {
    if (f._uboFields?.length) {
      (hasMaterialUbo ? materialFields : meshFields).push(...f._uboFields);
    }
  }
  const _meshUboSpec = computeUboLayout(meshFields);
  const _materialUboSpec = hasMaterialUbo ? computeUboLayout(materialFields) : void 0;
  const meshBGL = [{ binding: 0, visibility: STAGE_VERTEX | STAGE_FRAGMENT, buffer: { type: "uniform" } }];
  if (hasMaterialUbo) {
    meshBGL.push({ binding: 1, visibility: STAGE_FRAGMENT, buffer: { type: "uniform" } });
  }
  const shadowBGL = [];
  const vDecls = [];
  const fDecls = [];
  let mb = hasMaterialUbo ? 2 : 1, sb = 0;
  function addBinding(d) {
    const isShadow = d._group === "shadow";
    const b = isShadow ? sb++ : mb++;
    const g = isShadow ? 2 : 1;
    const entry = { binding: b, visibility: d._visibility };
    const bindingType = d._type;
    let qualifier = "";
    let declarationType;
    if (bindingExtension) {
      const extension = bindingExtension(d, entry);
      if (extension) {
        qualifier = extension._qualifier;
        declarationType = extension._declarationType;
      }
    }
    switch (bindingType._kind) {
      case "uniform-buffer":
        entry.buffer = { type: "uniform" };
        qualifier = "<uniform>";
        declarationType = `${d._name}Uniforms`;
        break;
      case "texture": {
        const defaultSampleType = bindingType._textureType === "texture_depth_2d" ? "depth" : bindingType._textureType === "texture_2d<u32>" ? "uint" : "float";
        entry.texture = {
          sampleType: bindingType._sampleType ?? defaultSampleType,
          viewDimension: textureViewDimension?.(bindingType._textureType) ?? (bindingType._textureType.includes("array") ? "2d-array" : bindingType._textureType.includes("cube") ? "cube" : "2d")
        };
        declarationType = bindingType._textureType;
        break;
      }
      case "sampler":
        entry.sampler = {
          type: bindingType._samplerType === "sampler_comparison" ? "comparison" : bindingType._samplerType === "sampler_non_filtering" ? "non-filtering" : "filtering"
        };
        declarationType = bindingType._samplerType === "sampler_non_filtering" ? "sampler" : bindingType._samplerType;
        break;
      case "storage-texture":
        entry.storageTexture = {
          access: bindingType._gpuAccess,
          format: bindingType._format
        };
        declarationType = `texture_storage_2d<${bindingType._format},${bindingType._access}>`;
        break;
    }
    (isShadow ? shadowBGL : meshBGL).push(entry);
    const w = wgsl`@group(${g})@binding(${b}) var${qualifier} ${d._name}:${declarationType};`;
    if (d._visibility & STAGE_VERTEX) {
      vDecls.push(w);
    }
    if (d._visibility & STAGE_FRAGMENT) {
      fDecls.push(w);
    }
  }
  for (const d of template._baseVertexBindings ?? []) {
    addBinding(d);
  }
  for (const f of sorted) {
    for (const d of f._vertexBindings ?? []) {
      addBinding(d);
    }
  }
  for (const d of template._baseBindings ?? []) {
    addBinding(d);
  }
  for (const group of MATERIAL_BINDING_GROUPS) {
    for (const f of sorted) {
      for (const d of f._bindings ?? []) {
        if ((d._group ?? "mesh") === group) {
          addBinding(d);
        }
      }
    }
  }
  const _fragmentKey = sorted.map((f) => f._id).join("|");
  const vertexInputs = inputLines.join("\n");
  const vParams = (vBuiltins.length ? vBuiltins.join("\n") + "\n" : "") + vertexInputs;
  const meshStruct = wgsl`struct MeshUniforms{\n${_meshUboSpec._structBody}\n}`;
  const materialStruct = _materialUboSpec ? wgsl`\nstruct MaterialUniforms{\n${_materialUboSpec._structBody}\n}\n@group(1)@binding(1) var<uniform> material:MaterialUniforms;` : "";
  let vertexWGSL = replaceSections(template._vertexTemplate, VERTEX_SECTIONS, [
    SCENE_UBO_WGSL,
    meshStruct,
    wgsl`struct VertexInput{\n${vertexInputs}\n}`,
    wgsl`struct VertexOutput{\n${varyBody}\n}`,
    vDecls.join("\n"),
    vParams,
    vHelpers.join("\n")
  ]);
  vertexWGSL = injectSlots(vertexWGSL, sorted, "_vertexSlots");
  let fragmentWGSL = replaceSections(template._fragmentTemplate, FRAGMENT_SECTIONS, [
    SCENE_UBO_WGSL,
    meshStruct + materialStruct,
    wgsl`struct FragmentInput{\n${varyBody}\n}`,
    helpers.join("\n"),
    fDecls.join("\n")
  ]);
  fragmentWGSL = injectSlots(fragmentWGSL, sorted, "_fragmentSlots");
  const _meshBGLDescriptor = { entries: meshBGL };
  const _shadowBGLDescriptor = shadowBGL.length ? { entries: shadowBGL } : null;
  return {
    _vertexWGSL: wgsl`${vertexWGSL}`,
    _fragmentWGSL: wgsl`${fragmentWGSL}`,
    _meshBGLDescriptor,
    _shadowBGLDescriptor,
    _vertexBufferLayouts,
    _meshUboSpec,
    _materialUboSpec,
    _fragmentKey
  };
}
var STAGE_VERTEX, STAGE_FRAGMENT, VERTEX_SECTIONS, FRAGMENT_SECTIONS, MATERIAL_BINDING_GROUPS, textureViewDimension, SLOT_RE;
var init_shader_composer = __esm({
  "src/shader/shader-composer.ts"() {
    "use strict";
    init_ubo_layout();
    init_scene_uniforms2();
    init_wgsl();
    init_binding_extension();
    STAGE_VERTEX = 1;
    STAGE_FRAGMENT = 2;
    VERTEX_SECTIONS = ["/*SU*/", "/*MU*/", "/*VI*/", "/*VO*/", "/*VD*/", "/*VP*/", "/*VH*/"];
    FRAGMENT_SECTIONS = ["/*SU*/", "/*MU*/", "/*FI*/", "/*HF*/", "/*FB*/"];
    MATERIAL_BINDING_GROUPS = ["mesh", "shadow"];
    textureViewDimension = null;
    SLOT_RE = /\/\*([A-Z_0-9]+)\*\//g;
  }
});

// src/render/mesh-light-layout.ts
function appendMeshLightUboFields(fields) {
  fields.push({ _name: "lc", _type: "u32" });
  fields.push({ _name: "li", _type: `array<vec4<u32>, ${Math.ceil(MAX_LIGHTS / 4)}>` });
}
function meshLightIndexWGSL(meshVar, functionName = "mli") {
  return wgsl`fn ${functionName}(i: u32) -> u32 { return ${meshVar}.li[i / 4u][i % 4u]; }`;
}
var init_mesh_light_layout = __esm({
  "src/render/mesh-light-layout.ts"() {
    "use strict";
    init_types();
    init_wgsl();
  }
});

// src/material/pbr/pbr-image-processing-output-wgsl.ts
var PBR_EXPOSURE_WGSL, PBR_DISPLAY_OUTPUT_WGSL;
var init_pbr_image_processing_output_wgsl = __esm({
  "src/material/pbr/pbr-image-processing-output-wgsl.ts"() {
    "use strict";
    init_wgsl();
    PBR_EXPOSURE_WGSL = wgsl`color*=scene.vImageInfos.x;`;
    PBR_DISPLAY_OUTPUT_WGSL = wgsl`color=pow(color,vec3<f32>(1.0/2.2));
color=clamp(color,vec3<f32>(0.0),vec3<f32>(1.0));
let highContrast=color*color*(3.0-2.0*color);
if(scene.vImageInfos.y<1.0){color=mix(vec3<f32>(0.5),color,scene.vImageInfos.y);}
else{color=mix(color,highContrast,scene.vImageInfos.y-1.0);}
color=max(color,vec3<f32>(0.0));`;
  }
});

// src/material/pbr/pbr-brdf-wgsl.ts
var PBR_BRDF_WGSL, PBR_ROUGHNESS_WGSL, PBR_SPECULAR_AA_WGSL;
var init_pbr_brdf_wgsl = __esm({
  "src/material/pbr/pbr-brdf-wgsl.ts"() {
    "use strict";
    init_wgsl();
    PBR_BRDF_WGSL = wgsl`
const PI:f32=3.14159265358979323846;
fn distributionGGX(NdotH:f32,alphaG:f32)->f32{
let a2=alphaG*alphaG;
let d=NdotH*NdotH*(a2-1.0)+1.0;
return a2/(PI*d*d);
}
fn geometrySmithGGX(NdotL:f32,NdotV:f32,alphaG:f32)->f32{
let a2=alphaG*alphaG;
let gl=NdotL*sqrt(NdotV*(NdotV-a2*NdotV)+a2);
let gv=NdotV*sqrt(NdotL*(NdotL-a2*NdotL)+a2);
return 0.5/(gl+gv);
}
fn fresnelSchlick(cosTheta:f32,F0:vec3<f32>,F90:vec3<f32>)->vec3<f32>{
let t=1.0-cosTheta;
let t2=t*t;
return F0+(F90-F0)*(t2*t2*t);
}
`;
    PBR_ROUGHNESS_WGSL = wgsl`var alphaG=roughness*roughness+0.0005;
var AA_factor_x=0.0;
var AA_factor_y=0.0;`;
    PBR_SPECULAR_AA_WGSL = wgsl`{let nDfdx_AA=dpdx(N);
let nDfdy_AA=dpdy(N);
let slopeSquare_AA=max(dot(nDfdx_AA,nDfdx_AA),dot(nDfdy_AA,nDfdy_AA));
AA_factor_x=pow(saturate(slopeSquare_AA),0.333);
AA_factor_y=sqrt(slopeSquare_AA)*0.75;
alphaG+=AA_factor_y;}`;
  }
});

// src/material/pbr/pbr-template.ts
function createPbrTemplate(config) {
  const {
    _hasSingleLight = false,
    _hasMultiLight = false,
    _singleLightWGSL = "",
    _singleLightBlock = "",
    _multiLightWGSL = "",
    _multiLightLoop = "",
    _tangentNormal,
    _cotangentNormal,
    _flatGeometricNormal = false,
    _flatNormalWgsl = "",
    _hasEmissiveTexture = false,
    _specGloss,
    _hasDoubleSided = false,
    _hasTonemap = false,
    _fogHelper = "",
    _fogBlock = "",
    _toneMappingHelpers = "",
    _toneMappingCall = "",
    _hasAlphaBlend = false,
    _hasSpecularAA = false,
    _hasGammaAlbedo = false,
    _hasBaseColorFactor = false,
    _hasMorph = false,
    _hasOcclusion = false,
    _hasEmissiveColor = false,
    _hasReflectanceExt = false,
    _hasIbl = false,
    _hasAnisotropy = false,
    _anisoBrdfFunctions = "",
    _anisoTBBlock = "",
    _ext,
    _gammaBaseColor,
    _noColorOutput = false,
    _esmShadowOutput = false,
    _esmShadowDepthCode = ""
  } = config;
  const hasNormal = !!_tangentNormal;
  const hasAnyNormal = hasNormal || !!_cotangentNormal;
  const _baseVertexAttributes = [
    { _name: "position", _type: "vec3<f32>", _gpuFormat: "float32x3", _arrayStride: 12 },
    { _name: "normal", _type: "vec3<f32>", _gpuFormat: "float32x3", _arrayStride: 12 }
  ];
  if (hasNormal) {
    _baseVertexAttributes.push({ _name: "tangent", _type: "vec4<f32>", _gpuFormat: "float32x4", _arrayStride: 16 });
  }
  _baseVertexAttributes.push({ _name: "uv", _type: "vec2<f32>", _gpuFormat: "float32x2", _arrayStride: 8 });
  if (_ext) {
    _baseVertexAttributes.push(..._ext.extraVertexAttributes);
  }
  const _baseVaryings = [
    { _name: "worldPos", _type: "vec3<f32>" },
    { _name: "worldNormal", _type: "vec3<f32>" }
  ];
  if (hasNormal) {
    _baseVaryings.push({ _name: "worldTangent", _type: "vec3<f32>" }, { _name: "worldBitangent", _type: "vec3<f32>" });
  }
  _baseVaryings.push({ _name: "uv", _type: "vec2<f32>" });
  if (_ext) {
    _baseVaryings.push(..._ext.extraVaryings);
  }
  const _baseMeshUboFields = [{ _name: "world", _type: "mat4x4<f32>" }];
  appendMeshLightUboFields(_baseMeshUboFields);
  const _baseMaterialUboFields = [
    { _name: "environmentIntensity", _type: "f32" },
    { _name: "directIntensity", _type: "f32" },
    { _name: "reflectance", _type: "f32" },
    { _name: "materialAlpha", _type: "f32" },
    ..._hasBaseColorFactor ? [{ _name: "baseColorFactor", _type: "vec4<f32>" }] : [],
    // glTF metallicFactor / roughnessFactor (default 1.0) — applied over MR texture channels.
    { _name: "metallicFactor", _type: "f32" },
    { _name: "roughnessFactor", _type: "f32" },
    { _name: "normalScale", _type: "f32" },
    { _name: "lightFalloffMode", _type: "f32" },
    // Anisotropy UBO field stays on the base template because anisotropy is
    // template-only (no ShaderFragment) — the anisotropyExt just writes its
    // slice through the unified ext.writeUbo hook.
    ..._hasAnisotropy ? [{ _name: "anisotropyParams", _type: "vec4<f32>" }] : [],
    // ── Extension fields (per-texture UV transforms, etc.) ─
    ..._ext ? _ext.extraMaterialUboFields : []
  ];
  const tex2d = (name, sampler) => [
    { _name: name, _type: { _kind: "texture", _textureType: "texture_2d<f32>" }, _visibility: STAGE_FRAGMENT2 },
    { _name: sampler, _type: { _kind: "sampler", _samplerType: "sampler" }, _visibility: STAGE_FRAGMENT2 }
  ];
  const _baseBindings = tex2d("baseColorTexture", "baseColorSampler");
  if (hasAnyNormal) {
    _baseBindings.push(...tex2d("normalTexture", "normalSampler_"));
  }
  _baseBindings.push(...tex2d("ormTexture", "ormSampler"));
  if (_ext) {
    _baseBindings.push(..._ext.extraBindings);
  }
  if (_hasEmissiveTexture) {
    _baseBindings.push(...tex2d("emissiveTexture", "emissiveSampler"));
  }
  if (_specGloss) {
    _baseBindings.push(...tex2d("specGlossTexture", "specGlossSampler"));
  }
  if (_esmShadowOutput) {
    _baseBindings.push({ _name: "shadowParams", _type: { _kind: "uniform-buffer" }, _visibility: STAGE_FRAGMENT2 });
  }
  const posVar = _hasMorph ? "morphedPos" : "position";
  const normVar = _hasMorph ? "morphedNorm" : "normal";
  const tangentBlock = _tangentNormal ? _tangentNormal.tangentFrameVertex(normVar) : "";
  const _vertexTemplate = wgsl`/*SU*/
/*MU*/
@group(1) @binding(0) var<uniform> mesh: MeshUniforms;
/*VH*/
/*VD*/
/*VO*/
@vertex fn main(
/*VP*/
) -> VertexOutput {
var out: VertexOutput;
/*VR*/
var finalWorld = mesh.world;
/*VW*/
let worldPos4 = finalWorld * vec4<f32>(${posVar}, 1.0);
out.worldPos = worldPos4.xyz;
out.clipPos = scene.viewProjection * worldPos4;
out.worldNormal = (finalWorld * vec4<f32>(normalize(${normVar}), 0.0)).xyz;
${tangentBlock}
out.uv = uv;
    ${_ext ? _ext.vertexBodyExtra : ""}/*VB*/
return out;
}`;
  const normalUV = _ext?.uvForNormal ?? "input.uv";
  const normalScaleMod = _ext?.normalScaleMod ?? "";
  const normalRef = _ext?.normalScaleMod ? "scaledNormal" : "normalMapRaw";
  const normalRefCt = _ext?.normalScaleMod ? "scaledNormalCT" : "normalMapSample";
  let normalBlock;
  if (_tangentNormal) {
    normalBlock = _tangentNormal.tangentNormalFragment(normalUV, normalScaleMod, normalRef);
  } else if (_cotangentNormal) {
    normalBlock = _cotangentNormal.cotangentNormalFragment(normalUV, normalScaleMod, normalRefCt);
  } else if (_flatGeometricNormal && _flatNormalWgsl) {
    normalBlock = `${_flatNormalWgsl}`;
  } else {
    normalBlock = wgsl`var N_geom=normalize(input.worldNormal);
var N=N_geom;`;
  }
  const anisotropyTBBlock = _hasAnisotropy ? _anisoTBBlock : "";
  const vertexColorMod = _ext?.baseColorMod ?? "";
  const baseColorFactorRgb = _hasBaseColorFactor ? "*material.baseColorFactor.rgb" : "";
  const baseColorFactorAlpha = _hasBaseColorFactor ? "*material.baseColorFactor.a" : "";
  const baseColorDecode = _hasGammaAlbedo ? _gammaBaseColor(baseColorFactorRgb, baseColorFactorAlpha, vertexColorMod) : wgsl`var baseColor=baseColorSample.rgb${baseColorFactorRgb};
var alpha=baseColorSample.a${baseColorFactorAlpha};${vertexColorMod}`;
  const specGlossUV = _ext?.uvForSpecGloss ?? "input.uv";
  const roughnessMetallic = _specGloss ? _specGloss.specGlossRoughness(specGlossUV) : wgsl`var roughness=clamp(orm.g*material.roughnessFactor,0.0,1.0);
var metallic=orm.b*material.metallicFactor;`;
  const emissiveUV = _ext?.uvForEmissive ?? "input.uv";
  const emissiveDefault = _hasEmissiveColor || !_hasEmissiveTexture ? wgsl`var emissive:vec3f;` : wgsl`let emissive=textureSample(emissiveTexture,emissiveSampler,${emissiveUV}).rgb;`;
  const occlusionDefault = _hasReflectanceExt ? `` : _ext?.occlusionOverride ? _ext.occlusionOverride : _hasOcclusion ? wgsl`var occlusion=orm.r;` : wgsl`var occlusion=1.0;`;
  const f0Default = _specGloss ? _specGloss.SPEC_GLOSS_F0 : _hasReflectanceExt ? `` : wgsl`let dielectricF0=material.reflectance;
var colorF0=mix(vec3<f32>(dielectricF0),baseColor,metallic);
let colorF90=vec3<f32>(1.0);
var surfaceAlbedo=baseColor*(1.0-dielectricF0)*(1.0-metallic);`;
  const specularAABlock = _hasSpecularAA ? PBR_SPECULAR_AA_WGSL : "";
  const directLightBlock = _hasMultiLight ? _multiLightLoop : _hasSingleLight ? _singleLightBlock : wgsl`var directDiffuse=vec3<f32>(0.0);
var directSpecular=vec3<f32>(0.0);
/*BL*/`;
  const toneMappingHelpersBlock = _hasTonemap ? _toneMappingHelpers : "";
  const tonemapBlock = _hasTonemap ? _toneMappingCall : PBR_EXPOSURE_WGSL;
  const fogHelper = _fogHelper;
  const fogBlock = _fogBlock;
  const alphaBlock = _noColorOutput ? "" : _hasAlphaBlend ? wgsl`var finalAlpha=alpha*material.materialAlpha;
var luminanceOverAlpha=0.0;
/*BA*/
luminanceOverAlpha+=dot(${_hasIbl ? wgsl`finalSpecularScaled` : wgsl`directSpecular`},vec3<f32>(0.2126,0.7152,0.0722));
finalAlpha=saturate(finalAlpha+luminanceOverAlpha*luminanceOverAlpha);
/*FA*/
return vec4<f32>(color,finalAlpha);` : wgsl`return vec4<f32>(color,alpha*material.materialAlpha);`;
  const doubleSidedEntry = _hasDoubleSided ? wgsl`@fragment fn main(input: FragmentInput, @builtin(front_facing) frontFacing: bool)${_noColorOutput ? "" : " -> @location(0) vec4<f32>"} {` : wgsl`@fragment fn main(input: FragmentInput)${_noColorOutput ? "" : " -> @location(0) vec4<f32>"} {`;
  const doubleSidedGeomFlip = _flatGeometricNormal ? "" : " N_geom = -N_geom;";
  const doubleSidedFlip = _hasDoubleSided ? wgsl`if (!frontFacing) { N = -N;${doubleSidedGeomFlip} }` : "";
  const lightBlock = (_hasSingleLight || _hasMultiLight) && !_noColorOutput ? wgsl`${_hasMultiLight ? _multiLightWGSL : _singleLightWGSL}
@group(0) @binding(1) var<uniform> lights: lightsUniforms;
${meshLightIndexWGSL("mesh")}` : "";
  const anisoBrdfBlock = _hasAnisotropy ? _anisoBrdfFunctions : "";
  const fragmentHelpers = _ext?.fragmentHelpers ?? "";
  const fragmentPrelude = _ext?.fragmentPrelude ?? "";
  const baseColorUV = _ext?.uvForBaseColor ?? "input.uv";
  const ormUV = _ext?.uvForOrm ?? "input.uv";
  const _fragmentTemplate = wgsl`/*SU*/
${_esmShadowOutput ? "struct shadowParamsUniforms { biasAndScale: vec4<f32>, depthValues: vec4<f32>, }" : ""}
/*MU*/
@group(1) @binding(0) var<uniform> mesh: MeshUniforms;
/*HF*/
/*FB*/
/*FI*/
${PBR_BRDF_WGSL}
${toneMappingHelpersBlock}
${fogHelper}
${anisoBrdfBlock}
${lightBlock}
${fragmentHelpers}
${doubleSidedEntry}
${fragmentPrelude}/*SV*/
let baseColorSample=textureSample(baseColorTexture,baseColorSampler,${baseColorUV});
${baseColorDecode}
let orm=textureSample(ormTexture,ormSampler,${ormUV}).rgb;
${occlusionDefault}
${roughnessMetallic}
${emissiveDefault}
/*AT*/
${// When the fragment terminates early (no color output, or ESM shadow
  // depth output), emit only the terminating return. Appending the
  // color-path body after the return would make it unreachable and
  // trigger a "code is unreachable" shader compilation warning.
  _noColorOutput ? "return;" : _esmShadowOutput ? _esmShadowDepthCode : wgsl`${normalBlock}
${doubleSidedFlip}
${anisotropyTBBlock}
/*AC*/
let V=normalize(scene.vEyePosition.xyz-input.worldPos);
var NdotVUnclamped=dot(N,V);
var NdotV=abs(NdotVUnclamped)+0.0000001;
${f0Default}
/*MF*/
${PBR_ROUGHNESS_WGSL}
${specularAABlock}
${directLightBlock}
var color=directDiffuse+directSpecular+emissive;
/*AI*/
/*NI*/
/*IP_BEGIN*/${fogBlock}
${tonemapBlock}
${PBR_DISPLAY_OUTPUT_WGSL}/*IP_END*/
/*BC*/
${alphaBlock}`}
}`;
  return {
    _vertexTemplate,
    _fragmentTemplate,
    _baseMeshUboFields,
    _baseMaterialUboFields,
    _baseVertexAttributes,
    _baseVaryings,
    _baseBindings
  };
}
var STAGE_FRAGMENT2;
var init_pbr_template = __esm({
  "src/material/pbr/pbr-template.ts"() {
    "use strict";
    init_mesh_light_layout();
    init_wgsl();
    init_pbr_image_processing_output_wgsl();
    init_pbr_brdf_wgsl();
    STAGE_FRAGMENT2 = 2;
  }
});

// src/material/pbr/pbr-compose.ts
function _pbrLazyWgslNeeds(features, meshFeatures) {
  return ((features & PBR_HAS_NORMAL_MAP) !== 0 ? (meshFeatures & MSH_HAS_TANGENTS) !== 0 ? PBR_LAZY_TANGENT_NORMAL : PBR_LAZY_COTANGENT_NORMAL : 0) | ((features & PBR_HAS_SPEC_GLOSS) !== 0 ? PBR_LAZY_SPEC_GLOSS : 0);
}
function _pbrComposeKey(features, features2, meshFeatures, sceneFeatures, lightMode, singleLightType, vbKey, uv2Mask, pluginIndex, taskExtension) {
  return `${features}:${features2}:${meshFeatures}:${sceneFeatures}:${lightMode}:${singleLightType}${vbKey}:${uv2Mask}:${pluginIndex}${taskComposition?.key(taskExtension) ?? ""}`;
}
function createPbrComposer(deps) {
  const cache = /* @__PURE__ */ new Map();
  const {
    _singleLightWGSL,
    _getSingleLightBlock,
    _multiLightWGSL,
    _multiLightLoop,
    _tm,
    _fogHelper,
    _fogBlock,
    _createPbrTemplateExt,
    _flatNormalWgsl,
    _tangentNormal,
    _cotangentNormal,
    _specGloss,
    _createPbrShadowFragment,
    _shadowLights,
    _createThinInstanceFragment
  } = deps;
  function composePbr(features, features2 = 0, meshFeatures = 0, sceneFeatures = 0, lightMode = 0, singleLightType = "", _esmShadowDepthCode = "", vbStrides, vbKey = "", uv2Mask = 0, pluginIndex = 0, taskExtension) {
    const ckey = _pbrComposeKey(features, features2, meshFeatures, sceneFeatures, lightMode, singleLightType, vbKey, uv2Mask, pluginIndex, taskExtension);
    const cached = cache.get(ckey);
    if (cached) {
      return cached;
    }
    const has = (bit) => (features & bit) !== 0;
    const hasMesh = (bit) => (meshFeatures & bit) !== 0;
    const hasScene = (bit) => (sceneFeatures & bit) !== 0;
    const lazyNeeds = _pbrLazyWgslNeeds(features, meshFeatures);
    const hasNormal = (lazyNeeds & PBR_LAZY_TANGENT_NORMAL) !== 0;
    const hasCotangent = (lazyNeeds & PBR_LAZY_COTANGENT_NORMAL) !== 0;
    const _hasAnyNormal = hasNormal || hasCotangent;
    const hasSpecGloss = (lazyNeeds & PBR_LAZY_SPEC_GLOSS) !== 0;
    const _hasReflectanceExt = has(PBR_HAS_METALLIC_REFLECTANCE_MAP | PBR_HAS_REFLECTANCE_MAP) || (features2 & PBR2_HAS_REFLECTANCE_FACTORS) !== 0;
    const extensionIbl = _extensionIblResolver?.(features, features2) ?? false;
    const _hasIbl = hasScene(PBR_HAS_ENV) || extensionIbl;
    const _hasMorph = hasMesh(MSH_HAS_MORPH_TARGETS);
    const hasShadow = hasMesh(MSH_RECEIVE_SHADOWS);
    const _hasAnisotropy = has(PBR_HAS_ANISOTROPY);
    const _anisoHooks = _hasAnisotropy ? _getPbrExts().get("anisotropy") : void 0;
    const _gammaHooks = has(PBR_HAS_GAMMA_ALBEDO) ? _getPbrExts().get("gamma-albedo") : void 0;
    const _skyboxHooks = has(PBR_HAS_SKYBOX) ? _getPbrExts().get("skybox") : void 0;
    const _hasEmissiveColor = has(PBR_HAS_EMISSIVE_COLOR);
    const _hasEmissiveTexture = has(PBR_HAS_EMISSIVE);
    const hasTI = hasMesh(MSH_HAS_THIN_INSTANCES);
    const _hasUvTransform = (features2 & PBR2_HAS_UV_TRANSFORM) !== 0;
    const _hasVertexColor = hasMesh(MSH_HAS_VERTEX_COLOR);
    const _hasUv2 = (features2 & PBR2_HAS_UV2) !== 0 && hasMesh(MSH_HAS_UV2);
    const needsExt = _hasUvTransform || _hasVertexColor || _hasUv2;
    const _hasSpecularAA = has(PBR_HAS_SPECULAR_AA);
    const _ext = needsExt && _createPbrTemplateExt ? _createPbrTemplateExt({
      _hasUvTransform,
      _hasVertexColor,
      _hasUv2,
      _uv2Mask: uv2Mask,
      _features2: features2,
      _hasAnyNormal,
      _hasEmissiveTexture,
      _hasSpecGloss: hasSpecGloss
    }) : void 0;
    const template = createPbrTemplate({
      _hasSingleLight: lightMode === 1,
      _hasMultiLight: lightMode === 2,
      _singleLightWGSL,
      _singleLightBlock: lightMode === 1 && _getSingleLightBlock ? _getSingleLightBlock(singleLightType) : "",
      _multiLightWGSL,
      _multiLightLoop,
      _tangentNormal: hasNormal ? _tangentNormal : void 0,
      _cotangentNormal: hasCotangent ? _cotangentNormal : void 0,
      _flatGeometricNormal: !_hasAnyNormal && hasMesh(MSH_FLAT_NORMAL),
      _flatNormalWgsl,
      _hasEmissiveTexture,
      _specGloss: hasSpecGloss ? _specGloss : void 0,
      _hasDoubleSided: has(PBR_HAS_DOUBLE_SIDED),
      _hasTonemap: hasScene(PBR_HAS_TONEMAP),
      _fogHelper: hasScene(PBR_HAS_FOG) ? _fogHelper : "",
      _fogBlock: hasScene(PBR_HAS_FOG) ? _fogBlock : "",
      _toneMappingHelpers: _tm?.helpersWGSL,
      _toneMappingCall: _tm?.callWGSL,
      _hasAlphaBlend: has(PBR_HAS_ALPHA_BLEND),
      _hasSpecularAA,
      _hasGammaAlbedo: has(PBR_HAS_GAMMA_ALBEDO),
      _hasBaseColorFactor: (features2 & PBR2_HAS_BASE_COLOR_FACTOR) !== 0,
      _hasMorph,
      _hasOcclusion: has(PBR_HAS_OCCLUSION) && !_hasReflectanceExt,
      _hasEmissiveColor,
      _hasReflectanceExt,
      _hasIbl,
      _hasAnisotropy,
      _anisoBrdfFunctions: _anisoHooks?._anisoBrdf,
      _anisoTBBlock: _anisoHooks?._anisoTB(hasNormal, (features2 & _anisoHooks._anisoTexBit) !== 0),
      _ext,
      _gammaBaseColor: _gammaHooks?._gammaBaseColor,
      _noColorOutput: (features2 & PBR2_NO_COLOR_OUTPUT) !== 0,
      _esmShadowOutput: (features2 & PBR2_ESM_SHADOW_OUTPUT) !== 0,
      _esmShadowDepthCode
    });
    const frags = [];
    const fragCtx = {
      _sceneFeatures: sceneFeatures,
      _lightMode: lightMode,
      _features: features,
      _features2: features2,
      _pi: pluginIndex,
      _meshFeatures: meshFeatures,
      _uv2Mask: _hasUv2 ? uv2Mask : 0,
      _hasIbl,
      _hasAnyNormal,
      _hasSpecularAA,
      _anisoBentNormalCode: _anisoHooks?._anisoBentNormal,
      _iblSkyboxCalc: _skyboxHooks?._skyboxCalc
    };
    if (extensionIbl) {
      fragCtx._hasSceneIbl = hasScene(PBR_HAS_ENV);
    }
    for (const regExt of _getPbrExts().values()) {
      if (regExt.frag) {
        const fr = regExt.frag(fragCtx);
        if (fr) {
          frags.push(fr);
        }
      }
    }
    if (hasShadow && _createPbrShadowFragment) {
      frags.push(_createPbrShadowFragment([..._shadowLights]));
    }
    if (hasTI && _createThinInstanceFragment) {
      frags.push(_createThinInstanceFragment(hasMesh(MSH_HAS_INSTANCE_COLOR)));
    }
    taskComposition?.append(taskExtension, fragCtx, frags);
    const composed = frags.reduce((shader, fragment) => fragment._pc?.(shader) ?? shader, composeShader(template, frags, vbStrides));
    cache.set(ckey, composed);
    return composed;
  }
  return Object.assign(composePbr, { _c: cache });
}
var PBR_LAZY_TANGENT_NORMAL, PBR_LAZY_COTANGENT_NORMAL, PBR_LAZY_SPEC_GLOSS, taskComposition, _extensionIblResolver;
var init_pbr_compose = __esm({
  "src/material/pbr/pbr-compose.ts"() {
    "use strict";
    init_shader_composer();
    init_pbr_template();
    init_pbr_flag_bits();
    init_pbr_flags();
    init_mesh_features();
    PBR_LAZY_TANGENT_NORMAL = 2;
    PBR_LAZY_COTANGENT_NORMAL = 4;
    PBR_LAZY_SPEC_GLOSS = 8;
    taskComposition = null;
    _extensionIblResolver = null;
  }
});

// src/material/pbr/tone-mapping.ts
var StandardToneMapping;
var init_tone_mapping = __esm({
  "src/material/pbr/tone-mapping.ts"() {
    "use strict";
    init_wgsl();
    StandardToneMapping = {
      id: "standard",
      helpersWGSL: "",
      callWGSL: wgsl`color*=scene.vImageInfos.x;
color=1.0-exp2(-1.590579*color);`
    };
  }
});

// src/render/mesh-light-selection.ts
function lightAffectsMesh(light, mesh) {
  const isExcluded = light.excludedMeshes?.has(mesh);
  const includedMeshes = light.includedOnlyMeshes;
  if (includedMeshes?.size) {
    return includedMeshes.has(mesh) && !isExcluded;
  }
  const meshId = mesh.id;
  const includedIds = light.includedOnlyMeshIds;
  return isExcluded ? false : includedIds?.size ? !!meshId && includedIds.has(meshId) : !meshId || !light.excludedMeshIds?.has(meshId);
}
function writeMeshLightSelection(mesh, lights, data) {
  const u32 = data ? new U32(data.buffer, data.byteOffset, data.byteLength / 4) : null;
  let count = 0;
  let single = -1;
  let pi = 0;
  for (const light of lights) {
    if (pi >= MAX_LIGHTS) {
      break;
    }
    if (!light._writeLightUbo) {
      continue;
    }
    if (lightAffectsMesh(light, mesh)) {
      single = pi;
      if (u32) {
        u32[MSH_LIGHT_INDEX_WORD_OFFSET + count] = pi;
      }
      count++;
    }
    pi++;
  }
  if (u32) {
    u32[16] = count;
    for (let i = count; i < MAX_LIGHTS; i++) {
      u32[MSH_LIGHT_INDEX_WORD_OFFSET + i] = 0;
    }
  }
  return count === 1 ? single + 1 : -count;
}
var MSH_LIGHT_INDEX_WORD_OFFSET;
var init_mesh_light_selection = __esm({
  "src/render/mesh-light-selection.ts"() {
    "use strict";
    init_typed_arrays();
    init_types();
    MSH_LIGHT_INDEX_WORD_OFFSET = 20;
  }
});

// src/material/pbr/pbr-diffuse-occlusion.ts
var pbrDiffuseOcclusion;
var init_pbr_diffuse_occlusion = __esm({
  "src/material/pbr/pbr-diffuse-occlusion.ts"() {
    "use strict";
    pbrDiffuseOcclusion = null;
  }
});

// src/material/pbr/fragments/ibl-fragment.ts
var ibl_fragment_exports = {};
__export(ibl_fragment_exports, {
  createIblFragment: () => createIblFragment,
  pbrExt: () => pbrExt
});
function createIblFragment(hasNormalMap, anisoBentNormalCode = wgsl``, skyboxCalculation = wgsl``, diffuseOcclusion = wgsl`occlusion`) {
  let calculation = skyboxCalculation;
  if (!calculation) {
    const ehoLine = hasNormalMap ? wgsl`let eho = environmentHorizonOcclusion(-V, N, N_geom);` : wgsl`let eho = 1.0;`;
    const reflectionDir = anisoBentNormalCode ? anisoBentNormalCode : wgsl`let R_raw = reflect(-V, N);`;
    const irradianceCode = wgsl`let environmentIrradiance = (scene.vSphericalL00.rgb
  + scene.vSphericalL1_1.rgb * N_env.y + scene.vSphericalL10.rgb * N_env.z + scene.vSphericalL11.rgb * N_env.x
  + scene.vSphericalL2_2.rgb * (N_env.y * N_env.x) + scene.vSphericalL2_1.rgb * (N_env.y * N_env.z)
  + scene.vSphericalL20.rgb * (3.0 * N_env.z * N_env.z - 1.0) + scene.vSphericalL21.rgb * (N_env.z * N_env.x)
  + scene.vSphericalL22.rgb * (N_env.x * N_env.x - N_env.y * N_env.y)) * material.environmentIntensity;`;
    calculation = wgsl`${reflectionDir}
let R = rotateY(R_raw, scene.envRotationY);
let N_env = rotateY(N, scene.envRotationY);
let brdf = textureSample(brdfLUT, brdfSampler_, vec2<f32>(NdotV, roughness));
let environmentBrdf = brdf.rgb;
let specularEnvironmentReflectance = (colorF90 - colorF0) * environmentBrdf.x + colorF0 * environmentBrdf.y;
let seo = clamp((NdotVUnclamped + occlusion) * (NdotVUnclamped + occlusion) - 1.0 + occlusion, 0.0, 1.0);
${ehoLine}
let colorSpecularEnvReflectance = specularEnvironmentReflectance * seo * eho;
let energyConservation = getEnergyConservationFactor(colorF0, max(environmentBrdf.y, 0.001));
${irradianceCode}
let maxLod = f32(textureNumLevels(iblTexture) - 1);
let cubemapDim = f32(textureDimensions(iblTexture).x);
var specLod = log2(cubemapDim * alphaG) * scene.vImageInfos.z;
var environmentRadiance = textureSampleLevel(iblTexture, iblSampler, R, clamp(specLod, 0.0, maxLod)).rgb * material.environmentIntensity;
environmentRadiance = mix(environmentRadiance, environmentIrradiance, alphaG);
let finalIrradiance = environmentIrradiance * surfaceAlbedo * ${diffuseOcclusion};
let finalSpecularScaled = directSpecular * energyConservation;
let finalRadianceScaled = environmentRadiance * colorSpecularEnvReflectance * energyConservation;
color = finalIrradiance + finalRadianceScaled + finalSpecularScaled + directDiffuse + emissive;`;
  }
  return {
    _id: "ibl",
    // SH coefficients are in the PBR template's baseSceneUboFields (not here)
    // to preserve fixed scene UBO layout compatibility.
    _bindings: [
      { _name: "brdfLUT", _type: { _kind: "texture", _textureType: "texture_2d<f32>" }, _visibility: STAGE_FRAGMENT3 },
      { _name: "brdfSampler_", _type: { _kind: "sampler", _samplerType: "sampler" }, _visibility: STAGE_FRAGMENT3 },
      { _name: "iblTexture", _type: { _kind: "texture", _textureType: "texture_cube<f32>" }, _visibility: STAGE_FRAGMENT3 },
      { _name: "iblSampler", _type: { _kind: "sampler", _samplerType: "sampler" }, _visibility: STAGE_FRAGMENT3 }
    ],
    _helperFunctions: IBL_HELPERS,
    _fragmentSlots: {
      AI: calculation,
      BA: wgsl`luminanceOverAlpha += dot(finalRadianceScaled, vec3<f32>(0.2126, 0.7152, 0.0722));`
    }
  };
}
var STAGE_FRAGMENT3, IBL_HELPERS, pbrExt;
var init_ibl_fragment = __esm({
  "src/material/pbr/fragments/ibl-fragment.ts"() {
    "use strict";
    init_wgsl();
    init_pbr_diffuse_occlusion();
    init_coordinate_system_rh();
    STAGE_FRAGMENT3 = 2;
    IBL_HELPERS = wgsl`
fn environmentHorizonOcclusion(V: vec3<f32>, N: vec3<f32>, geoN: vec3<f32>) -> f32 {
let R = reflect(V, N);
let temp = saturate(1.0 + 1.1 * dot(R, geoN));
return temp * temp;
}
fn getEnergyConservationFactor(F0: vec3<f32>, brdfY: f32) -> vec3<f32> {
return 1.0 + F0 * (1.0 / brdfY - 1.0);
}
fn rotateY(v: vec3<f32>, angle: f32) -> vec3<f32> {
let c = cos(angle);
let s = sin(angle);
return vec3<f32>(v.x * c + v.z * s, v.y, ${_rightHanded ? "v.x*s-v.z*c" : "-v.x*s+v.z*c"});
}
`;
    pbrExt = {
      id: "ibl",
      phase: "ibl",
      frag(ctx) {
        if (!ctx._hasIbl) {
          return null;
        }
        return createIblFragment(
          ctx._hasAnyNormal,
          ctx._anisoBentNormalCode,
          ctx._iblSkyboxCalc,
          ctx._iblSkyboxCalc ? void 0 : pbrDiffuseOcclusion?.(ctx._pi ?? 0, ctx._features, ctx._features2) ?? void 0
        );
      },
      bind(ctx, entries, b) {
        if (!ctx._env) {
          return b;
        }
        entries.push({ binding: b++, resource: ctx._env.brdfLutView });
        entries.push({ binding: b++, resource: ctx._env.brdfSampler });
        entries.push({ binding: b++, resource: ctx._env.specularCubeView });
        entries.push({ binding: b++, resource: ctx._env.cubeSampler });
        return b;
      }
    };
  }
});

// src/material/pbr/fragments/flat-normal-wgsl.ts
var flat_normal_wgsl_exports = {};
__export(flat_normal_wgsl_exports, {
  FLAT_NORMAL_WGSL: () => FLAT_NORMAL_WGSL
});
var FLAT_NORMAL_WGSL;
var init_flat_normal_wgsl = __esm({
  "src/material/pbr/fragments/flat-normal-wgsl.ts"() {
    "use strict";
    init_wgsl();
    FLAT_NORMAL_WGSL = wgsl`var N_geom=normalize(cross(dpdx(input.worldPos), dpdy(input.worldPos)));
if (dot(N_geom, normalize(scene.vEyePosition.xyz - input.worldPos)) < 0.0) { N_geom = -N_geom; }
var N=N_geom;`;
  }
});

// src/material/pbr/fragments/multilight-wgsl.ts
var multilight_wgsl_exports = {};
__export(multilight_wgsl_exports, {
  COMPUTE_PBR_LIGHT: () => COMPUTE_PBR_LIGHT,
  MULTI_LIGHT_STRUCTS: () => MULTI_LIGHT_STRUCTS,
  getMultiLightLoop: () => getMultiLightLoop
});
function MULTI_LIGHT_STRUCTS() {
  return wgsl`
struct LightEntry {
vLightData: vec4<f32>,
vLightDiffuse: vec4<f32>,
vLightSpecular: vec4<f32>,
vLightDirection: vec4<f32>,
};
struct lightsUniforms {
count: u32, _p0: u32, _p1: u32, _p2: u32,
lights: array<LightEntry, ${MAX_LIGHTS}>,
};
`;
}
function getMultiLightLoop(extraLight = "", computeLight = "computePbrLight") {
  return wgsl`var directDiffuse = vec3<f32>(0.0);
var directSpecular = vec3<f32>(0.0);
// BJS direct-light specular: roughness is clamped by the geometric AA factor
// BEFORE being squared (matches BJS pbrDirectLightingFunctions.fx line 103).
// The IBL-path alphaG already has AA_factor_y additively baked in; direct
// specular uses its own squaring after max(roughness, AA_factor_x).
let directRoughness = max(roughness, AA_factor_x);
let directAlphaG = directRoughness * directRoughness + 0.0005;
var shadowFactors = array<f32, ${MAX_LIGHTS}>(${new Array(MAX_LIGHTS).fill("1.0").join(", ")});
let lightCount = min(mesh.lc & 255u, ${MAX_LIGHTS}u);
/*AS*/
// First-light aliases — kept at directLightBlock scope so the AD slot below
// (clearcoat / sheen / subsurface) sees the same single-light variable names
// it was originally written against. Multi-light direct contributions
// for those ancillary BRDFs are not yet supported (single-light parity only).
let lightIndex0 = mli(0u);
let entry0 = lights.lights[lightIndex0];
let pl0 = ${computeLight}(entry0, N, input.worldPos, material.lightFalloffMode);
let L = pl0.L;
let NdotL = pl0.NdotL;
let lightColor = pl0.specColor;
let lightAtten = pl0.atten * shadowFactors[lightIndex0];
let H = normalize(V + L);
let NdotH = clamp(dot(N, H), 0.0000001, 1.0);
let VdotH = saturate(dot(V, H));
for (var li = 0u; li < lightCount; li++) {
var pl: PbrLightResult;
let lightIndex = mli(li);
${extraLight}
if (li == 0u) { pl = pl0; } else { pl = ${computeLight}(lights.lights[lightIndex], N, input.worldPos, material.lightFalloffMode); }
let sf = shadowFactors[lightIndex];
if (pl.isHemi) {
directDiffuse += pl.color * surfaceAlbedo * material.directIntensity * sf;
} else {
directDiffuse += surfaceAlbedo * (1.0 / PI) * pl.NdotL * pl.color * pl.atten * material.directIntensity * sf;
}
// Specular uses pl.NdotL (hemispheric 0.5+0.5*dot for hemi, max(dot,0) for others)
// and pl.specColor (un-mixed light diffuse — matches single-light fast path
// and Std's LIGHTING_FN which uses vLightSpecular for the specular bounce).
if (pl.NdotL > 0.0 && pl.atten > 0.0) {
let specH = normalize(V + pl.L);
let specNdotH = clamp(dot(N, specH), 0.0000001, 1.0);
let specVdotH = saturate(dot(V, specH));
let D = distributionGGX(specNdotH, directAlphaG);
let G = geometrySmithGGX(pl.NdotL, NdotV, directAlphaG);
let coloredFresnel = fresnelSchlick(specVdotH, colorF0, colorF90);
directSpecular += coloredFresnel * D * G * pl.NdotL * pl.specColor * pl.atten * material.directIntensity * sf;
}
}
/*AD*/`;
}
var COMPUTE_PBR_LIGHT;
var init_multilight_wgsl = __esm({
  "src/material/pbr/fragments/multilight-wgsl.ts"() {
    "use strict";
    init_types();
    init_wgsl();
    COMPUTE_PBR_LIGHT = wgsl`
struct PbrLightResult { L: vec3<f32>, NdotL: f32, atten: f32, color: vec3<f32>, specColor: vec3<f32>, isHemi: bool };
fn computePbrLight(entry: LightEntry, N: vec3<f32>, worldPos: vec3<f32>, lightFalloffMode: f32) -> PbrLightResult {
var r: PbrLightResult;
let t = u32(entry.vLightData.w);
r.isHemi = t == 3u;
r.specColor = entry.vLightDiffuse.rgb;
if (t == 3u) {
r.L = normalize(entry.vLightData.xyz);
r.NdotL = dot(N, r.L) * 0.5 + 0.5;
r.atten = 1.0;
r.color = mix(entry.vLightDirection.xyz, entry.vLightDiffuse.rgb, r.NdotL);
return r;
}
if (t == 1u) {
r.L = normalize(-entry.vLightData.xyz);
r.atten = 1.0;
} else {
let toLight = entry.vLightData.xyz - worldPos;
let d2 = dot(toLight, toLight);
let dist = sqrt(d2);
r.L = toLight / max(dist, 0.0001);
        let physicalFalloff = lightFalloffMode >= 0.5;
        let rangeAtt = select(max(0.0, 1.0 - dist / entry.vLightDiffuse.a), 1.0 / max(d2, 0.0000001), physicalFalloff);
        if (t == 2u) {
        let cosHalfAngle = entry.vLightDirection.w;
        let c = dot(-entry.vLightDirection.xyz, r.L);
        let standardDirFalloff = select(0.0, max(0.0, pow(max(c, 0.0), entry.vLightSpecular.a)), c >= cosHalfAngle);
        let kappa = 6.64385618977 / max(1.0 - cosHalfAngle, 0.0001);
        let physicalDirFalloff = exp2(kappa * (c - 1.0));
        r.atten = rangeAtt * select(standardDirFalloff, physicalDirFalloff, physicalFalloff);
        } else {
        r.atten = rangeAtt;
        }
}
r.NdotL = max(dot(N, r.L), 0.0);
r.color = entry.vLightDiffuse.rgb;
return r;
}
`;
  }
});

// src/shadow/csm-receiver-registry.ts
function getCsmPbrReceiverFactory() {
  return _pbrFactory;
}
var _pbrFactory;
var init_csm_receiver_registry = __esm({
  "src/shadow/csm-receiver-registry.ts"() {
    "use strict";
    _pbrFactory = null;
  }
});

// src/shadow/material-shadow-bindings.ts
function shadowVariantKey(lights) {
  return lights.map((sl) => `${sl.lightIndex}${sl.shadowType[0]}`).join(",");
}
function createMaterialShadowBindings(engine, lights) {
  const cache = /* @__PURE__ */ new WeakMap();
  return (layout) => {
    let binding = cache.get(layout);
    if (!binding) {
      const entries = [];
      for (const { gen } of lights) {
        entries.push(
          { binding: entries.length, resource: gen._depthTexture.createView() },
          { binding: entries.length + 1, resource: gen._depthSampler },
          { binding: entries.length + 2, resource: { buffer: gen._shadowUBO } }
        );
      }
      binding = engine._device.createBindGroup({ layout, entries });
      cache.set(layout, binding);
    }
    return binding;
  };
}
var init_material_shadow_bindings = __esm({
  "src/shadow/material-shadow-bindings.ts"() {
    "use strict";
  }
});

// src/shader/fragments/shadow-fragment-esm.ts
var shadow_fragment_esm_exports = {};
__export(shadow_fragment_esm_exports, {
  shadowAlgorithm: () => shadowAlgorithm
});
var shadowAlgorithm;
var init_shadow_fragment_esm = __esm({
  "src/shader/fragments/shadow-fragment-esm.ts"() {
    "use strict";
    init_wgsl();
    shadowAlgorithm = {
      shadowTexture: { _kind: "texture", _textureType: "texture_2d<f32>" },
      shadowSamplerName: "shadowSamp",
      shadowSampler: { _kind: "sampler", _samplerType: "sampler" },
      shadowFragmentLine(lightIndex, suffix, factors = "shadowFactors") {
        const info = `shadowInfo${suffix}.shadowsInfo`;
        return wgsl`${factors}[${lightIndex}] = computeShadowESM${suffix}(input.vPosFromLight${suffix}, input.vDepthMetric${suffix}, ${info}.x, ${info}.z, ${info}.w);`;
      },
      shadowHelper(suffix, projection) {
        return wgsl`
fn computeFallOff${suffix}(value: f32, clipSpace: vec2<f32>, frustumEdgeFalloff: f32) -> f32 {
let mask = smoothstep(1.0 - frustumEdgeFalloff, 1.00000012, clamp(dot(clipSpace, clipSpace), 0.0, 1.0));
return mix(value, 1.0, mask);
}
fn computeShadowESM${suffix}(posFromLight: vec4<f32>, depthMetric: f32, darkness: f32, depthScale: f32, frustumEdgeFalloff: f32) -> f32 {
${projection}
let shadowPixelDepth = clamp(depthMetric, 0.0, 1.0);
let shadowMapSample = textureSampleLevel(shadowTex${suffix}, shadowSamp${suffix}, uv, 0.0).x;
let esm = 1.0 - clamp(exp(min(87.0, depthScale * shadowPixelDepth)) * shadowMapSample, 0.0, 1.0 - darkness);
return computeFallOff${suffix}(esm, clipSpace.xy, frustumEdgeFalloff);
}`;
      }
    };
  }
});

// src/shader/fragments/shadow-fragment-pcf.ts
var shadow_fragment_pcf_exports = {};
__export(shadow_fragment_pcf_exports, {
  shadowAlgorithm: () => shadowAlgorithm2
});
function offsetVector(name, component) {
  return wgsl`let ${name} = vec3<f32>((3.0 - 2.0 * st.${component}) / uvw0.${component} - 2.0, (3.0 + st.${component}) / uvw1.${component}, st.${component} / uvw2.${component} + 2.0) * invMapSz;`;
}
var shadowAlgorithm2;
var init_shadow_fragment_pcf = __esm({
  "src/shader/fragments/shadow-fragment-pcf.ts"() {
    "use strict";
    init_wgsl();
    shadowAlgorithm2 = {
      shadowTexture: { _kind: "texture", _textureType: "texture_depth_2d", _sampleType: "depth" },
      shadowSamplerName: "shadowComp",
      shadowSampler: { _kind: "sampler", _samplerType: "sampler_comparison" },
      shadowFragmentLine(lightIndex, suffix, factors = "shadowFactors") {
        const info = `shadowInfo${suffix}.shadowsInfo`;
        return wgsl`${factors}[${lightIndex}] = computeShadowPCF${suffix}(input.vPosFromLight${suffix}, input.vDepthMetric${suffix}, ${info}.x, ${info}.y, ${info}.z);`;
      },
      shadowHelper(suffix, projection) {
        const taps = [];
        for (let row = 0; row < 3; row++) {
          for (let column = 0; column < 3; column++) {
            taps.push(
              wgsl`sh += uvw${column}.x * uvw${row}.y * textureSampleCompareLevel(shadowTex${suffix}, shadowComp${suffix}, base + vec2<f32>(u[${column}], v[${row}]), depthRef);`
            );
          }
        }
        return wgsl`
fn computeShadowPCF${suffix}(posFromLight: vec4<f32>, depthMetric: f32, darkness: f32, mapSz: f32, invMapSz: f32) -> f32 {
${projection}
let depthRef = clamp(clipSpace.z, 0.0, 1.0);
var tc = uv * mapSz + 0.5;
let st = fract(tc);
let base = (floor(tc) - 0.5) * invMapSz;
let uvw0 = 4.0 - 3.0 * st;
let uvw1 = vec2<f32>(7.0);
let uvw2 = 1.0 + 3.0 * st;
${offsetVector("u", "x")}
${offsetVector("v", "y")}
var sh = 0.0;
${taps.join("\n")}
sh /= 144.0;
return mix(darkness, 1.0, sh);
}`;
      }
    };
  }
});

// src/shader/fragments/shadow-algorithms.ts
async function loadShadowAlgorithms(shadowLights) {
  let needsEsm = false;
  let needsPcf = false;
  for (const slot of shadowLights) {
    needsEsm ||= slot.shadowType === "esm";
    needsPcf ||= slot.shadowType === "pcf";
  }
  const [esm, pcf] = await Promise.all([needsEsm ? Promise.resolve().then(() => (init_shadow_fragment_esm(), shadow_fragment_esm_exports)) : null, needsPcf ? Promise.resolve().then(() => (init_shadow_fragment_pcf(), shadow_fragment_pcf_exports)) : null]);
  return { esm: esm?.shadowAlgorithm, pcf: pcf?.shadowAlgorithm };
}
function shadowProjectionCode() {
  return wgsl`let clipSpace = posFromLight.xyz / posFromLight.w;
let uv = vec2<f32>(0.5 * clipSpace.x + 0.5, 0.5 - 0.5 * clipSpace.y);
if (depthMetric < 0.0 || depthMetric > 1.0 || uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { return 1.0; }`;
}
var init_shadow_algorithms = __esm({
  "src/shader/fragments/shadow-algorithms.ts"() {
    "use strict";
    init_wgsl();
  }
});

// src/shader/fragments/shadow-fragment-builder.ts
var shadow_fragment_builder_exports = {};
__export(shadow_fragment_builder_exports, {
  _installShadowReceiverAlgorithm: () => _installShadowReceiverAlgorithm,
  createPreparedShadowFragment: () => createPreparedShadowFragment,
  loadShadowFragmentFactory: () => loadShadowFragmentFactory
});
function _installShadowReceiverAlgorithm(resolve) {
  receiverAlgorithm = resolve;
}
async function loadShadowFragmentFactory(shadowLights) {
  const { esm, pcf } = await loadShadowAlgorithms(shadowLights);
  return (id, slots) => createPreparedShadowFragment(id, slots, esm, pcf);
}
function createPreparedShadowFragment(id, shadowLights, esm, pcf) {
  const varyings = [];
  const bindings = [];
  const vertexLines = [];
  const fragmentLines = [];
  const helperParts = [];
  const vertexHelperParts = [];
  const projection = shadowProjectionCode();
  for (const slot of shadowLights) {
    const lightIndex = slot.lightIndex;
    const suffix = `_${lightIndex}`;
    const shadowInfoDeclaration = wgsl`struct shadowInfo${suffix}Uniforms { lightMatrix: mat4x4<f32>, depthValues: vec4<f32>, shadowsInfo: vec4<f32> };`;
    const algorithm = receiverAlgorithm?.(slot) ?? (slot.shadowType === "pcf" ? pcf : esm);
    if (!algorithm) {
      throw new Error(`${slot.shadowType.toUpperCase()} shadow receiver was not prepared.`);
    }
    varyings.push({ _name: `vPosFromLight${suffix}`, _type: "vec4<f32>" }, { _name: `vDepthMetric${suffix}`, _type: "f32" });
    bindings.push(
      { _name: `shadowTex${suffix}`, _type: algorithm.shadowTexture, _group: "shadow", _visibility: STAGE_FRAGMENT4 },
      {
        _name: `${algorithm.shadowSamplerName}${suffix}`,
        _type: algorithm.shadowSampler,
        _group: "shadow",
        _visibility: STAGE_FRAGMENT4
      },
      { _name: `shadowInfo${suffix}`, _type: { _kind: "uniform-buffer" }, _group: "shadow", _visibility: STAGE_FRAGMENT4 | STAGE_VERTEX2 }
    );
    helperParts.push(shadowInfoDeclaration, algorithm.shadowHelper(suffix, projection));
    vertexHelperParts.push(shadowInfoDeclaration);
    vertexLines.push(
      wgsl`out.vPosFromLight${suffix} = shadowInfo${suffix}.lightMatrix * worldPos4;`,
      wgsl`out.vDepthMetric${suffix} = (out.vPosFromLight${suffix}.z + shadowInfo${suffix}.depthValues.x) / shadowInfo${suffix}.depthValues.y;`
    );
    fragmentLines.push(algorithm.shadowFragmentLine(lightIndex, suffix));
  }
  return {
    _id: id,
    _varyings: varyings,
    _bindings: bindings,
    _helperFunctions: wgsl`${helperParts.join("\n")}`,
    _vertexHelperFunctions: wgsl`${vertexHelperParts.join("\n")}`,
    _vertexSlots: {
      VB: wgsl`${vertexLines.join("\n")}`
    },
    _fragmentSlots: {
      AD: wgsl`${fragmentLines.join("\n")}`
    }
  };
}
var STAGE_FRAGMENT4, STAGE_VERTEX2, receiverAlgorithm;
var init_shadow_fragment_builder = __esm({
  "src/shader/fragments/shadow-fragment-builder.ts"() {
    "use strict";
    init_wgsl();
    init_shadow_algorithms();
    STAGE_FRAGMENT4 = 2;
    STAGE_VERTEX2 = 1;
    receiverAlgorithm = null;
  }
});

// src/shader/fragments/shadow-fragment-mixed.ts
var shadow_fragment_mixed_exports = {};
__export(shadow_fragment_mixed_exports, {
  loadMixedShadowFragmentFactory: () => loadMixedShadowFragmentFactory
});
async function loadMixedShadowFragmentFactory(shadowLights, createCsm, adapt = (fragment) => fragment) {
  const isFallback = (slot) => slot.shadowType !== "csm";
  const createFallback = await loadShadowFragmentFactory(shadowLights.filter(isFallback));
  return (id, slots) => mergeShadowFragments(id, slots, createCsm(slots), adapt(createFallback(id, slots.filter(isFallback))));
}
function mergeShadowFragments(id, shadowLights, csm, fallback) {
  const bindings = [];
  for (const slot of shadowLights) {
    const source = slot.shadowType === "csm" ? csm : fallback;
    const suffix = `_${slot.lightIndex}`;
    for (const binding of source._bindings ?? []) {
      if (binding._name.endsWith(suffix)) {
        bindings.push(binding);
      }
    }
  }
  return {
    _id: id,
    _varyings: [...csm._varyings ?? [], ...fallback._varyings ?? []],
    _bindings: bindings,
    _helperFunctions: joinWgsl(csm._helperFunctions, fallback._helperFunctions),
    _vertexHelperFunctions: joinWgsl(csm._vertexHelperFunctions, fallback._vertexHelperFunctions),
    _vertexSlots: mergeSlots(csm._vertexSlots, fallback._vertexSlots),
    _fragmentSlots: mergeSlots(csm._fragmentSlots, fallback._fragmentSlots)
  };
}
function joinWgsl(a, b) {
  return a && b ? wgsl`${a}\n${b}` : a ?? b;
}
function mergeSlots(a, b) {
  const merged = { ...a };
  for (const [slot, code] of Object.entries(b ?? {})) {
    merged[slot] = joinWgsl(merged[slot], code);
  }
  return merged;
}
var init_shadow_fragment_mixed = __esm({
  "src/shader/fragments/shadow-fragment-mixed.ts"() {
    "use strict";
    init_wgsl();
    init_shadow_fragment_builder();
  }
});

// src/material/pbr/fragments/pbr-shadow-fragment.ts
var pbr_shadow_fragment_exports = {};
__export(pbr_shadow_fragment_exports, {
  createMaterialShadowBindings: () => createMaterialShadowBindings,
  createPbrShadowFragment: () => createPbrShadowFragment,
  preparePbrShadowFragment: () => preparePbrShadowFragment,
  shadowVariantKey: () => shadowVariantKey
});
async function preparePbrShadowFragment(shadowLights) {
  if (shadowLights.some((slot) => slot.shadowType === "csm")) {
    if (shadowLights.every((slot) => slot.shadowType === "csm")) {
      return createPbrShadowFragment;
    }
    const mixed = await Promise.resolve().then(() => (init_shadow_fragment_mixed(), shadow_fragment_mixed_exports));
    const createMixed = await mixed.loadMixedShadowFragmentFactory(shadowLights, createPbrShadowFragment, toPbrShadowFragment);
    return (slots) => createMixed("pbr-shadow", slots);
  }
  const builder = await Promise.resolve().then(() => (init_shadow_fragment_builder(), shadow_fragment_builder_exports));
  const createFallback = await builder.loadShadowFragmentFactory(shadowLights);
  return (slots) => toPbrShadowFragment(createFallback("pbr-shadow", slots));
}
function createPbrShadowFragment(shadowLights = [{ lightIndex: 0, shadowType: "esm" }], createFallback) {
  const csmSlots = shadowLights.filter((sl) => sl.shadowType === "csm");
  if (csmSlots.length > 0) {
    return getCsmPbrReceiverFactory()(csmSlots.map((s) => ({ lightIndex: s.lightIndex })));
  }
  if (!createFallback) {
    throw new Error("PBR shadow receiver algorithms were not prepared.");
  }
  return toPbrShadowFragment(createFallback("pbr-shadow", shadowLights));
}
function toPbrShadowFragment(fragment) {
  const shadowCode = fragment._fragmentSlots?.AD;
  return {
    ...fragment,
    _fragmentSlots: shadowCode ? { AS: shadowCode } : void 0
  };
}
var init_pbr_shadow_fragment = __esm({
  "src/material/pbr/fragments/pbr-shadow-fragment.ts"() {
    "use strict";
    init_csm_receiver_registry();
    init_material_shadow_bindings();
  }
});

// src/shader/fragments/skeleton-fragment.ts
function makeSkinningCode(has8Bones, worldExpr = "mesh.world") {
  return wgsl`${makeBoneInfluenceCode(has8Bones)}
finalWorld = ${worldExpr} * influence;`;
}
function makeBoneInfluenceCode(has8Bones, sampler = "boneSampler", variable = "influence") {
  let code = wgsl`var ${variable}: mat4x4<f32> = readMatrixFromRawSampler(${sampler}, f32(joints[0])) * weights[0];
${variable} = ${variable} + readMatrixFromRawSampler(${sampler}, f32(joints[1])) * weights[1];
${variable} = ${variable} + readMatrixFromRawSampler(${sampler}, f32(joints[2])) * weights[2];
${variable} = ${variable} + readMatrixFromRawSampler(${sampler}, f32(joints[3])) * weights[3];`;
  if (has8Bones) {
    code = wgsl`${code}
${variable} = ${variable} + readMatrixFromRawSampler(${sampler}, f32(joints1[0])) * weights1[0];
${variable} = ${variable} + readMatrixFromRawSampler(${sampler}, f32(joints1[1])) * weights1[1];
${variable} = ${variable} + readMatrixFromRawSampler(${sampler}, f32(joints1[2])) * weights1[2];
${variable} = ${variable} + readMatrixFromRawSampler(${sampler}, f32(joints1[3])) * weights1[3];`;
  }
  return code;
}
function createSkeletonFragment(has8Bones) {
  return {
    _id: "skeleton",
    _vertexAttributes: [
      { _name: "joints", _type: "vec4<u32>", _gpuFormat: "uint32x4", _arrayStride: 16 },
      { _name: "weights", _type: "vec4<f32>", _gpuFormat: "float32x4", _arrayStride: 16 },
      ...has8Bones ? [
        { _name: "joints1", _type: "vec4<u32>", _gpuFormat: "uint32x4", _arrayStride: 16 },
        { _name: "weights1", _type: "vec4<f32>", _gpuFormat: "float32x4", _arrayStride: 16 }
      ] : []
    ],
    _vertexBindings: [
      {
        _name: "boneSampler",
        _type: { _kind: "texture", _textureType: "texture_2d<f32>", _sampleType: "unfilterable-float" },
        _visibility: STAGE_VERTEX3
      }
    ],
    _vertexHelperFunctions: SKELETON_HELPERS,
    _vertexSlots: { VW: makeSkinningCode(has8Bones) }
  };
}
var STAGE_VERTEX3, SKELETON_HELPERS;
var init_skeleton_fragment = __esm({
  "src/shader/fragments/skeleton-fragment.ts"() {
    "use strict";
    init_wgsl();
    STAGE_VERTEX3 = 1;
    SKELETON_HELPERS = wgsl`
fn readMatrixFromRawSampler(smp: texture_2d<f32>, index: f32) -> mat4x4<f32> {
let offset = i32(index) * 4;
let m0 = textureLoad(smp, vec2<i32>(offset + 0, 0), 0);
let m1 = textureLoad(smp, vec2<i32>(offset + 1, 0), 0);
let m2 = textureLoad(smp, vec2<i32>(offset + 2, 0), 0);
let m3 = textureLoad(smp, vec2<i32>(offset + 3, 0), 0);
return mat4x4f(m0, m1, m2, m3);
}
`;
  }
});

// src/material/pbr/fragments/skeleton-fragment.ts
var skeleton_fragment_exports = {};
__export(skeleton_fragment_exports, {
  createSkeletonFragment: () => createSkeletonFragment,
  pbrExt: () => pbrExt2
});
var pbrExt2;
var init_skeleton_fragment2 = __esm({
  "src/material/pbr/fragments/skeleton-fragment.ts"() {
    "use strict";
    init_skeleton_fragment();
    init_mesh_features();
    pbrExt2 = {
      id: "skeleton",
      phase: "vertex",
      frag(ctx) {
        if (!(ctx._meshFeatures & MSH_HAS_SKELETON)) {
          return null;
        }
        return createSkeletonFragment((ctx._meshFeatures & MSH_HAS_SKELETON_8) !== 0);
      },
      bind(ctx, entries, b) {
        const mesh = ctx._mesh;
        if (!(ctx._meshFeatures & MSH_HAS_SKELETON) || !mesh?.skeleton) {
          return b;
        }
        entries.push({ binding: b++, resource: mesh.skeleton.boneTexture.createView() });
        return b;
      }
    };
  }
});

// src/shader/fragments/morph-fragment-core.ts
function patchMorphStorage(composed) {
  const morphBindings = /* @__PURE__ */ new Set();
  let rewrites = 0;
  const vertexWGSL = composed._vertexWGSL.replace(/@group\(1\)@binding\((\d+)\)\s*var<uniform>\s*(morphDeltas|morph)\s*:/g, (_match, num, name) => {
    morphBindings.add(Number(num));
    rewrites++;
    return wgsl`@group(1)@binding(${num}) var<storage, read> ${name}:`;
  });
  if (rewrites !== 2) {
    throw new Error(`morph _postCompose: expected to rewrite 2 binding declarations, rewrote ${rewrites}`);
  }
  const entries = composed._meshBGLDescriptor.entries.map(
    (e) => morphBindings.has(e.binding) ? { ...e, buffer: { type: "read-only-storage" } } : e
  );
  return { ...composed, _vertexWGSL: wgsl`${vertexWGSL}`, _meshBGLDescriptor: { ...composed._meshBGLDescriptor, entries } };
}
function createMorphFragment() {
  return {
    _id: "morph",
    _vertexBuiltins: [{ _name: "vertexIndex", _builtin: "vertex_index", _type: "u32" }],
    _vertexHelperFunctions: wgsl`struct morphUniforms {\ncount: u32,\nvertexCount: u32,\n_p0: u32,\n_p1: u32,\nweights: array<f32>,\n}\nstruct morphDeltasUniforms {\nd: array<f32>,\n}`,
    // Declared as uniform-buffer placeholders; `_postCompose` rewrites them to storage.
    _vertexBindings: [
      { _name: "morphDeltas", _type: { _kind: "uniform-buffer" }, _visibility: STAGE_VERTEX4 },
      { _name: "morph", _type: { _kind: "uniform-buffer" }, _visibility: STAGE_VERTEX4 }
    ],
    _vertexSlots: {
      VR: MORPH_PRE_SKINNING
    },
    _pc: patchMorphStorage
  };
}
var STAGE_VERTEX4, MORPH_PRE_SKINNING;
var init_morph_fragment_core = __esm({
  "src/shader/fragments/morph-fragment-core.ts"() {
    "use strict";
    init_wgsl();
    STAGE_VERTEX4 = 1;
    MORPH_PRE_SKINNING = wgsl`var morphedPos = position;
var morphedNorm = normal;
for (var i = 0u; i < morph.count; i = i + 1u) {
  let w = morph.weights[i];
  let b = (i * morph.vertexCount + vertexIndex) * 6u;
  morphedPos = morphedPos + w * vec3<f32>(morphDeltas.d[b], morphDeltas.d[b + 1u], morphDeltas.d[b + 2u]);
  morphedNorm = morphedNorm + w * vec3<f32>(morphDeltas.d[b + 3u], morphDeltas.d[b + 4u], morphDeltas.d[b + 5u]);
}`;
  }
});

// src/material/pbr/fragments/morph-fragment.ts
var morph_fragment_exports = {};
__export(morph_fragment_exports, {
  createMorphFragment: () => createMorphFragment,
  pbrExt: () => pbrExt3
});
var pbrExt3;
var init_morph_fragment = __esm({
  "src/material/pbr/fragments/morph-fragment.ts"() {
    "use strict";
    init_morph_fragment_core();
    init_mesh_features();
    pbrExt3 = {
      id: "morph",
      phase: "vertex",
      frag(ctx) {
        if (!(ctx._meshFeatures & MSH_HAS_MORPH_TARGETS)) {
          return null;
        }
        return createMorphFragment();
      },
      bind(ctx, entries, b) {
        const mesh = ctx._mesh;
        if (!(ctx._meshFeatures & MSH_HAS_MORPH_TARGETS) || !mesh?.morphTargets) {
          return b;
        }
        entries.push({ binding: b++, resource: { buffer: mesh.morphTargets.deltasBuffer } });
        if (mesh.morphTargets.weightsBuffer) {
          entries.push({ binding: b++, resource: { buffer: mesh.morphTargets.weightsBuffer } });
        }
        return b;
      }
    };
  }
});

// src/material/pbr/pbr-template-ext.ts
var pbr_template_ext_exports = {};
__export(pbr_template_ext_exports, {
  createPbrTemplateExt: () => createPbrTemplateExt
});
function createPbrTemplateExt(flags) {
  const { _hasUvTransform, _hasVertexColor, _hasUv2, _hasAnyNormal, _hasEmissiveTexture, _hasSpecGloss } = flags;
  const uv2Mask = _hasUv2 ? flags._uv2Mask : 0;
  const baseUvFor = (bit) => uv2Mask & bit ? "input.uv2" : "input.uv";
  const _hasOcclusionUv2 = !!(uv2Mask & 32);
  const PBR2_OCCL_UV_SPLIT = 1 << 28;
  const _hasOcclusionSplit = _hasUvTransform && ((flags._features2 ?? 0) & PBR2_OCCL_UV_SPLIT) !== 0;
  const uvTransformUboFields = (name) => [
    { _name: `${name}UVm`, _type: "vec4<f32>" },
    { _name: `${name}UVt`, _type: "vec4<f32>" }
  ];
  const uvVarName = (name, bit) => _hasUvTransform ? `${name}UV` : baseUvFor(bit);
  const uvTransformDecl = (name, bit) => _hasUvTransform ? wgsl`let ${name}UV = txfUV(${baseUvFor(bit)}, material.${name}UVm, material.${name}UVt.xy);\n` : "";
  const UV_TRANSFORM_HELPER_WGSL = _hasUvTransform ? wgsl`fn txfUV(uv: vec2<f32>, m: vec4<f32>, t: vec2<f32>) -> vec2<f32> {
return vec2<f32>(dot(m.xy, uv), dot(m.zw, uv)) + t;
}
` : "";
  const extraVertexAttributes = [];
  if (_hasUv2) {
    extraVertexAttributes.push({ _name: "uv2", _type: "vec2<f32>", _gpuFormat: "float32x2", _arrayStride: 8 });
  }
  if (_hasVertexColor) {
    extraVertexAttributes.push({ _name: "color", _type: "vec4<f32>", _gpuFormat: "float32x4", _arrayStride: 16 });
  }
  const extraVaryings = [];
  if (_hasUv2) {
    extraVaryings.push({ _name: "uv2", _type: "vec2<f32>" });
  }
  if (_hasVertexColor) {
    extraVaryings.push({ _name: "vColor", _type: "vec4<f32>" });
  }
  const extraMaterialUboFields = [];
  if (_hasUvTransform) {
    extraMaterialUboFields.push(...uvTransformUboFields("baseColor"));
    if (_hasAnyNormal) {
      extraMaterialUboFields.push(...uvTransformUboFields("normal"));
    }
    extraMaterialUboFields.push(...uvTransformUboFields("orm"));
    if (_hasOcclusionSplit) {
      extraMaterialUboFields.push(...uvTransformUboFields("occl"));
    }
    if (_hasEmissiveTexture) {
      extraMaterialUboFields.push(...uvTransformUboFields("emissive"));
    }
    if (_hasSpecGloss) {
      extraMaterialUboFields.push(...uvTransformUboFields("specGloss"));
    }
  }
  const extraBindings = [];
  if (_hasOcclusionUv2) {
    extraBindings.push(
      { _name: "occlusionTexture", _type: { _kind: "texture", _textureType: "texture_2d<f32>" }, _visibility: STAGE_FRAGMENT5 },
      { _name: "occlusionSampler_", _type: { _kind: "sampler", _samplerType: "sampler" }, _visibility: STAGE_FRAGMENT5 }
    );
  }
  let vertexBodyExtra = "";
  if (_hasUv2) {
    vertexBodyExtra += "out.uv2 = uv2;\n";
  }
  if (_hasVertexColor) {
    vertexBodyExtra += "out.vColor = color;\n";
  }
  const fragmentHelpers = UV_TRANSFORM_HELPER_WGSL;
  const fragmentPrelude = _hasUvTransform ? uvTransformDecl("baseColor", 1) + (_hasAnyNormal ? uvTransformDecl("normal", 4) : "") + uvTransformDecl("orm", 2) + (_hasOcclusionSplit ? uvTransformDecl("occl", 0) : "") + (_hasEmissiveTexture ? uvTransformDecl("emissive", 8) : "") + (_hasSpecGloss ? uvTransformDecl("specGloss", 16) : "") : "";
  const uvForBaseColor = uvVarName("baseColor", 1);
  const uvForNormal = uvVarName("normal", 4);
  const uvForOrm = uvVarName("orm", 2);
  const uvForEmissive = uvVarName("emissive", 8);
  const uvForSpecGloss = uvVarName("specGloss", 16);
  const baseColorMod = _hasVertexColor ? wgsl`\nbaseColor *= input.vColor.rgb;\nalpha *= input.vColor.a;` : "";
  const normalScaleMod = "let scaledNormal = vec3<f32>(normalMapRaw.xy * material.normalScale, normalMapRaw.z);\n";
  const occlusionOverride = _hasOcclusionUv2 ? "let occlusion = textureSample(occlusionTexture, occlusionSampler_, input.uv2).r;" : _hasOcclusionSplit ? "let occlusion = textureSample(ormTexture, ormSampler, occlUV).r;" : null;
  return {
    extraVertexAttributes,
    extraVaryings,
    extraMaterialUboFields,
    extraBindings,
    vertexBodyExtra,
    fragmentHelpers,
    fragmentPrelude,
    uvForBaseColor,
    uvForNormal,
    uvForOrm,
    uvForEmissive,
    uvForSpecGloss,
    baseColorMod,
    normalScaleMod,
    occlusionOverride
  };
}
var STAGE_FRAGMENT5;
var init_pbr_template_ext = __esm({
  "src/material/pbr/pbr-template-ext.ts"() {
    "use strict";
    init_wgsl();
    STAGE_FRAGMENT5 = 2;
  }
});

// src/shader/fragments/thin-instance-fragment.ts
var thin_instance_fragment_exports = {};
__export(thin_instance_fragment_exports, {
  createThinInstanceFragment: () => createThinInstanceFragment
});
function createThinInstanceFragment(hasInstanceColor) {
  const attrs = [
    {
      _name: "world0",
      _type: "vec4<f32>",
      _gpuFormat: "float32x4",
      _arrayStride: 64,
      _stepMode: "instance",
      _bufferGroup: "ti-matrix",
      _offset: 0
    },
    {
      _name: "world1",
      _type: "vec4<f32>",
      _gpuFormat: "float32x4",
      _arrayStride: 64,
      _stepMode: "instance",
      _bufferGroup: "ti-matrix",
      _offset: 16
    },
    {
      _name: "world2",
      _type: "vec4<f32>",
      _gpuFormat: "float32x4",
      _arrayStride: 64,
      _stepMode: "instance",
      _bufferGroup: "ti-matrix",
      _offset: 32
    },
    {
      _name: "world3",
      _type: "vec4<f32>",
      _gpuFormat: "float32x4",
      _arrayStride: 64,
      _stepMode: "instance",
      _bufferGroup: "ti-matrix",
      _offset: 48
    }
  ];
  if (hasInstanceColor) {
    attrs.push({
      _name: "instanceColor",
      _type: "vec4<f32>",
      _gpuFormat: "float32x4",
      _arrayStride: 16,
      _stepMode: "instance",
      _bufferGroup: "ti-color",
      _offset: 0
    });
  }
  return {
    _id: "thin-instance",
    _alphaBlend: hasInstanceColor,
    _vertexAttributes: attrs,
    _varyings: hasInstanceColor ? [{ _name: "vInstanceColor", _type: "vec4<f32>" }] : [],
    _vertexSlots: {
      VW: wgsl`let instanceWorld = mat4x4<f32>(world0, world1, world2, world3);\nfinalWorld = mesh.world * instanceWorld;`,
      VB: hasInstanceColor ? wgsl`out.vInstanceColor = instanceColor;` : wgsl``
    },
    _fragmentSlots: hasInstanceColor ? {
      AT: wgsl`baseColor *= input.vInstanceColor.rgb;\nalpha *= input.vInstanceColor.a;`
    } : {}
  };
}
var init_thin_instance_fragment = __esm({
  "src/shader/fragments/thin-instance-fragment.ts"() {
    "use strict";
    init_wgsl();
  }
});

// src/mesh/mesh-indexed-indirect.ts
function writeMeshIndexedIndirectArgs(args, gpu, instanceCount) {
  args[0] = gpu.indexCount;
  args[1] = instanceCount;
  args[2] = gpu._firstIndex ?? 0;
  args[3] = gpu._baseVertex ?? 0;
  args[4] = 0;
}
var init_mesh_indexed_indirect = __esm({
  "src/mesh/mesh-indexed-indirect.ts"() {
    "use strict";
  }
});

// src/mesh/thin-instance-gpu.ts
var thin_instance_gpu_exports = {};
__export(thin_instance_gpu_exports, {
  syncThinInstanceBuffers: () => syncThinInstanceBuffers,
  syncThinInstanceDrawArgs: () => syncThinInstanceDrawArgs,
  syncThinInstanceForDraw: () => syncThinInstanceForDraw,
  syncThinInstanceGpuData: () => syncThinInstanceGpuData
});
function syncThinInstanceGpuData(engine, ti, hasColor) {
  const device = engine._device;
  const needsStorage = ti._gpuCullingEnabled;
  let retiredMatrix = null;
  let retiredColor = null;
  let recreated = false;
  if (ti._version !== ti._gpuVersion) {
    const byteSize = ti.count * 64;
    let bufferRecreated = false;
    if (!ti._gpuBuffer || ti._gpuBuffer.size < byteSize) {
      if (ti._gpuBuffer) {
        retiredMatrix = ti._gpuBuffer;
      }
      ti._gpuBuffer = device.createBuffer({
        label: "thin-instance-matrices",
        size: Math.max(ti._capacity * 64, 4),
        // STORAGE is always included: the GPU picker binds this matrix
        // buffer as a read-only storage buffer for thin-instance picking,
        // so it must be storage-capable even when compute culling is off
        // (otherwise the whole pick pass is invalidated → nothing is pickable).
        usage: BU.VERTEX | BU.COPY_DST | BU.STORAGE
      });
      bufferRecreated = true;
      recreated = true;
    }
    const dirtyMin = bufferRecreated ? 0 : ti._dirtyMin;
    const dirtyMax = bufferRecreated ? ti.count : Math.min(ti._dirtyMax, ti.count);
    if (dirtyMax > dirtyMin) {
      const minByte = dirtyMin * 64;
      const maxByte = dirtyMax * 64;
      if (ti.matrices instanceof F32) {
        device.queue.writeBuffer(ti._gpuBuffer, minByte, ti.matrices.buffer, ti.matrices.byteOffset + minByte, maxByte - minByte);
      } else {
        const neededFloats = ti._capacity * 16;
        if (!ti._uploadF32 || ti._uploadF32.length < neededFloats) {
          ti._uploadF32 = new F32(neededFloats);
        }
        const upload = ti._uploadF32;
        for (let i = dirtyMin; i < dirtyMax; i++) {
          packMat4IntoF32(upload, ti.matrices, i * 16, i * 16);
        }
        device.queue.writeBuffer(ti._gpuBuffer, minByte, upload.buffer, upload.byteOffset + minByte, maxByte - minByte);
      }
    }
    ti._dirtyMin = ti.count;
    ti._dirtyMax = 0;
    ti._gpuVersion = ti._version;
  }
  if (hasColor && ti.colors) {
    if (ti._colorVersion !== ti._colorGpuVersion || ti._colorGpuBufferStorage !== needsStorage) {
      const colorByteSize = ti.count * 16;
      let colorRecreated = false;
      if (!ti._colorGpuBuffer || ti._colorGpuBuffer.size < colorByteSize || ti._colorGpuBufferStorage !== needsStorage) {
        if (ti._colorGpuBuffer) {
          retiredColor = ti._colorGpuBuffer;
        }
        ti._colorGpuBuffer = device.createBuffer({
          label: "thin-instance-colors",
          size: Math.max(ti._capacity * 16, 4),
          usage: BU.VERTEX | BU.COPY_DST | (needsStorage ? BU.STORAGE : 0)
        });
        ti._colorGpuBufferStorage = needsStorage;
        colorRecreated = true;
        recreated = true;
      }
      const cMin = colorRecreated ? 0 : ti._colorDirtyMin;
      const cMax = colorRecreated ? ti.count : Math.min(ti._colorDirtyMax, ti.count);
      if (cMax > cMin) {
        device.queue.writeBuffer(ti._colorGpuBuffer, cMin * 16, ti.colors.buffer, ti.colors.byteOffset + cMin * 16, (cMax - cMin) * 16);
      }
      ti._colorDirtyMin = ti.count;
      ti._colorDirtyMax = 0;
      ti._colorGpuVersion = ti._colorVersion;
    }
  }
  if (retiredMatrix || retiredColor) {
    retireGpuResources(engine, () => {
      retiredMatrix?.destroy();
      retiredColor?.destroy();
    });
  }
  if (recreated) {
    bumpVisibilityEpoch();
  }
  return recreated;
}
function syncThinInstanceDrawArgs(engine, ti, gpu) {
  if (!ti._drawArgsBuffer) {
    ti._drawArgsBuffer = engine._device.createBuffer({
      size: 20,
      usage: BU.INDIRECT | BU.COPY_DST
    });
    ti._drawArgsData = new U32(5);
    ti._drawArgsInstanceCount = -1;
    bumpVisibilityEpoch();
  }
  const args = ti._drawArgsData;
  const baseVertex = gpu._baseVertex ?? 0;
  if (args[0] !== gpu.indexCount || args[2] !== (gpu._firstIndex ?? 0) || (args[3] | 0) !== baseVertex || ti._drawArgsInstanceCount !== ti.count) {
    writeMeshIndexedIndirectArgs(args, gpu, ti.count);
    ti._drawArgsInstanceCount = -1;
    engine._device.queue.writeBuffer(ti._drawArgsBuffer, 0, args.buffer, args.byteOffset, args.byteLength);
    ti._drawArgsInstanceCount = ti.count;
  }
  return ti._drawArgsBuffer;
}
function syncThinInstanceForDraw(engine, ti, hasColor, gpu) {
  syncThinInstanceGpuData(engine, ti, hasColor);
  if (!ti._drawArgsBuffer && (ti._drawArgsInstanceCount ??= ti.count) === ti.count) {
    return null;
  }
  return syncThinInstanceDrawArgs(engine, ti, gpu);
}
function syncThinInstanceBuffers(engine, ti, pass, slot, hasColor, drawBuffers) {
  syncThinInstanceGpuData(engine, ti, hasColor);
  const matrixBuffer = drawBuffers?.matrixBuffer ?? ti._gpuBuffer;
  if (matrixBuffer) {
    pass.setVertexBuffer(slot++, matrixBuffer);
  }
  if (hasColor) {
    const colorBuffer = drawBuffers?.colorBuffer ?? ti._colorGpuBuffer;
    if (colorBuffer) {
      pass.setVertexBuffer(slot++, colorBuffer);
    }
  }
  return slot;
}
var init_thin_instance_gpu = __esm({
  "src/mesh/thin-instance-gpu.ts"() {
    "use strict";
    init_typed_arrays();
    init_gpu_flags();
    init_pack_mat4_into_f32();
    init_engine();
    init_gpu_resource_retirement();
    init_mesh_indexed_indirect();
  }
});

// src/engine/gpu-resource-disposal.ts
function runGpuResourceDisposers(disposers) {
  for (const dispose of disposers) {
    try {
      if (typeof dispose === "function") {
        dispose();
      } else {
        dispose.destroy();
      }
    } catch (error) {
      console.error("GPU resource retirement failed.", error);
    }
  }
}
var init_gpu_resource_disposal = __esm({
  "src/engine/gpu-resource-disposal.ts"() {
    "use strict";
  }
});

// src/render/draw-update-batches.ts
function enableDrawBatchCollection(signature) {
  signature._collectBatches = collectBatches;
}
function collectBatches(state, binding) {
  if (!binding._updateBatches?.length) {
    return state;
  }
  if (state?._reset !== resetBatches) {
    state = { _batches: state?._batches.slice() ?? [], _reset: resetBatches, _flush: flushBatches, _select: selectBatches, _release: releaseBatches };
  }
  for (const batch of binding._updateBatches) {
    if (!state._batches.includes(batch)) {
      state._batches.push(batch);
    }
  }
  return state;
}
function resetBatches() {
  for (const batch of this._batches) {
    batch.reset();
  }
}
function flushBatches(engine) {
  for (const batch of this._batches) {
    batch.flush(engine);
  }
}
function selectBatches(lists) {
  let state;
  for (const list of lists) {
    for (const binding of list) {
      state = collectBatches(state, binding);
    }
  }
  return state;
}
function releaseBatches(engine, retained) {
  const removed = this._batches.filter((batch) => !batch._retired && !retained?.some((state) => state?._batches.includes(batch)));
  if (!removed.length) {
    return;
  }
  for (const batch of removed) {
    if (batch._retired !== void 0) {
      batch._retired = true;
    }
  }
  if (engine) {
    retireGpuResources(engine, () => runGpuResourceDisposers(removed));
  } else {
    runGpuResourceDisposers(removed);
  }
}
var init_draw_update_batches = __esm({
  "src/render/draw-update-batches.ts"() {
    "use strict";
    init_gpu_resource_retirement();
    init_gpu_resource_disposal();
  }
});

// src/mesh/thin-instance-gpu-culling.ts
function getComputeDispatchBatch(signature) {
  enableDrawBatchCollection(signature);
  _dispatchBatches ??= /* @__PURE__ */ new WeakMap();
  const cached = _dispatchBatches.get(signature);
  if (cached && !cached._retired) {
    return cached;
  }
  const dispatches = [];
  let count = 0;
  const batch = {
    _retired: false,
    reset() {
      count = 0;
    },
    flush(engine) {
      if (count === 0) {
        return;
      }
      const pass = engine._currentEncoder.beginComputePass();
      let lastPipeline = null;
      for (let i = 0; i < count; i++) {
        const dispatch = dispatches[i];
        if (dispatch.pipeline !== lastPipeline) {
          pass.setPipeline(dispatch.pipeline);
          lastPipeline = dispatch.pipeline;
        }
        pass.setBindGroup(0, dispatch.bindGroup);
        pass.dispatchWorkgroups(dispatch.workgroupsX);
      }
      pass.end();
    },
    destroy() {
      batch._retired = true;
      dispatches.length = 0;
      count = 0;
      if (_dispatchBatches?.get(signature) === batch) {
        _dispatchBatches.delete(signature);
      }
    },
    queue(dispatch) {
      dispatches[count++] = dispatch;
    }
  };
  _dispatchBatches.set(signature, batch);
  return batch;
}
function createTiCullState() {
  const paramsBytes = new ArrayBuffer(LOD_PARAM_BYTES);
  return {
    _capacity: 0,
    _visibleMatrixBuffer: null,
    _visibleColorBuffer: null,
    _argsBuffer: null,
    _paramsBuffer: null,
    _bindGroup: null,
    _srcMatrixBuffer: null,
    _srcColorBuffer: null,
    _hasColor: false,
    _localSphereReady: false,
    _localSphere: new F32(4),
    _paramsBytes: paramsBytes,
    _paramsF32: new F32(paramsBytes),
    _paramsU32: new U32(paramsBytes),
    _argsData: new U32(5),
    _drawBuffers: null,
    _indexCount: -1,
    _baseVertex: -1,
    _active: false,
    _lodActive: false,
    _lodMatrixBuffer: null,
    _lodColorBuffer: null,
    _lodArgsBuffer: null,
    _lodIndexCount: -1,
    _lodBaseVertex: -1,
    _lodArgsZeroed: false
  };
}
function destroyTiCullState(state) {
  state._visibleMatrixBuffer?.destroy();
  state._visibleColorBuffer?.destroy();
  state._argsBuffer?.destroy();
  state._paramsBuffer?.destroy();
  state._lodMatrixBuffer?.destroy();
  state._lodColorBuffer?.destroy();
  state._lodArgsBuffer?.destroy();
  state._visibleMatrixBuffer = null;
  state._visibleColorBuffer = null;
  state._argsBuffer = null;
  state._paramsBuffer = null;
  state._lodMatrixBuffer = null;
  state._lodColorBuffer = null;
  state._lodArgsBuffer = null;
  state._bindGroup = null;
  state._drawBuffers = null;
}
function prepareTiCull(engine, state, mesh, gpu, ti, hasColor, context, dispatchBatch, lodMesh, supportsVat = false) {
  const camera = context._camera;
  if (!ti._gpuCullingEnabled || !camera || mesh.visible === false || ti.count === 0) {
    return cullFallback(engine, state);
  }
  if (hasColor && !ti.colors) {
    return cullFallback(engine, state);
  }
  const vat = !!mesh.vat;
  if (vat && (!supportsVat || lodMesh) || lodMesh?.vat) {
    return cullFallback(engine, state);
  }
  const positions = mesh._cpuPositions;
  const hasPositions = positions && positions.length >= 3;
  const boundsChanged = hasPositions ? state._localBoundMin !== mesh.boundMin || state._localBoundMax !== mesh.boundMax : !sameBounds(state._localBoundMin, mesh.boundMin) || !sameBounds(state._localBoundMax, mesh.boundMax);
  if (!state._localSphereReady || state._localPositions !== positions || boundsChanged) {
    if (!computeLocalSphere(mesh, state._localSphere)) {
      state._localSphereReady = false;
      return cullFallback(engine, state);
    }
    state._localSphereReady = true;
    const reuseBounds = (state._localPositions?.length ?? 0) < 3;
    state._localBoundMin = !hasPositions ? copyBounds(mesh.boundMin, state._localBoundMin, reuseBounds) : mesh.boundMin;
    state._localBoundMax = !hasPositions ? copyBounds(mesh.boundMax, state._localBoundMax, reuseBounds) : mesh.boundMax;
    state._localPositions = positions;
  }
  syncThinInstanceGpuData(engine, ti, hasColor);
  const sourceMatrixBuffer = ti._gpuBuffer;
  const sourceColorBuffer = hasColor ? ti._colorGpuBuffer : null;
  if (!sourceMatrixBuffer || hasColor && !sourceColorBuffer) {
    return cullFallback(engine, state);
  }
  const lod = lodMesh ?? null;
  ensureCullBuffers(engine, state, ti._capacity, hasColor, lod !== null);
  const visibleMatrixBuffer = state._visibleMatrixBuffer;
  const visibleColorBuffer = hasColor ? state._visibleColorBuffer : null;
  const argsBuffer = state._argsBuffer;
  const paramsBuffer = state._paramsBuffer;
  const pipeline = getCullPipeline(engine, hasColor, lod !== null);
  if (state._bindGroup === null || state._srcMatrixBuffer !== sourceMatrixBuffer || state._srcColorBuffer !== sourceColorBuffer || state._hasColor !== hasColor) {
    const entries = [
      { binding: 0, resource: { buffer: sourceMatrixBuffer } },
      { binding: 1, resource: { buffer: visibleMatrixBuffer } },
      { binding: 2, resource: { buffer: argsBuffer } },
      { binding: 3, resource: { buffer: paramsBuffer } }
    ];
    if (hasColor) {
      entries.push({ binding: 4, resource: { buffer: sourceColorBuffer } }, { binding: 5, resource: { buffer: visibleColorBuffer } });
    }
    if (lod) {
      entries.push({ binding: 6, resource: { buffer: state._lodMatrixBuffer } }, { binding: 7, resource: { buffer: state._lodArgsBuffer } });
      if (hasColor) {
        entries.push({ binding: 8, resource: { buffer: state._lodColorBuffer } });
      }
    }
    state._bindGroup = engine._device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries });
    state._srcMatrixBuffer = sourceMatrixBuffer;
    state._srcColorBuffer = sourceColorBuffer;
    state._hasColor = hasColor;
  }
  const v = camera.viewport;
  const aspect = context.targetWidth / context.targetHeight * (v ? v.width / v.height : 1);
  writeCullParams(engine, state, mesh, gpu, ti.count, camera, aspect, lod, vat);
  const dispatch = {
    pipeline,
    bindGroup: state._bindGroup,
    workgroupsX: Math.ceil(ti.count / WORKGROUP_SIZE)
  };
  if (dispatchBatch) {
    dispatchBatch.queue(dispatch);
  } else {
    const pass = engine._currentEncoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, state._bindGroup);
    pass.dispatchWorkgroups(dispatch.workgroupsX);
    pass.end();
  }
  state._drawBuffers = { matrixBuffer: visibleMatrixBuffer, colorBuffer: visibleColorBuffer };
  setCullActive(state, true);
  if (lod) {
    return {
      drawBuffers: state._drawBuffers,
      argsBuffer,
      lodDrawBuffers: { matrixBuffer: state._lodMatrixBuffer, colorBuffer: hasColor ? state._lodColorBuffer : null },
      lodArgsBuffer: state._lodArgsBuffer
    };
  }
  return { drawBuffers: state._drawBuffers, argsBuffer };
}
function cullFallback(engine, state) {
  if (state._lodArgsBuffer && !state._lodArgsZeroed) {
    engine._currentEncoder.clearBuffer(state._lodArgsBuffer, 4, 4);
    state._lodArgsZeroed = true;
  }
  setCullActive(state, false);
  state._drawBuffers = null;
  return null;
}
function publishTiLodBucket(ti, signature, result) {
  const lodDrawBuffers = result?.lodDrawBuffers;
  const lodArgsBuffer = result?.lodArgsBuffer;
  const buckets = ti._lodBuckets;
  if (lodDrawBuffers && lodArgsBuffer && buckets) {
    let bucket2 = buckets.get(signature);
    if (!bucket2) {
      bucket2 = { matrixBuffer: lodDrawBuffers.matrixBuffer, colorBuffer: lodDrawBuffers.colorBuffer, argsBuffer: lodArgsBuffer, active: true };
      buckets.set(signature, bucket2);
      return;
    }
    bucket2.matrixBuffer = lodDrawBuffers.matrixBuffer;
    bucket2.colorBuffer = lodDrawBuffers.colorBuffer;
    bucket2.argsBuffer = lodArgsBuffer;
    bucket2.active = true;
    return;
  }
  const bucket = ti._lodBuckets?.get(signature);
  if (bucket) {
    bucket.active = false;
  }
}
function ensureCullBuffers(engine, state, capacity, hasColor, lod) {
  const device = engine._device;
  if (state._lodActive !== lod) {
    state._paramsBuffer?.destroy();
    state._paramsBuffer = null;
    state._bindGroup = null;
    if (!lod) {
      const lodMat = state._lodMatrixBuffer;
      const lodCol = state._lodColorBuffer;
      const lodArgs = state._lodArgsBuffer;
      if (lodArgs && !state._lodArgsZeroed) {
        engine._currentEncoder.clearBuffer(lodArgs, 4, 4);
      }
      if (lodMat || lodArgs) {
        retireGpuResources(engine, () => {
          lodMat?.destroy();
          lodCol?.destroy();
          lodArgs?.destroy();
        });
      }
      state._lodMatrixBuffer = null;
      state._lodColorBuffer = null;
      state._lodArgsBuffer = null;
      state._lodIndexCount = -1;
      state._lodBaseVertex = -1;
      state._lodArgsZeroed = false;
    }
    state._lodActive = lod;
    bumpVisibilityEpoch();
  }
  if (state._capacity < capacity) {
    state._visibleMatrixBuffer?.destroy();
    state._visibleColorBuffer?.destroy();
    state._visibleMatrixBuffer = device.createBuffer({
      size: Math.max(capacity * 64, 4),
      usage: BU.VERTEX | BU.STORAGE
    });
    state._visibleColorBuffer = hasColor ? device.createBuffer({
      size: Math.max(capacity * 16, 4),
      usage: BU.VERTEX | BU.STORAGE
    }) : null;
    state._capacity = capacity;
    state._bindGroup = null;
    state._drawBuffers = null;
    bumpVisibilityEpoch();
  } else if (hasColor && !state._visibleColorBuffer) {
    state._visibleColorBuffer = device.createBuffer({
      size: Math.max(state._capacity * 16, 4),
      usage: BU.VERTEX | BU.STORAGE
    });
    state._bindGroup = null;
    state._drawBuffers = null;
    bumpVisibilityEpoch();
  }
  if (lod && (!state._lodMatrixBuffer || state._lodMatrixBuffer.size < state._capacity * 64 || hasColor && !state._lodColorBuffer)) {
    const oldMat = state._lodMatrixBuffer;
    const oldCol = state._lodColorBuffer;
    if (oldMat) {
      retireGpuResources(engine, () => {
        oldMat.destroy();
        oldCol?.destroy();
      });
    }
    state._lodMatrixBuffer = device.createBuffer({
      size: Math.max(state._capacity * 64, 4),
      usage: BU.VERTEX | BU.STORAGE
    });
    state._lodColorBuffer = hasColor ? device.createBuffer({
      size: Math.max(state._capacity * 16, 4),
      usage: BU.VERTEX | BU.STORAGE
    }) : null;
    state._bindGroup = null;
    bumpVisibilityEpoch();
  }
  if (lod && !state._lodArgsBuffer) {
    state._lodArgsBuffer = device.createBuffer({
      size: INDIRECT_ARGS_BYTES,
      usage: BU.INDIRECT | BU.STORAGE | BU.COPY_DST
    });
    state._lodIndexCount = -1;
    state._lodBaseVertex = -1;
    state._lodArgsZeroed = false;
  }
  if (!state._argsBuffer) {
    state._argsBuffer = device.createBuffer({
      size: INDIRECT_ARGS_BYTES,
      usage: BU.INDIRECT | BU.STORAGE | BU.COPY_DST
    });
    state._indexCount = -1;
    state._baseVertex = -1;
  }
  if (!state._paramsBuffer) {
    state._paramsBuffer = device.createBuffer({
      size: lod ? LOD_PARAM_BYTES : PARAM_BYTES,
      usage: BU.UNIFORM | BU.COPY_DST
    });
  }
}
function getCullPipeline(engine, hasColor, lod) {
  const device = engine._device;
  if (_cachedDevice2 !== device) {
    _cachedDevice2 = device;
    _pipelineNoColor = null;
    _pipelineColor = null;
    _pipelineLodNoColor = null;
    _pipelineLodColor = null;
  }
  if (lod) {
    if (hasColor) {
      _pipelineLodColor ??= device.createComputePipeline({
        layout: "auto",
        compute: { module: device.createShaderModule({ code: CULL_WGSL_LOD_COLOR }), entryPoint: "mainLodColor" }
      });
      return _pipelineLodColor;
    }
    _pipelineLodNoColor ??= device.createComputePipeline({
      layout: "auto",
      compute: { module: device.createShaderModule({ code: CULL_WGSL_LOD_NO_COLOR }), entryPoint: "mainLod" }
    });
    return _pipelineLodNoColor;
  }
  if (hasColor) {
    _pipelineColor ??= device.createComputePipeline({
      layout: "auto",
      compute: { module: device.createShaderModule({ code: CULL_WGSL_COLOR }), entryPoint: "mainColor" }
    });
    return _pipelineColor;
  }
  _pipelineNoColor ??= device.createComputePipeline({
    layout: "auto",
    compute: { module: device.createShaderModule({ code: CULL_WGSL_NO_COLOR }), entryPoint: "main" }
  });
  return _pipelineNoColor;
}
function writeCullParams(engine, state, mesh, gpu, instanceCount, camera, aspect, lodMesh, vat) {
  const params = state._paramsF32;
  const viewProjection = getViewProjectionMatrix(camera, aspect);
  writeFrustumPlanes(params, viewProjection);
  params.set(mesh.worldMatrix, MESH_WORLD_FLOAT_OFFSET);
  params.set(state._localSphere, LOCAL_SPHERE_FLOAT_OFFSET);
  state._paramsU32[COUNT_U32_OFFSET] = instanceCount;
  state._paramsU32[VAT_U32_OFFSET] = vat ? 1 : 0;
  params[BOUNDS_PAD_F32_OFFSET] = mesh.thinInstances?._cullBoundsPad ?? 0;
  if (lodMesh) {
    const cw = camera.worldMatrix;
    params[CAM_POS_DIST_F32_OFFSET] = cw[12];
    params[CAM_POS_DIST_F32_OFFSET + 1] = cw[13];
    params[CAM_POS_DIST_F32_OFFSET + 2] = cw[14];
    params[CAM_POS_DIST_F32_OFFSET + 3] = mesh.thinInstances?._lodDistance ?? 0;
    params[LOD_BAND_F32_OFFSET] = mesh.thinInstances?._lodBand ?? 0;
  }
  const baseVertex = gpu._baseVertex ?? 0;
  if (state._indexCount !== gpu.indexCount || state._baseVertex !== baseVertex || state._firstIndex !== (gpu._firstIndex ?? 0)) {
    const args = state._argsData;
    writeMeshIndexedIndirectArgs(args, gpu, 0);
    engine._device.queue.writeBuffer(state._argsBuffer, 0, args.buffer, args.byteOffset, args.byteLength);
    state._indexCount = gpu.indexCount;
    state._baseVertex = baseVertex;
    state._firstIndex = gpu._firstIndex ?? 0;
  } else {
    engine._currentEncoder.clearBuffer(state._argsBuffer, 4, 4);
  }
  if (lodMesh) {
    const lodGpu = lodMesh._gpu;
    const lodIndexCount = lodGpu ? lodGpu.indexCount : 0;
    const lodBaseVertex = lodGpu?._baseVertex ?? 0;
    if (lodGpu && (state._lodIndexCount !== lodIndexCount || state._lodBaseVertex !== lodBaseVertex || state._lodFirstIndex !== (lodGpu._firstIndex ?? 0))) {
      const args = state._argsData;
      writeMeshIndexedIndirectArgs(args, lodGpu, 0);
      engine._device.queue.writeBuffer(state._lodArgsBuffer, 0, args.buffer, args.byteOffset, args.byteLength);
      state._lodIndexCount = lodIndexCount;
      state._lodBaseVertex = lodBaseVertex;
      state._lodFirstIndex = lodGpu._firstIndex ?? 0;
    } else {
      engine._currentEncoder.clearBuffer(state._lodArgsBuffer, 4, 4);
    }
    state._lodArgsZeroed = false;
  }
  engine._device.queue.writeBuffer(state._paramsBuffer, 0, state._paramsBytes, 0, lodMesh ? LOD_PARAM_BYTES : PARAM_BYTES);
}
function setCullActive(state, active) {
  if (state._active !== active) {
    state._active = active;
    bumpVisibilityEpoch();
  }
}
function writeFrustumPlanes(out, m) {
  writePlane(out, 0, m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]);
  writePlane(out, 4, m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]);
  writePlane(out, 8, m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]);
  writePlane(out, 12, m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]);
  writePlane(out, 16, m[2], m[6], m[10], m[14]);
  writePlane(out, 20, m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]);
}
function writePlane(out, offset, x, y, z, w) {
  const invLen = 1 / Math.hypot(x, y, z);
  out[offset] = x * invLen;
  out[offset + 1] = y * invLen;
  out[offset + 2] = z * invLen;
  out[offset + 3] = w * invLen;
}
function sameBounds(a, b) {
  return a === b || !!a && !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}
function copyBounds(source, previous, reuse) {
  const copy = reuse && previous ? previous : [0, 0, 0];
  copy[0] = source[0];
  copy[1] = source[1];
  copy[2] = source[2];
  return copy;
}
function computeLocalSphere(mesh, out) {
  const positions = mesh._cpuPositions;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  if (!positions || positions.length < 3) {
    const min = mesh.boundMin;
    const max = mesh.boundMax;
    if (!min || !max) {
      return false;
    }
    [minX, minY, minZ] = min;
    [maxX, maxY, maxZ] = max;
  } else {
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i];
      const y = positions[i + 1];
      const z = positions[i + 2];
      if (x < minX) {
        minX = x;
      }
      if (x > maxX) {
        maxX = x;
      }
      if (y < minY) {
        minY = y;
      }
      if (y > maxY) {
        maxY = y;
      }
      if (z < minZ) {
        minZ = z;
      }
      if (z > maxZ) {
        maxZ = z;
      }
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(minZ) || !Number.isFinite(maxX) || !Number.isFinite(maxY) || !Number.isFinite(maxZ) || minX > maxX || minY > maxY || minZ > maxZ) {
    return false;
  }
  const cx = minX * 0.5 + maxX * 0.5;
  const cy = minY * 0.5 + maxY * 0.5;
  const cz = minZ * 0.5 + maxZ * 0.5;
  const dx = maxX - cx;
  const dy = maxY - cy;
  const dz = maxZ - cz;
  out[0] = cx;
  out[1] = cy;
  out[2] = cz;
  out[3] = Math.hypot(dx, dy, dz);
  return Number.isFinite(out[0]) && Number.isFinite(out[1]) && Number.isFinite(out[2]) && Number.isFinite(out[3]);
}
var WORKGROUP_SIZE, PARAM_BYTES, LOD_PARAM_BYTES, COUNT_U32_OFFSET, MESH_WORLD_FLOAT_OFFSET, LOCAL_SPHERE_FLOAT_OFFSET, BOUNDS_PAD_F32_OFFSET, VAT_U32_OFFSET, CAM_POS_DIST_F32_OFFSET, LOD_BAND_F32_OFFSET, INDIRECT_ARGS_BYTES, CULL_WGSL_PARAM_FIELDS, CULL_WGSL_SHARED, CULL_WGSL_NO_COLOR, CULL_WGSL_COLOR, CULL_WGSL_LOD_NO_COLOR, CULL_WGSL_LOD_COLOR, _cachedDevice2, _pipelineNoColor, _pipelineColor, _pipelineLodNoColor, _pipelineLodColor, _dispatchBatches;
var init_thin_instance_gpu_culling = __esm({
  "src/mesh/thin-instance-gpu-culling.ts"() {
    "use strict";
    init_typed_arrays();
    init_gpu_flags();
    init_camera();
    init_draw_update_batches();
    init_thin_instance_gpu();
    init_engine();
    init_gpu_resource_retirement();
    init_wgsl();
    init_mesh_indexed_indirect();
    WORKGROUP_SIZE = 64;
    PARAM_BYTES = 192;
    LOD_PARAM_BYTES = 224;
    COUNT_U32_OFFSET = 44;
    MESH_WORLD_FLOAT_OFFSET = 24;
    LOCAL_SPHERE_FLOAT_OFFSET = 40;
    BOUNDS_PAD_F32_OFFSET = 45;
    VAT_U32_OFFSET = 46;
    CAM_POS_DIST_F32_OFFSET = 48;
    LOD_BAND_F32_OFFSET = 52;
    INDIRECT_ARGS_BYTES = 20;
    CULL_WGSL_PARAM_FIELDS = wgsl`planes:array<vec4<f32>,6>,meshWorld:mat4x4<f32>,localSphere:vec4<f32>,count:u32,boundsPad:f32`;
    CULL_WGSL_SHARED = wgsl`
@group(0)@binding(0)var<storage,read> srcMatrices:array<mat4x4<f32>>;
@group(0)@binding(1)var<storage,read_write> dstMatrices:array<mat4x4<f32>>;
@group(0)@binding(2)var<storage,read_write> args:array<atomic<u32>>;
@group(0)@binding(3)var<uniform> params:CullParams;
fn visible(world:mat4x4<f32>)->bool{
let center=(world*vec4<f32>(params.localSphere.xyz,1.0)).xyz;
let sx=length(world[0].xyz);
let sy=length(world[1].xyz);
let sz=length(world[2].xyz);
let radius=params.localSphere.w*max(max(sx,sy),sz)+params.boundsPad+0.0001;
for(var i=0u;i<6u;i++){
let p=params.planes[i];
if(dot(p.xyz,center)+p.w < -radius){return false;}
}
return true;
}`;
    CULL_WGSL_NO_COLOR = wgsl`struct CullParams{${CULL_WGSL_PARAM_FIELDS},vat:u32};${CULL_WGSL_SHARED}
fn compact(i:u32)->u32{
var instance=srcMatrices[i];
var world:mat4x4<f32>;
if(params.vat!=0u){world=instance*params.meshWorld;}
else{world=params.meshWorld*instance;}
if(!visible(world)){return 0xffffffffu;}
let outIndex=atomicAdd(&args[1],1u);
if(params.vat!=0u){instance[0][3]=f32(i+1u);}
dstMatrices[outIndex]=instance;
return outIndex;
}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid:vec3<u32>){
let i=gid.x;
if(i>=params.count){return;}
compact(i);
}`;
    CULL_WGSL_COLOR = wgsl`${CULL_WGSL_NO_COLOR}
@group(0)@binding(4)var<storage,read> srcColors:array<vec4<f32>>;
@group(0)@binding(5)var<storage,read_write> dstColors:array<vec4<f32>>;
@compute @workgroup_size(64)
fn mainColor(@builtin(global_invocation_id) gid:vec3<u32>){
let i=gid.x;
if(i>=params.count){return;}
let outIndex=compact(i);
if(outIndex!=0xffffffffu){dstColors[outIndex]=srcColors[i];}
}`;
    CULL_WGSL_LOD_NO_COLOR = wgsl`struct CullParams{${CULL_WGSL_PARAM_FIELDS},camPosDist:vec4<f32>,lodBand:f32};${CULL_WGSL_SHARED}
@group(0)@binding(6)var<storage,read_write> lodMatrices:array<mat4x4<f32>>;
@group(0)@binding(7)var<storage,read_write> lodArgs:array<atomic<u32>>;
fn isNear(world:mat4x4<f32>,i:u32)->bool{
let center=(world*vec4<f32>(params.localSphere.xyz,1.0)).xyz;
var h=i*747796405u+2891336453u;
h=((h>>((h>>28u)+4u))^h)*277803737u;
h=(h>>22u)^h;
let dither=(f32(h)*(1.0/4294967295.0)-0.5)*params.lodBand;
return distance(center,params.camPosDist.xyz)<params.camPosDist.w+dither;
}
@compute @workgroup_size(64)
fn mainLod(@builtin(global_invocation_id) gid:vec3<u32>){
let i=gid.x;
if(i>=params.count){return;}
let world=params.meshWorld*srcMatrices[i];
if(!visible(world)){return;}
if(isNear(world,i)){
let outIndex=atomicAdd(&args[1],1u);
dstMatrices[outIndex]=srcMatrices[i];
}else{
let outIndex=atomicAdd(&lodArgs[1],1u);
lodMatrices[outIndex]=srcMatrices[i];
}
}`;
    CULL_WGSL_LOD_COLOR = wgsl`${CULL_WGSL_LOD_NO_COLOR}
@group(0)@binding(4)var<storage,read> srcColors:array<vec4<f32>>;
@group(0)@binding(5)var<storage,read_write> dstColors:array<vec4<f32>>;
@group(0)@binding(8)var<storage,read_write> lodColors:array<vec4<f32>>;
@compute @workgroup_size(64)
fn mainLodColor(@builtin(global_invocation_id) gid:vec3<u32>){
let i=gid.x;
if(i>=params.count){return;}
let world=params.meshWorld*srcMatrices[i];
if(!visible(world)){return;}
if(isNear(world,i)){
let outIndex=atomicAdd(&args[1],1u);
dstMatrices[outIndex]=srcMatrices[i];
dstColors[outIndex]=srcColors[i];
}else{
let outIndex=atomicAdd(&lodArgs[1],1u);
lodMatrices[outIndex]=srcMatrices[i];
lodColors[outIndex]=srcColors[i];
}
}`;
    _cachedDevice2 = null;
    _pipelineNoColor = null;
    _pipelineColor = null;
    _pipelineLodNoColor = null;
    _pipelineLodColor = null;
    _dispatchBatches = null;
  }
});

// src/mesh/thin-instance-cull-binding.ts
var thin_instance_cull_binding_exports = {};
__export(thin_instance_cull_binding_exports, {
  tryBind: () => tryBind
});
function tryBind(renderable, scene, mesh, engine, hasColor, excluded, baseUpdate, signature) {
  const ti = mesh.thinInstances;
  if (!ti) {
    return void 0;
  }
  if (ti._lodSource) {
    if (excluded) {
      throw new Error("Thin-instance LOD partners require an opaque, non-transmissive material");
    }
    renderable._direct = true;
    return bindLodPartner(ti, signature, hasColor, baseUpdate);
  }
  if (excluded || !ti._gpuCullingEnabled) {
    return void 0;
  }
  const holder = renderable;
  const cache = holder._tiCullStates ??= /* @__PURE__ */ new WeakMap();
  let state = cache.get(signature);
  if (!state) {
    state = createTiCullState();
    cache.set(signature, state);
    const owned = state;
    (renderable._lifetimeDisposers ?? scene._meshDisposables.get(mesh))?.push(() => {
      destroyTiCullState(owned);
    });
  } else {
    state._localSphereReady = false;
  }
  const updateBatch = getComputeDispatchBatch(signature);
  const supportsVat = ((renderable._gen?.[1] ?? 0) & MSH_VAT) !== 0;
  const binding = {
    cullDrawBufs: null,
    _args: null,
    _updateBatch: updateBatch,
    update(context) {
      baseUpdate?.(context);
      const partner = ti._lodPartner ?? null;
      const res = prepareTiCull(engine, state, mesh, mesh._gpu, ti, hasColor, context, updateBatch, partner, supportsVat);
      binding.cullDrawBufs = res?.drawBuffers ?? null;
      binding._args = res?.argsBuffer ?? null;
      if (ti._lodBuckets) {
        publishTiLodBucket(ti, signature, res);
      }
    },
    draw(pass, gpu, instanceCount) {
      if (binding._args) {
        pass.drawIndexedIndirect(binding._args, 0);
      } else if (ti._drawArgsBuffer) {
        pass.drawIndexedIndirect(ti._drawArgsBuffer, 0);
      } else {
        pass.drawIndexed(gpu.indexCount, instanceCount, gpu._firstIndex ?? 0, gpu._baseVertex);
      }
    }
  };
  return binding;
}
function bindLodPartner(ti, signature, hasColor, baseUpdate) {
  const currentBucket = () => {
    const bucket = ti._lodBuckets?.get(signature);
    if (!bucket?.active) {
      return null;
    }
    if (hasColor && !bucket.colorBuffer) {
      throw new Error("Thin-instance LOD partner requires the source draw to provide instance colors");
    }
    return bucket;
  };
  const binding = {
    get cullDrawBufs() {
      return currentBucket();
    },
    get _args() {
      return currentBucket()?.argsBuffer ?? null;
    },
    _updateBatch: getComputeDispatchBatch(signature),
    update(context) {
      baseUpdate?.(context);
    },
    draw(pass, gpu, instanceCount) {
      const bucket = currentBucket();
      if (bucket) {
        pass.drawIndexedIndirect(bucket.argsBuffer, 0);
      } else if (!ti._lodSource) {
        if (ti._drawArgsBuffer) {
          pass.drawIndexedIndirect(ti._drawArgsBuffer, 0);
        } else {
          pass.drawIndexed(gpu.indexCount, instanceCount, gpu._firstIndex ?? 0, gpu._baseVertex);
        }
      }
    }
  };
  return binding;
}
var init_thin_instance_cull_binding = __esm({
  "src/mesh/thin-instance-cull-binding.ts"() {
    "use strict";
    init_mesh_features();
    init_thin_instance_gpu_culling();
  }
});

// src/shader/wgsl-fog.ts
var WGSL_FOG;
var init_wgsl_fog = __esm({
  "src/shader/wgsl-fog.ts"() {
    "use strict";
    init_wgsl();
    WGSL_FOG = wgsl`
const E_FOG: f32 = 2.71828;
fn calcFogFactor(fogDistance: vec3<f32>) -> f32 {
var fogCoeff: f32 = 1.0;
let fogMode = scene.vFogInfos.x;
let fogStart = scene.vFogInfos.y;
let fogEnd = scene.vFogInfos.z;
let fogDensity = scene.vFogInfos.w;
let dist = length(fogDistance);
if (fogMode == 3.0) { fogCoeff = (fogEnd - dist) / (fogEnd - fogStart); }
else if (fogMode == 1.0) { fogCoeff = 1.0 / pow(E_FOG, dist * fogDensity); }
else if (fogMode == 2.0) { fogCoeff = 1.0 / pow(E_FOG, dist * dist * fogDensity * fogDensity); }
return clamp(fogCoeff, 0.0, 1.0);
}
`;
  }
});

// src/material/pbr/pbr-fog-wgsl.ts
var pbr_fog_wgsl_exports = {};
__export(pbr_fog_wgsl_exports, {
  PBR_FOG_BLOCK: () => PBR_FOG_BLOCK,
  PBR_FOG_HELPER: () => PBR_FOG_HELPER
});
var PBR_FOG_HELPER, PBR_FOG_BLOCK;
var init_pbr_fog_wgsl = __esm({
  "src/material/pbr/pbr-fog-wgsl.ts"() {
    "use strict";
    init_wgsl_fog();
    init_wgsl();
    PBR_FOG_HELPER = WGSL_FOG;
    PBR_FOG_BLOCK = wgsl`if(scene.vFogInfos.x>0.0){var fogFactor=calcFogFactor((scene.view*vec4<f32>(input.worldPos,1.0)).xyz);fogFactor=pow(fogFactor,2.2);color=mix(pow(scene.vFogColor.rgb,vec3<f32>(2.2)),color,fogFactor);}`;
  }
});

// src/material/pbr/fragments/pbr-normal-tangent-wgsl.ts
var pbr_normal_tangent_wgsl_exports = {};
__export(pbr_normal_tangent_wgsl_exports, {
  tangentFrameVertex: () => tangentFrameVertex,
  tangentNormalFragment: () => tangentNormalFragment
});
function tangentFrameVertex(normVar) {
  return wgsl`let N_local=normalize(${normVar});
let T_local=normalize(tangent.xyz);
let B_local=cross(N_local,T_local)*tangent.w;
out.worldTangent=(finalWorld*vec4<f32>(T_local,0.0)).xyz;
out.worldBitangent=(finalWorld*vec4<f32>(B_local,0.0)).xyz;`;
}
function tangentNormalFragment(normalUV, normalScaleMod, normalRef) {
  return wgsl`let normalMapRaw=textureSample(normalTexture,normalSampler_,${normalUV}).rgb*2.0-1.0;
${normalScaleMod}let normalMapNorm=normalize(${normalRef});
var N_geom=normalize(input.worldNormal);
let TBN=mat3x3<f32>(input.worldTangent,input.worldBitangent,input.worldNormal);
var N=normalize(TBN*normalMapNorm);`;
}
var init_pbr_normal_tangent_wgsl = __esm({
  "src/material/pbr/fragments/pbr-normal-tangent-wgsl.ts"() {
    "use strict";
    init_wgsl();
  }
});

// src/material/pbr/fragments/pbr-normal-cotangent-wgsl.ts
var pbr_normal_cotangent_wgsl_exports = {};
__export(pbr_normal_cotangent_wgsl_exports, {
  cotangentNormalFragment: () => cotangentNormalFragment
});
function cotangentNormalFragment(normalUV, normalScaleMod, normalRef) {
  return wgsl`let normalMapSample=textureSample(normalTexture,normalSampler_,${normalUV}).rgb*2.0-1.0;
${normalScaleMod.replace(/normalMapRaw/g, "normalMapSample").replace(/scaledNormal/g, "scaledNormalCT")}var N_geom=normalize(input.worldNormal);
let dp1=dpdx(input.worldPos);
let dp2=dpdy(input.worldPos);
let duv1=dpdx(${normalUV});
let duv2=dpdy(${normalUV});
let dp2perp=cross(dp2,N_geom);
let dp1perp=cross(N_geom,dp1);
let tangent_ct=${_rightHanded ? "-(dp2perp*duv1.x+dp1perp*duv2.x)" : "dp2perp*duv1.x+dp1perp*duv2.x"};
let bitangent_ct=${_rightHanded ? "dp2perp*duv1.y+dp1perp*duv2.y" : "-(dp2perp*duv1.y+dp1perp*duv2.y)"};
let det=max(dot(tangent_ct,tangent_ct),dot(bitangent_ct,bitangent_ct));
let invmax=select(inverseSqrt(det),0.0,det==0.0);
let cotangentFrame=mat3x3<f32>(tangent_ct*invmax,bitangent_ct*invmax,N_geom);
var N=normalize(cotangentFrame*normalize(${normalRef}));`;
}
var init_pbr_normal_cotangent_wgsl = __esm({
  "src/material/pbr/fragments/pbr-normal-cotangent-wgsl.ts"() {
    "use strict";
    init_wgsl();
    init_coordinate_system_rh();
  }
});

// src/material/pbr/fragments/pbr-spec-gloss-wgsl.ts
var pbr_spec_gloss_wgsl_exports = {};
__export(pbr_spec_gloss_wgsl_exports, {
  SPEC_GLOSS_F0: () => SPEC_GLOSS_F0,
  specGlossRoughness: () => specGlossRoughness
});
function specGlossRoughness(specGlossUV) {
  return wgsl`var specGloss=textureSample(specGlossTexture,specGlossSampler,${specGlossUV});
var roughness=clamp(1.0-specGloss.a,0.0,1.0);
var metallic=0.0;`;
}
var SPEC_GLOSS_F0;
var init_pbr_spec_gloss_wgsl = __esm({
  "src/material/pbr/fragments/pbr-spec-gloss-wgsl.ts"() {
    "use strict";
    init_wgsl();
    SPEC_GLOSS_F0 = wgsl`var colorF0=specGloss.rgb;
let colorF90=vec3<f32>(1.0);
let dielectricF0=max(colorF0.r,max(colorF0.g,colorF0.b));
var surfaceAlbedo=baseColor*(1.0-dielectricF0);`;
  }
});

// src/material/pbr/fragments/singlelight-hemispheric-wgsl.ts
var singlelight_hemispheric_wgsl_exports = {};
__export(singlelight_hemispheric_wgsl_exports, {
  SINGLE_LIGHT_STRUCTS: () => SINGLE_LIGHT_STRUCTS,
  getSingleLightBlock: () => getSingleLightBlock
});
function specularBlock() {
  return wgsl`let H = normalize(V + L);
let NdotH = clamp(dot(N, H), 0.0000001, 1.0);
let VdotH = saturate(dot(V, H));
let directRoughness = max(roughness, AA_factor_x);
let directAlphaG = directRoughness * directRoughness + 0.0005;
let D = distributionGGX(NdotH, directAlphaG);
let G = geometrySmithGGX(NdotL, NdotV, directAlphaG);
let coloredFresnel = fresnelSchlick(VdotH, colorF0, colorF90);
var directSpecular = coloredFresnel * D * G * NdotL * lightColor * lightAtten * material.directIntensity;`;
}
function getSingleLightBlock() {
  return wgsl`let entry = lights.lights[mli(0u)];
let L = normalize(entry.vLightData.xyz);
let NdotL = dot(N, L) * 0.5 + 0.5;
let lightAtten = 1.0;
let lightColor = entry.vLightDiffuse.rgb;
let hemiDiffuse = mix(entry.vLightDirection.xyz, lightColor, NdotL);
var directDiffuse = hemiDiffuse * surfaceAlbedo * material.directIntensity;
${specularBlock()}
/*AD*/`;
}
var SINGLE_LIGHT_STRUCTS;
var init_singlelight_hemispheric_wgsl = __esm({
  "src/material/pbr/fragments/singlelight-hemispheric-wgsl.ts"() {
    "use strict";
    init_types();
    init_wgsl();
    SINGLE_LIGHT_STRUCTS = wgsl`
struct LightEntry {
vLightData: vec4<f32>,
vLightDiffuse: vec4<f32>,
vLightSpecular: vec4<f32>,
vLightDirection: vec4<f32>,
};
struct lightsUniforms {
count: u32, _p0: u32, _p1: u32, _p2: u32,
    lights: array<LightEntry, ${MAX_LIGHTS}>,
};
`;
  }
});

// src/material/pbr/fragments/singlelight-directional-wgsl.ts
var singlelight_directional_wgsl_exports = {};
__export(singlelight_directional_wgsl_exports, {
  SINGLE_LIGHT_STRUCTS: () => SINGLE_LIGHT_STRUCTS2,
  getSingleLightBlock: () => getSingleLightBlock2
});
function specularBlock2() {
  return wgsl`let H = normalize(V + L);
let NdotH = clamp(dot(N, H), 0.0000001, 1.0);
let VdotH = saturate(dot(V, H));
let directRoughness = max(roughness, AA_factor_x);
let directAlphaG = directRoughness * directRoughness + 0.0005;
let D = distributionGGX(NdotH, directAlphaG);
let G = geometrySmithGGX(NdotL, NdotV, directAlphaG);
let coloredFresnel = fresnelSchlick(VdotH, colorF0, colorF90);
var directSpecular = coloredFresnel * D * G * NdotL * lightColor * lightAtten * material.directIntensity;`;
}
function getSingleLightBlock2() {
  return wgsl`let entry = lights.lights[mli(0u)];
let L = normalize(-entry.vLightData.xyz);
let NdotL = max(dot(N, L), 0.0);
let lightAtten = 1.0;
let lightColor = entry.vLightDiffuse.rgb;
var directDiffuse = surfaceAlbedo * (1.0 / PI) * NdotL * lightColor * material.directIntensity;
${specularBlock2()}
/*AD*/`;
}
var SINGLE_LIGHT_STRUCTS2;
var init_singlelight_directional_wgsl = __esm({
  "src/material/pbr/fragments/singlelight-directional-wgsl.ts"() {
    "use strict";
    init_types();
    init_wgsl();
    SINGLE_LIGHT_STRUCTS2 = wgsl`
struct LightEntry {
vLightData: vec4<f32>,
vLightDiffuse: vec4<f32>,
vLightSpecular: vec4<f32>,
vLightDirection: vec4<f32>,
};
struct lightsUniforms {
count: u32, _p0: u32, _p1: u32, _p2: u32,
    lights: array<LightEntry, ${MAX_LIGHTS}>,
};
`;
  }
});

// src/material/pbr/fragments/singlelight-spot-wgsl.ts
var singlelight_spot_wgsl_exports = {};
__export(singlelight_spot_wgsl_exports, {
  SINGLE_LIGHT_STRUCTS: () => SINGLE_LIGHT_STRUCTS3,
  getSingleLightBlock: () => getSingleLightBlock3
});
function specularBlock3() {
  return wgsl`let H = normalize(V + L);
let NdotH = clamp(dot(N, H), 0.0000001, 1.0);
let VdotH = saturate(dot(V, H));
let directRoughness = max(roughness, AA_factor_x);
let directAlphaG = directRoughness * directRoughness + 0.0005;
let D = distributionGGX(NdotH, directAlphaG);
let G = geometrySmithGGX(NdotL, NdotV, directAlphaG);
let coloredFresnel = fresnelSchlick(VdotH, colorF0, colorF90);
var directSpecular = coloredFresnel * D * G * NdotL * lightColor * lightAtten * material.directIntensity;`;
}
function getSingleLightBlock3() {
  return wgsl`let entry = lights.lights[mli(0u)];
let lightToFrag = entry.vLightData.xyz - input.worldPos;
let lightDist = length(lightToFrag);
let L = lightToFrag / max(lightDist, 0.0001);
let NdotL = max(dot(N, L), 0.0);
let spotC = dot(entry.vLightDirection.xyz, -L);
let physicalFalloff = material.lightFalloffMode >= 0.5;
let rangeAtt = select(max(0.0, 1.0 - lightDist / entry.vLightDiffuse.a), 1.0 / max(dot(lightToFrag, lightToFrag), 0.0000001), physicalFalloff);
let standardDirFalloff = select(0.0, max(0.0, pow(max(spotC, 0.0), entry.vLightSpecular.a)), spotC >= entry.vLightDirection.w);
let kappa = 6.64385618977 / max(1.0 - entry.vLightDirection.w, 0.0001);
let physicalDirFalloff = exp2(kappa * (spotC - 1.0));
let lightAtten = rangeAtt * select(standardDirFalloff, physicalDirFalloff, physicalFalloff);
let lightColor = entry.vLightDiffuse.rgb;
var directDiffuse = surfaceAlbedo * (1.0 / PI) * NdotL * lightColor * lightAtten * material.directIntensity;
${specularBlock3()}
/*AD*/`;
}
var SINGLE_LIGHT_STRUCTS3;
var init_singlelight_spot_wgsl = __esm({
  "src/material/pbr/fragments/singlelight-spot-wgsl.ts"() {
    "use strict";
    init_types();
    init_wgsl();
    SINGLE_LIGHT_STRUCTS3 = wgsl`
struct LightEntry {
vLightData: vec4<f32>,
vLightDiffuse: vec4<f32>,
vLightSpecular: vec4<f32>,
vLightDirection: vec4<f32>,
};
struct lightsUniforms {
count: u32, _p0: u32, _p1: u32, _p2: u32,
    lights: array<LightEntry, ${MAX_LIGHTS}>,
};
`;
  }
});

// src/material/pbr/fragments/singlelight-point-wgsl.ts
var singlelight_point_wgsl_exports = {};
__export(singlelight_point_wgsl_exports, {
  SINGLE_LIGHT_STRUCTS: () => SINGLE_LIGHT_STRUCTS4,
  getSingleLightBlock: () => getSingleLightBlock4
});
function specularBlock4() {
  return wgsl`let H = normalize(V + L);
let NdotH = clamp(dot(N, H), 0.0000001, 1.0);
let VdotH = saturate(dot(V, H));
let directRoughness = max(roughness, AA_factor_x);
let directAlphaG = directRoughness * directRoughness + 0.0005;
let D = distributionGGX(NdotH, directAlphaG);
let G = geometrySmithGGX(NdotL, NdotV, directAlphaG);
let coloredFresnel = fresnelSchlick(VdotH, colorF0, colorF90);
var directSpecular = coloredFresnel * D * G * NdotL * lightColor * lightAtten * material.directIntensity;`;
}
function getSingleLightBlock4() {
  return wgsl`let entry = lights.lights[mli(0u)];
let lightToFrag = entry.vLightData.xyz - input.worldPos;
let lightDist2 = dot(lightToFrag, lightToFrag);
let L = normalize(lightToFrag);
let NdotL = max(dot(N, L), 0.0);
let range = entry.vLightDiffuse.a;
let physicalFalloff = material.lightFalloffMode >= 0.5;
let physicalAtten = 1.0 / max(lightDist2, 0.0001);
let standardAtten = max(0.0, 1.0 - sqrt(lightDist2) / range);
let lightAtten = select(standardAtten, physicalAtten, physicalFalloff);
let lightColor = entry.vLightDiffuse.rgb;
var directDiffuse = surfaceAlbedo * (1.0 / PI) * NdotL * lightColor * lightAtten * material.directIntensity;
${specularBlock4()}
/*AD*/`;
}
var SINGLE_LIGHT_STRUCTS4;
var init_singlelight_point_wgsl = __esm({
  "src/material/pbr/fragments/singlelight-point-wgsl.ts"() {
    "use strict";
    init_types();
    init_wgsl();
    SINGLE_LIGHT_STRUCTS4 = wgsl`
struct LightEntry {
vLightData: vec4<f32>,
vLightDiffuse: vec4<f32>,
vLightSpecular: vec4<f32>,
vLightDirection: vec4<f32>,
};
struct lightsUniforms {
count: u32, _p0: u32, _p1: u32, _p2: u32,
    lights: array<LightEntry, ${MAX_LIGHTS}>,
};
`;
  }
});

// src/material/pbr/pbr-renderable.ts
var pbr_renderable_exports = {};
__export(pbr_renderable_exports, {
  _installPbrShadowReceiverKey: () => _installPbrShadowReceiverKey,
  _installPbrTaskExtensionResolver: () => _installPbrTaskExtensionResolver,
  _lazyPbrCaps: () => _lazyPbrCaps,
  _resolvePbrTaskExtension: () => _resolvePbrTaskExtension,
  _writeMaterialData: () => _writeMaterialData,
  buildPbrRenderables: () => buildPbrRenderables
});
function _installPbrTaskExtensionResolver(resolve) {
  _pbrTaskExtensionResolver = resolve;
}
function _resolvePbrTaskExtension(scene, features, features2) {
  return _pbrTaskExtensionResolver?.(scene, features, features2);
}
function _installPbrShadowReceiverKey(key) {
  shadowReceiverKey = key;
}
function _lazyPbrCaps(mesh) {
  const mat = mesh.material;
  if (!mat) {
    return 0;
  }
  return (mat._gammaAlbedo ? LAZY_CAP_GAMMA : 0) | _pbrLazyWgslNeeds(peekFeatures(mat).features, _meshTangentFeature(mesh));
}
function _neededLightPath(scene, mesh, hasShadows) {
  const mat = mesh.material;
  if (!mat) {
    return null;
  }
  const features2 = peekFeatures(mat).features2 ?? 0;
  const lr = writeMeshLightSelection(mesh, scene.lights);
  const lightCount = lr > 0 ? 1 : -lr;
  if (!lightCount) {
    return null;
  }
  const shadowOutput = (features2 & (PBR2_NO_COLOR_OUTPUT | PBR2_ESM_SHADOW_OUTPUT)) !== 0;
  const receiveShadows = !shadowOutput && mesh.receiveShadows && hasShadows;
  return lightCount === 1 && !receiveShadows ? getPackedSingleLightType(scene.lights, lr - 1) : true;
}
function lazyCapsWidening(scene, caps, paths, hasShadows) {
  const missesLightPath = (mesh) => {
    const needed = _neededLightPath(scene, mesh, hasShadows);
    return needed === null ? false : needed === true ? !paths._m : !paths._s.includes(needed);
  };
  return Object.assign((mesh) => (caps === ALL_LAZY_CAPS ? 0 : _lazyPbrCaps(mesh) & ~caps) || missesLightPath(mesh), { _c: caps, _p: paths });
}
async function buildPbrRenderables(scene, meshes, envTextures) {
  const engine = scene.surface.engine;
  const device = engine._device;
  const materialScratch = /* @__PURE__ */ new Map();
  const hasEnv = !!envTextures;
  const shadowLights = [];
  for (let i = 0; i < scene.lights.length; i++) {
    const sg = scene.lights[i].shadowGenerator;
    if (sg) {
      shadowLights.push({ lightIndex: i, shadowType: sg._shadowType, gen: sg });
    }
  }
  const hasSomeShadows = shadowLights.length > 0;
  let hasAnyAffectedLight = false;
  let needsSingleLightPath = false;
  let needsMultiLightPath = false;
  const singleLightTypes = [];
  const scanLightPaths = () => {
    for (const mesh of meshes) {
      const lr = writeMeshLightSelection(mesh, scene.lights);
      const affectedCount = lr > 0 ? 1 : -lr;
      hasAnyAffectedLight ||= affectedCount > 0;
      if (affectedCount === 1) {
        needsSingleLightPath = true;
        const type = getPackedSingleLightType(scene.lights, lr - 1);
        if (!singleLightTypes.includes(type)) {
          singleLightTypes.push(type);
        }
        needsMultiLightPath ||= mesh.receiveShadows && hasSomeShadows;
      } else if (affectedCount > 0) {
        needsMultiLightPath = true;
      }
    }
  };
  scanLightPaths();
  let hasSomeSkeletons = false;
  let hasSomeMorphs = false;
  let hasSomeThinInstances = false;
  let hasCullingTI = false;
  let hasAnyUvTransform = false;
  let hasAnyUv2 = false;
  let hasAnyVertexColor = false;
  let hasAnyFlatNormal = false;
  let lazyCaps = 0;
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i];
    const mat = m.material;
    hasSomeSkeletons ||= !!m.skeleton;
    hasSomeMorphs ||= !!m.morphTargets;
    hasSomeThinInstances ||= !!m.thinInstances;
    hasCullingTI ||= !!m.thinInstances?._gpuCullingEnabled;
    hasAnyUvTransform ||= !!mat._hasUvTx;
    hasAnyUv2 ||= !!m._gpu.uv2Buffer && !!mat._uv2Mask;
    hasAnyVertexColor ||= !!m._gpu.colorBuffer;
    hasAnyFlatNormal ||= !!m._flatNormal;
    lazyCaps |= _lazyPbrCaps(m);
  }
  const group = scene._groups.get(meshes[0].material._buildGroup);
  const livePredicate = group.r ? group._w : void 0;
  const liveCaps = lazyCaps & (group.r ? livePredicate?._c ?? ALL_LAZY_CAPS : ALL_LAZY_CAPS);
  group._w = lazyCapsWidening(scene, liveCaps, livePredicate?._p ?? { _s: singleLightTypes, _m: needsMultiLightPath }, hasSomeShadows);
  if (hasEnv) {
    const mod = await Promise.resolve().then(() => (init_ibl_fragment(), ibl_fragment_exports));
    _registerPbrExt(mod.pbrExt);
  }
  let _flatNormalWgsl = "";
  if (hasAnyFlatNormal) {
    const flatNormal = await Promise.resolve().then(() => (init_flat_normal_wgsl(), flat_normal_wgsl_exports));
    _flatNormalWgsl = flatNormal.FLAT_NORMAL_WGSL;
  }
  let _createPbrShadowFragment = null;
  let shadowBindings;
  let shadowKey = "";
  let _singleLightWGSL = "";
  let _getSingleLightBlock = null;
  const singleLightBlocks = {};
  let _multiLightWGSL = "";
  let _multiLightLoop = "";
  let multiLightLoaded = false;
  const loadLightPaths = async () => {
    if (needsSingleLightPath) {
      for (const type of singleLightTypes) {
        if (singleLightBlocks[type]) {
          continue;
        }
        const single = scene._lighting?._single?.(type) ?? await importSingleLightWgsl(type);
        _singleLightWGSL = single.SINGLE_LIGHT_STRUCTS;
        singleLightBlocks[type] = single.getSingleLightBlock;
      }
      _getSingleLightBlock = (type) => singleLightBlocks[type]?.() ?? "";
    }
    if (needsMultiLightPath && !multiLightLoaded) {
      multiLightLoaded = true;
      const contribution = scene._lighting?._multi?.();
      if (contribution) {
        _multiLightWGSL = contribution._helpers;
        _multiLightLoop = contribution._loop;
      } else {
        const wgslMod = await Promise.resolve().then(() => (init_multilight_wgsl(), multilight_wgsl_exports));
        _multiLightWGSL = wgslMod.MULTI_LIGHT_STRUCTS() + wgslMod.COMPUTE_PBR_LIGHT;
        _multiLightLoop = wgslMod.getMultiLightLoop();
      }
    }
    if (hasAnyAffectedLight && hasSomeShadows && !_createPbrShadowFragment) {
      const shadowMod = await Promise.resolve().then(() => (init_pbr_shadow_fragment(), pbr_shadow_fragment_exports));
      _createPbrShadowFragment = await shadowMod.preparePbrShadowFragment(shadowLights);
      shadowBindings = shadowMod.createMaterialShadowBindings(engine, shadowLights);
      shadowKey = shadowMod.shadowVariantKey(shadowLights) + (shadowReceiverKey?.(shadowLights) ?? "");
    }
  };
  const lightPathsMissing = () => needsSingleLightPath && singleLightTypes.some((type) => !singleLightBlocks[type]) || needsMultiLightPath && !multiLightLoaded || hasAnyAffectedLight && hasSomeShadows && !_createPbrShadowFragment;
  await loadLightPaths();
  const _drainPbrExts = async (loaders) => {
    for (const [flag, load] of loaders) {
      if (flag) {
        _registerPbrExt((await load()).pbrExt);
      }
    }
  };
  for (const hook of _getPbrSceneHooks()) {
    hasAnyUv2 ||= await hook(scene, engine, meshes);
  }
  await _drainPbrExts([
    [hasSomeSkeletons, () => Promise.resolve().then(() => (init_skeleton_fragment2(), skeleton_fragment_exports))],
    [hasSomeMorphs, () => Promise.resolve().then(() => (init_morph_fragment(), morph_fragment_exports))]
  ]);
  let _createPbrTemplateExt = null;
  if (hasAnyUvTransform || hasAnyVertexColor || hasAnyUv2) {
    const extMod = await Promise.resolve().then(() => (init_pbr_template_ext(), pbr_template_ext_exports));
    _createPbrTemplateExt = extMod.createPbrTemplateExt;
  }
  let _createThinInstanceFragment = null;
  let _syncThinInstanceBuffers = null;
  let _cull;
  let _syncThinInstanceForDraw = null;
  if (hasSomeThinInstances) {
    const mod = await Promise.resolve().then(() => (init_thin_instance_fragment(), thin_instance_fragment_exports));
    _createThinInstanceFragment = mod.createThinInstanceFragment;
    const gpuMod = await Promise.resolve().then(() => (init_thin_instance_gpu(), thin_instance_gpu_exports));
    _syncThinInstanceBuffers = gpuMod.syncThinInstanceBuffers;
    if (hasCullingTI) {
      _cull = await Promise.resolve().then(() => (init_thin_instance_cull_binding(), thin_instance_cull_binding_exports));
    }
    _syncThinInstanceForDraw = gpuMod.syncThinInstanceForDraw;
  }
  const toneMapping = scene.imageProcessing.toneMappingEnabled ? scene.imageProcessing.toneMapping ?? StandardToneMapping : void 0;
  let _fogHelper = "";
  let _fogBlock = "";
  if (scene.fog) {
    const fogMod = await Promise.resolve().then(() => (init_pbr_fog_wgsl(), pbr_fog_wgsl_exports));
    _fogHelper = fogMod.PBR_FOG_HELPER;
    _fogBlock = fogMod.PBR_FOG_BLOCK;
  }
  let loadCaps = 0;
  for (const m of meshes) {
    loadCaps |= _lazyPbrCaps(m);
  }
  const _tangentNormal = loadCaps & PBR_LAZY_TANGENT_NORMAL ? await Promise.resolve().then(() => (init_pbr_normal_tangent_wgsl(), pbr_normal_tangent_wgsl_exports)) : void 0;
  const _cotangentNormal = loadCaps & PBR_LAZY_COTANGENT_NORMAL ? await Promise.resolve().then(() => (init_pbr_normal_cotangent_wgsl(), pbr_normal_cotangent_wgsl_exports)) : void 0;
  const _specGloss = loadCaps & PBR_LAZY_SPEC_GLOSS ? await Promise.resolve().then(() => (init_pbr_spec_gloss_wgsl(), pbr_spec_gloss_wgsl_exports)) : void 0;
  scanLightPaths();
  while (lightPathsMissing()) {
    await loadLightPaths();
    scanLightPaths();
  }
  const composePbr = createPbrComposer({
    _singleLightWGSL,
    _getSingleLightBlock,
    _multiLightWGSL,
    _multiLightLoop,
    _tm: toneMapping,
    _fogHelper,
    _fogBlock,
    _createPbrTemplateExt,
    _flatNormalWgsl,
    _tangentNormal,
    _cotangentNormal,
    _specGloss,
    _createPbrShadowFragment,
    _shadowLights: shadowLights,
    _createThinInstanceFragment
  });
  const sceneFeatures = (hasEnv ? PBR_HAS_ENV : 0) | (toneMapping ? PBR_HAS_TONEMAP : 0) | (scene.fog ? PBR_HAS_FOG : 0);
  const syncThinInstanceBuffers2 = _syncThinInstanceBuffers;
  const syncThinInstanceForDraw2 = _syncThinInstanceForDraw;
  const geometryContext = {
    _composePbr: composePbr,
    _sceneFeatures: sceneFeatures,
    _envTextures: envTextures ?? null,
    _shadowLights: shadowLights,
    _syncThinInstanceBuffers,
    _syncThinInstanceForDraw
  };
  const rebuildSingle = (s, mesh, materialOverride, resources) => {
    const mat = materialOverride ?? mesh.material;
    const renderFeatures = mat._renderFeatures ??= _computePbrMaterialFeatures(mat);
    const isOverride = materialOverride != null;
    const lr = writeMeshLightSelection(mesh, s.lights);
    const sceneFeatures2 = geometryContext._sceneFeatures | (s._lighting?._pbrFeatures?.(mesh) ?? 0);
    const lightCount = lr > 0 ? 1 : -lr;
    const features2 = renderFeatures.features2 ?? 0;
    const shadowOutput = (features2 & (PBR2_NO_COLOR_OUTPUT | PBR2_ESM_SHADOW_OUTPUT)) !== 0;
    const receiveShadows = !shadowOutput && mesh.receiveShadows && hasSomeShadows;
    const meshFeatures = _computeMeshFeatures(mesh, receiveShadows) | (mesh._primitiveFeatures ?? 0);
    const features = renderFeatures.features | (!(features2 & (PBR2_NO_COLOR_OUTPUT | PBR2_ESM_SHADOW_OUTPUT)) ? meshFeatures >>> 16 & PBR_HAS_ALPHA_BLEND : 0);
    const taskExtension = _pbrTaskExtensionResolver?.(s, features, features2);
    const lightMode = lightCount === 0 ? 0 : lightCount === 1 && !receiveShadows ? 1 : 2;
    const singleLightType = lightMode === 1 ? getPackedSingleLightType(s.lights, lr - 1) : "";
    const esmShadowDepthCode = (features2 & PBR2_ESM_SHADOW_OUTPUT) !== 0 ? mat._esmShadowDepthCode : "";
    const vbLayout = mesh._gpu._vbLayout;
    const vbKey = mesh._gpu._vbKey ?? "";
    const uv2Mask = mat._uv2Mask ?? 0;
    const pluginIndex = mat._pi ?? 0;
    const composed = composePbr(
      features,
      features2,
      meshFeatures,
      sceneFeatures2,
      lightMode,
      singleLightType,
      esmShadowDepthCode,
      vbLayout,
      vbKey,
      uv2Mask,
      pluginIndex,
      taskExtension
    );
    composed._prim = mesh._primitive;
    const bindings = getOrCreatePbrBindings(
      engine,
      features,
      features2,
      meshFeatures,
      sceneFeatures2,
      composed,
      `${lightMode}:${singleLightType}${vbKey}:${uv2Mask}:${toneMapping?.id ?? 0}:${pluginIndex}:${receiveShadows ? shadowKey : ""}${taskExtension ? ":" + taskExtension.id : ""}`,
      mat.stencil ?? null
    );
    const meshUboData = new F32(composed._meshUboSpec._totalBytes / 4);
    const _packMeshWorld = engine._makePackMeshWorld?.(s) ?? packMat4IntoF32;
    _packMeshWorld(meshUboData, mesh.worldMatrix, 0, 0);
    writeMeshLightSelection(mesh, s.lights, meshUboData);
    const disposers = resources?._lifetimeDisposers ?? [];
    if (!resources) {
      s._meshDisposables.set(mesh, disposers);
    }
    const meshUBO = createUniformBuffer(engine, meshUboData);
    disposers.push(() => meshUBO.destroy());
    const materialSpec = composed._materialUboSpec;
    const matInitData = new F32(materialSpec._totalBytes / 4);
    _writeMaterialData(matInitData, mat, materialSpec);
    const materialUBO = createUniformBuffer(engine, matInitData);
    disposers.push(() => materialUBO.destroy());
    const needsTaskRefraction = !!mat._transmissive && (features2 & PBR2_HAS_REFRACTION) !== 0;
    if (pbrBindingDecorator) {
      pbrBindingDecorator._prepare(mat._preparedPlugins, s);
    }
    const materialBindGroupStatic = needsTaskRefraction || taskExtension ? null : createPbrMeshBindGroup(
      engine,
      bindings,
      composed,
      meshUBO,
      materialUBO,
      mat,
      envTextures ?? null,
      mesh,
      void 0,
      _pbrBindingIdentity?.(s._lighting?._bindingId),
      disposers
    );
    const shadowBindGroup = receiveShadows && bindings._shadowBGL ? shadowBindings(bindings._shadowBGL) : null;
    const boundTextures = collectPbrBoundTextures(mat);
    for (const t of boundTextures) {
      acquireTexture(t);
    }
    disposers.push(() => {
      for (const t of boundTextures) {
        releaseTexture(t);
      }
    });
    const isTransparent = (features2 & (PBR2_NO_COLOR_OUTPUT | PBR2_ESM_SHADOW_OUTPUT)) === 0 && (features & PBR_HAS_ALPHA_BLEND) !== 0;
    const order = mesh.renderOrder ?? (isTransparent || needsTaskRefraction ? 150 : 100);
    const hasNormalMap = (features & PBR_HAS_NORMAL_MAP) !== 0;
    const hasUV2 = (features2 & PBR2_HAS_UV2) !== 0 && (meshFeatures & MSH_HAS_UV2) !== 0;
    const hasVertexColor = (meshFeatures & MSH_HAS_VERTEX_COLOR) !== 0;
    const hasTI = (meshFeatures & MSH_HAS_THIN_INSTANCES) !== 0;
    const hasTIColor = (meshFeatures & MSH_HAS_INSTANCE_COLOR) !== 0;
    let _lastWorldVersion = mesh.worldMatrixVersion;
    let _lastLightsCount = s.lights.length;
    let thinDrawArgs = null;
    const sortCenter = isTransparent || needsTaskRefraction ? [mesh.worldMatrix[12], mesh.worldMatrix[13], mesh.worldMatrix[14]] : null;
    const _baseUpdate = () => {
      const worldVersion = mesh.worldMatrixVersion;
      if (worldVersion !== _lastWorldVersion || s.lights.length !== _lastLightsCount) {
        if (sortCenter) {
          sortCenter[0] = mesh.worldMatrix[12];
          sortCenter[1] = mesh.worldMatrix[13];
          sortCenter[2] = mesh.worldMatrix[14];
        }
        _packMeshWorld(meshUboData, mesh.worldMatrix, 0, 0);
        writeMeshLightSelection(mesh, s.lights, meshUboData);
        device.queue.writeBuffer(meshUBO, 0, meshUboData);
        _lastWorldVersion = worldVersion;
        _lastLightsCount = s.lights.length;
      }
      const uboVersion = mat._uboVersion;
      if (uboVersion !== _lastUboVersion) {
        _lastUboVersion = uboVersion;
        let data = materialScratch.get(materialSpec._totalBytes);
        if (!data) {
          data = new F32(materialSpec._totalBytes / 4);
          materialScratch.set(materialSpec._totalBytes, data);
        } else {
          data.fill(0);
        }
        _writeMaterialData(data, mat, materialSpec);
        device.queue.writeBuffer(materialUBO, 0, data.buffer, 0, data.byteLength);
      }
      if (hasTI) {
        thinDrawArgs = syncThinInstanceForDraw2(engine, mesh.thinInstances, hasTIColor, mesh._gpu);
      }
    };
    const _invalidate = () => {
      _lastWorldVersion = -1;
    };
    const update = engine._wrapRenderableForFO?.(_baseUpdate, s, _invalidate) ?? _baseUpdate;
    const drawWith = (pass, materialBindGroup, cullBinding) => {
      if (!isOverride && mesh.material !== mat) {
        return 0;
      }
      const gpu = mesh._gpu;
      pass.setBindGroup(1, materialBindGroup);
      if (shadowBindGroup) {
        pass.setBindGroup(2, shadowBindGroup);
      }
      let slot = 0;
      pass.setVertexBuffer(slot++, gpu.positionBuffer);
      pass.setVertexBuffer(slot++, gpu.normalBuffer);
      if (hasNormalMap && gpu.tangentBuffer) {
        pass.setVertexBuffer(slot++, gpu.tangentBuffer);
      }
      pass.setVertexBuffer(slot++, gpu.uvBuffer);
      if (hasUV2 && gpu.uv2Buffer) {
        pass.setVertexBuffer(slot++, gpu.uv2Buffer);
      }
      if (hasVertexColor && gpu.colorBuffer) {
        pass.setVertexBuffer(slot++, gpu.colorBuffer);
      }
      const skin = mesh.skeleton ?? mesh.vat;
      if (skin) {
        pass.setVertexBuffer(slot++, skin.jointsBuffer);
        pass.setVertexBuffer(slot++, skin.weightsBuffer);
        if (skin.joints1Buffer && skin.weights1Buffer) {
          pass.setVertexBuffer(slot++, skin.joints1Buffer);
          pass.setVertexBuffer(slot++, skin.weights1Buffer);
        }
      }
      const ti = hasTI ? mesh.thinInstances : null;
      if (ti && syncThinInstanceBuffers2) {
        slot = syncThinInstanceBuffers2(engine, ti, pass, slot, hasTIColor, cullBinding?.cullDrawBufs);
      }
      pass.setIndexBuffer(gpu.indexBuffer, gpu.indexFormat);
      if (cullBinding) {
        cullBinding.draw(pass, gpu, ti.count);
      } else if (thinDrawArgs) {
        pass.drawIndexedIndirect(thinDrawArgs, 0);
      } else {
        pass.drawIndexed(gpu.indexCount, ti?.count ?? 1, gpu._firstIndex ?? 0, gpu._baseVertex);
      }
      return 1;
    };
    const r = {
      order,
      isTransparent,
      _transmissive: needsTaskRefraction,
      mesh,
      _gen: [geometryContext, meshFeatures, lightMode, singleLightType, renderFeatures],
      bind(eng, sig) {
        if (pbrBindingDecorator) {
          pbrBindingDecorator._prepare(mat._preparedPlugins, s);
        }
        const pipeline = getOrCreatePbrPipeline(eng, sig, bindings, mat);
        const makeGroup = () => createPbrMeshBindGroup(
          engine,
          bindings,
          composed,
          meshUBO,
          materialUBO,
          mat,
          envTextures ?? null,
          mesh,
          sig._transmissionTexture,
          _pbrBindingIdentity?.(s._lighting?._bindingId),
          disposers,
          taskExtension
        );
        const materialBindGroup = !taskExtension && needsTaskRefraction ? makeGroup() : materialBindGroupStatic;
        const cb = _cull?.tryBind(r, s, mesh, engine, hasTIColor, isTransparent || needsTaskRefraction, update, sig);
        const drawGroup = (pass, group2) => drawWith(pass, group2, cb);
        const taskDraw = taskExtension?._bindDraw(sig, makeGroup, drawGroup, () => pbrBindingDecorator?._prepare(mat._preparedPlugins, s));
        const binding = {
          renderable: r,
          pipeline,
          ...cb ? { _updateBatches: [cb._updateBatch] } : {},
          update: cb ? cb.update : update,
          draw: taskDraw?._makeResource() ?? ((pass) => drawGroup(pass, materialBindGroup))
        };
        if (!pbrBindingDecorator) {
          return binding;
        }
        return pbrBindingDecorator(
          binding,
          engine,
          mat._preparedPlugins,
          composed._fragmentKey,
          features,
          features2,
          taskDraw?._makeResource ?? makeGroup,
          taskDraw?._drawResource ?? drawGroup,
          disposers,
          s
        );
      }
    };
    if (sortCenter) {
      r._worldCenter = sortCenter;
    }
    let _lastUboVersion = mat._uboVersion;
    return r;
  };
  const renderables = meshes.map((m) => rebuildSingle(scene, m));
  geometryContext._b = new Set(composePbr._c.keys());
  scene._pbrGeomContext = geometryContext;
  scene._disposables.push(clearPbrPipelineCache);
  return { renderables, rebuildSingle, _w: lazyCapsWidening(scene, loadCaps, { _s: singleLightTypes.slice(), _m: needsMultiLightPath }, hasSomeShadows) };
}
function getPackedSingleLightType(lights, packedIndex) {
  let packed = 0;
  for (const light of lights) {
    if (!light._writeLightUbo) {
      continue;
    }
    if (packed === packedIndex) {
      return light.lightType;
    }
    packed++;
  }
  return "point";
}
async function importSingleLightWgsl(type) {
  if (type === "hemispheric") {
    return Promise.resolve().then(() => (init_singlelight_hemispheric_wgsl(), singlelight_hemispheric_wgsl_exports));
  }
  if (type === "directional") {
    return Promise.resolve().then(() => (init_singlelight_directional_wgsl(), singlelight_directional_wgsl_exports));
  }
  if (type === "spot") {
    return Promise.resolve().then(() => (init_singlelight_spot_wgsl(), singlelight_spot_wgsl_exports));
  }
  return Promise.resolve().then(() => (init_singlelight_point_wgsl(), singlelight_point_wgsl_exports));
}
function _writeMaterialData(data, material, spec) {
  data[0] = material.environmentIntensity ?? 1;
  data[1] = material.directIntensity ?? 1;
  data[2] = material.reflectance ?? 0.04;
  data[3] = material.alpha ?? 1;
  const baseColorFactorOffset = spec._offsets.get("baseColorFactor");
  if (baseColorFactorOffset !== void 0) {
    const off = baseColorFactorOffset / 4;
    const factor = material.baseColorFactor;
    data[off] = factor ? factor[0] : 1;
    data[off + 1] = factor ? factor[1] : 1;
    data[off + 2] = factor ? factor[2] : 1;
    data[off + 3] = factor ? factor[3] : 1;
  }
  if (spec._offsets.has("metallicFactor")) {
    const off = spec._offsets.get("metallicFactor") / 4;
    data[off] = material.metallicFactor ?? 1;
    data[off + 1] = material.roughnessFactor ?? 1;
    data[off + 2] = material.normalTextureScale ?? 1;
    data[off + 3] = material.usePhysicalLightFalloff === false ? 0 : 1;
  }
  for (const ext of _getPbrExts().values()) {
    if (ext.writeUbo) {
      ext.writeUbo(data, material, spec._offsets);
    }
  }
}
var _pbrTaskExtensionResolver, shadowReceiverKey, LAZY_CAP_GAMMA, ALL_LAZY_CAPS, peekFeatures;
var init_pbr_renderable = __esm({
  "src/material/pbr/pbr-renderable.ts"() {
    "use strict";
    init_typed_arrays();
    init_collect_pbr_bound_textures();
    init_pbr_binding_decorator();
    init_texture_acquire();
    init_texture_release();
    init_uniform_buffer();
    init_pbr_pipeline();
    init_pbr_flags();
    init_pbr_compose();
    init_tone_mapping();
    init_mesh_light_selection();
    init_mesh_features();
    init_pack_mat4_into_f32();
    _pbrTaskExtensionResolver = null;
    shadowReceiverKey = null;
    LAZY_CAP_GAMMA = 1;
    ALL_LAZY_CAPS = LAZY_CAP_GAMMA | PBR_LAZY_TANGENT_NORMAL | PBR_LAZY_COTANGENT_NORMAL | PBR_LAZY_SPEC_GLOSS;
    peekFeatures = (mat) => mat._renderFeatures ?? _computePbrMaterialFeatures(mat);
  }
});

// zz-entry.ts
init_engine();

// src/engine/engine-dispose.ts
init_engine();
init_gpu_resource_retirement();
function disposeEngine(engine) {
  disposeGpuResourceRetirements(engine);
  stopEngine(engine);
  const surfaces = engine._surfaces;
  for (const surface of surfaces) {
    surface._renderingContexts.length = 0;
    surface._ro?.disconnect();
    surface._context.unconfigure();
  }
  surfaces.length = 0;
  try {
    engine._disposeManagedResources?.();
    engine._disposeStorageBuffers?.();
  } finally {
    engine._device.destroy();
  }
}

// zz-entry.ts
init_render_target();

// src/scene/scene-core.ts
init_engine();

// src/resource/ref-count.ts
function release(resource) {
  const count = resource._refCount;
  if (count === void 0 || count <= 1) {
    return true;
  }
  resource._refCount = count - 1;
  return false;
}

// src/scene/scene-material-swap.ts
init_gpu_resource_retirement();
function processMaterialSwaps(scene) {
  const q = scene._materialSwapQueue;
  if (!q[0] || scene._runtimeBuilds?.w) {
    return;
  }
  let changed;
  let pending;
  let firstBuilds;
  const renderables = scene._renderables;
  for (const mesh of q) {
    const mat = mesh.material;
    if (!mat) {
      continue;
    }
    const runtimeBuild = mesh._runtimeThinBuild;
    if (runtimeBuild) {
      pending = scene._swapDrain = runtimeBuild(scene, mesh, pending);
      continue;
    }
    const group = scene._groups.get(mat._buildGroup);
    const rebuild = group?.r;
    if (!rebuild || group._w?.(mesh)) {
      (firstBuilds ??= []).push([mesh, mat, mesh._renderableGen]);
      continue;
    }
    const old = scene._meshDisposables.get(mesh);
    if (old) {
      scene._meshDisposables.delete(mesh);
      retireGpuResources(scene.surface.engine, () => old.forEach((fn) => fn()));
    }
    const o = group.o;
    let dead;
    for (let i = renderables.length; i--; ) {
      if (renderables[i].mesh === mesh) {
        dead = renderables.splice(i, 1)[0];
      }
    }
    mesh._renderableGen = -~mesh._renderableGen;
    const built = rebuild(scene, mesh);
    if (o) {
      const oi = o.indexOf(dead);
      oi < 0 ? o.push(built) : o[oi] = built;
    }
    changed = renderables.push(built);
  }
  if (changed) {
    renderables.sort((a, b) => a.order - b.order);
    scene._renderableVersion++;
    scene._materialEpoch++;
  }
  q.length = 0;
  if (!firstBuilds) {
    return pending;
  }
  const builds = firstBuilds;
  return scene._swapDrain = Promise.resolve().then(() => (init_scene_runtime_mesh_build(), scene_runtime_mesh_build_exports)).then(
    ({ C: C2 }) => C2(scene, builds, pending),
    // The chunk itself failed to load. Route it the same way a build failure goes — the whole point of
    // this path is that a mesh must never disappear silently — while one of the requests is still live.
    (error) => {
      if (builds.some(([mesh, material, generation]) => _isRuntimeBuildLive(scene, mesh, material, generation))) {
        _reportRuntimeBuildError(scene, error);
      }
    }
  );
}
function _isRuntimeBuildLive(scene, mesh, material, generation) {
  return !scene._z && scene.meshes.includes(mesh) && mesh._renderableGen === generation && mesh.material === material;
}
function _reportRuntimeBuildError(scene, error) {
  if (scene._runtimeBuilds) {
    scene._runtimeBuilds._x(error);
    return;
  }
  const callbacks = scene._beforeRender;
  const raise = () => {
    callbacks.splice(callbacks.indexOf(raise), 1);
    throw error;
  };
  callbacks.push(raise);
}

// src/mesh/thin-instance.ts
function _detachThinInstanceLodMesh(mesh) {
  const ti = mesh.thinInstances;
  if (!ti) {
    return;
  }
  const source = ti._lodSource;
  const sourceTi = source?.thinInstances;
  if (source && sourceTi?._lodPartner === mesh) {
    sourceTi._lodPartner = null;
    sourceTi._lodDistance = void 0;
    sourceTi._lodBand = void 0;
    sourceTi._lodBuckets = null;
    source._clone = void 0;
  }
  if (ti._lodSource) {
    releaseLodConsumer(ti);
  }
  const partner = ti._lodPartner;
  const partnerTi = partner?.thinInstances;
  ti._lodPartner = null;
  ti._lodDistance = void 0;
  ti._lodBand = void 0;
  ti._lodBuckets = null;
  mesh._clone = void 0;
  if (partner && partnerTi?._lodSource === mesh) {
    partner._clone = void 0;
    releaseLodConsumer(partnerTi);
  }
}
function releaseLodConsumer(lodTi) {
  lodTi._lodSource = null;
  lodTi._lodBuckets = null;
  if (lodTi._lodAutoCull) {
    lodTi._lodAutoCull = false;
    lodTi._gpuCullingEnabled = false;
    lodTi._gpuVersion = -1;
    lodTi._colorGpuVersion = -1;
  }
}

// src/mesh/mesh-dispose.ts
var _borrowAwareDisposer = null;
var _retirementObserver = null;
function disposeVertexBuffers(gpu) {
  gpu.positionBuffer.destroy();
  gpu.normalBuffer.destroy();
  gpu.uvBuffer.destroy();
  gpu.tangentBuffer?.destroy();
  gpu.uv2Buffer?.destroy();
  gpu.colorBuffer?.destroy();
}
function disposeMeshGpu(mesh) {
  if (mesh._disposed) {
    return;
  }
  mesh._disposed = true;
  _retirementObserver?.(mesh);
  const g = mesh._gpu;
  if (release(g)) {
    if (_borrowAwareDisposer) {
      _borrowAwareDisposer(g, disposeVertexBuffers);
    } else {
      disposeVertexBuffers(g);
      g.indexBuffer.destroy();
    }
    g._shaderColorFallback?.destroy();
  }
  const ti = mesh.thinInstances;
  if (ti && release(ti)) {
    _detachThinInstanceLodMesh(mesh);
    ti._gpuBuffer?.destroy();
    ti._colorGpuBuffer?.destroy();
    ti._drawArgsBuffer?.destroy();
  }
  const sk = mesh.skeleton;
  if (sk && release(sk)) {
    sk._disposed = true;
    sk.boneTexture.destroy();
    if (release(sk._skinBuffers)) {
      sk.jointsBuffer.destroy();
      sk.weightsBuffer.destroy();
      sk.joints1Buffer?.destroy();
      sk.weights1Buffer?.destroy();
    }
  }
  const vat = mesh.vat;
  if (vat && release(vat)) {
    vat.settingsBuffer.destroy();
    vat.instanceTexture?.destroy();
    if (release(vat._textureResource)) {
      vat._textureResource.texture.destroy();
    }
    if (release(vat._skinBuffers)) {
      vat.jointsBuffer.destroy();
      vat.weightsBuffer.destroy();
      vat.joints1Buffer?.destroy();
      vat.weights1Buffer?.destroy();
    }
  }
  const mt = mesh.morphTargets;
  if (mt && release(mt)) {
    mt._disposed = true;
    mt.deltasBuffer.destroy();
    mt.weightsBuffer.destroy();
  }
}

// src/scene/mesh-scene-registry.ts
var _meshScenes = null;
var _materialValidator = null;
function enqueueMaterialSwap(scene, mesh) {
  if (scene._materialSwapQueue.includes(mesh)) {
    return;
  }
  scene._materialSwapQueue.push(mesh);
}
function installMaterialSetter(mesh) {
  let _mat = mesh.material;
  Object.defineProperty(mesh, "material", {
    get() {
      return _mat;
    },
    set(v) {
      if (v !== _mat) {
        _materialValidator?.(mesh, v);
        _mat = v;
        const scenes = _meshScenes?.get(mesh);
        if (scenes) {
          for (const scene of scenes) {
            enqueueMaterialSwap(scene, mesh);
            scene._meshMaterialChange?.(mesh, v);
          }
        }
      }
    },
    configurable: true,
    enumerable: true
  });
}
function registerMeshScene(scene, mesh) {
  if (mesh._disposed) {
    throw new Error(`Mesh "${mesh.name}" cannot be added: it was disposed when it left its last scene. Create a new mesh instead.`);
  }
  _materialValidator?.(mesh, mesh.material);
  const map = _meshScenes ??= /* @__PURE__ */ new WeakMap();
  let scenes = map.get(mesh);
  if (!scenes) {
    map.set(mesh, scenes = /* @__PURE__ */ new Set());
    installMaterialSetter(mesh);
  }
  scenes.add(scene);
}
function unregisterMeshScene(scene, mesh) {
  const scenes = _meshScenes?.get(mesh);
  if (!scenes) {
    return true;
  }
  scenes.delete(scene);
  return scenes.size === 0;
}

// src/scene/scene-core.ts
init_scene_material_group();

// src/animation/animation-tick.ts
var _tickAnimationImpl = null;
function tickAnimation(group, deltaMs, engine) {
  _tickAnimationImpl?.(group, deltaMs, engine);
}

// src/frame-graph/frame-graph.ts
function createFrameGraph(_engine) {
  const fg = {
    _tasks: [],
    _currentProcessedTask: null,
    build() {
      for (let i = 0; i < fg._tasks.length; i++) {
        recordTask(fg, fg._tasks[i]);
      }
      for (const task of fg._tasks) {
        for (const pass of task._passes) {
          pass._initialize();
        }
      }
    },
    execute() {
      let drawCalls = 0;
      for (const task of fg._tasks) {
        if (task.executionEnabled === false) {
          continue;
        }
        if (task.execute) {
          drawCalls += task.execute();
        } else {
          for (const pass of task._passes) {
            drawCalls += pass._execute();
          }
        }
      }
      return drawCalls;
    },
    dispose() {
      for (const task of fg._tasks) {
        task.dispose();
      }
      fg._tasks.length = 0;
      fg._currentProcessedTask = null;
    }
  };
  return fg;
}
function recordTask(fg, task) {
  task._passes.length = 0;
  fg._currentProcessedTask = task;
  try {
    task.record();
  } finally {
    fg._currentProcessedTask = null;
  }
}
function _appendTask(fg, task) {
  fg._tasks.push(task);
}

// src/frame-graph/render-task-base.ts
init_typed_arrays();
init_engine();
init_gpu_resource_retirement();
init_render_target();
init_camera();
init_scene_helpers();

// src/frame-graph/scene-uniforms-pack.ts
init_camera();
init_pack_mat4_into_f32();
function _packSceneUniforms(data, eng, scene, camera, aspect) {
  data.fill(0);
  const viewProj = getViewProjectionMatrix(camera, aspect);
  const viewMat = getViewMatrix(camera);
  const wm = camera.worldMatrix;
  packMat4IntoF32(data, viewProj, 0);
  packMat4IntoF32(data, viewMat, 16);
  if (eng.useFloatingOrigin) {
    data[32] = 0;
    data[33] = 0;
    data[34] = 0;
  } else {
    data[32] = wm[12];
    data[33] = wm[13];
    data[34] = wm[14];
  }
  data[87] = eng.canvas.width;
  const img = scene.imageProcessing;
  data[76] = img.exposure;
  data[77] = img.contrast;
  data[78] = scene._envTextures?.lodGenerationScale ?? 0.8;
  data[79] = +img.toneMappingEnabled;
  data[37] = eng.canvas.height;
}

// src/frame-graph/render-task-base.ts
init_empty_uniform_buffer();
init_scene_uniforms_size();

// src/render/scene-lights-ubo.ts
init_typed_arrays();
init_types();
init_uniform_buffer();
var _countU32 = /* @__PURE__ */ new U32(1);
var _countF32 = /* @__PURE__ */ new F32(_countU32.buffer);
function getLightsUboSize() {
  return 16 + MAX_LIGHTS * LIGHT_ENTRY_FLOATS * 4;
}
function fillLightsData(data, lights) {
  data.fill(0);
  let count = 0;
  const headerFloats = 4;
  for (const light of lights) {
    if (count >= MAX_LIGHTS) {
      break;
    }
    if (!light._writeLightUbo) {
      continue;
    }
    light._writeLightUbo(data, headerFloats + count * LIGHT_ENTRY_FLOATS);
    count++;
  }
  _countU32[0] = count;
  data[0] = _countF32[0];
}
function ensureSceneLightState(engine, scene) {
  let state = scene._lightGpuState;
  const byteSize = getLightsUboSize();
  if (state && state._byteSize === byteSize) {
    return state;
  }
  const registerDisposer = !state;
  state?._buffer.destroy();
  const scratch = new F32(byteSize / 4);
  fillLightsData(scratch, scene.lights);
  engine._applyLightFoOffset?.(scratch, scene);
  state = {
    _buffer: createUniformBuffer(engine, scratch),
    _scratch: scratch,
    _next: new F32(byteSize / 4),
    _byteSize: byteSize
  };
  scene._lightGpuState = state;
  if (registerDisposer) {
    scene._disposables.push(() => {
      scene._lightGpuState?._buffer.destroy();
      scene._lightGpuState = void 0;
    });
  }
  return state;
}
function refreshSceneLightsUBO(engine, scene) {
  const state = ensureSceneLightState(engine, scene);
  const next = state._next;
  const current = state._scratch;
  fillLightsData(next, scene.lights);
  engine._applyLightFoOffset?.(next, scene);
  for (let i = 0; i < next.length; i++) {
    if (next[i] !== current[i]) {
      engine._device.queue.writeBuffer(state._buffer, 0, next);
      state._scratch = next;
      state._next = current;
      break;
    }
  }
  return state._buffer;
}

// src/render/draw-binding-lifecycle.ts
var drawBindingLifecycle = null;

// src/frame-graph/render-task-base.ts
function createBindingGeneration(renderables, version) {
  return {
    _renderables: renderables,
    _opaqueBindings: [],
    _directBindings: [],
    _transparentBindings: [],
    _ob: [],
    _lastVersion: version
  };
}
function _createAutomaticRenderTask(config, engine, scene) {
  config.clr ??= true;
  const desc = config.rt._descriptor;
  const depthDesc = config.depth?._descriptor;
  const targetSignature = {
    _colorFormat: desc.format,
    _depthStencilFormat: depthDesc?.dFormat ?? desc.dFormat,
    _depthCompare: desc.depthCompare ?? depthDesc?.depthCompare,
    _sampleCount: desc.samples
  };
  const colorAttachment = { loadOp: "clear", storeOp: "store" };
  const updateContext = { targetWidth: 0, targetHeight: 0 };
  const task = {
    ...createBindingGeneration([], -1),
    name: config.name,
    config,
    _config: config,
    _ownsTargets: !config.sharedRt,
    engine,
    scene,
    _passes: [],
    _renderPassDescriptor: { colorAttachments: [colorAttachment] },
    _colorAttachment: colorAttachment,
    _sceneUBO: createEmptyUniformBuffer(engine, SCENE_UBO_BYTES),
    _suData: new F32(SCENE_UBO_BYTES / 4),
    _sceneUboCacheKey: [],
    _targetSignature: targetSignature,
    _updateContext: updateContext,
    record() {
      if (task._disposed) {
        throw new Error("RenderTask has been disposed.");
      }
      if (task._recordExplicit) {
        task._recordExplicit(task, true);
      } else {
        _buildBindings(task, config.autoMirror !== false ? scene._renderables.slice() : task._renderables, true);
      }
    },
    execute() {
      return executePass(task, engine, targetSignature);
    },
    dispose() {
      if (task._disposed) {
        return;
      }
      task._disposed = true;
      if (drawBindingLifecycle) {
        drawBindingLifecycle._retire([task._opaqueBindings, task._directBindings, task._transparentBindings]);
      }
      const pending = task._pendingMeshes;
      if (pending) {
        pending.length = 0;
      }
      for (const renderable of task._renderables) {
        task._retireRenderable?.(task.engine, renderable);
      }
      task._passes.length = task._opaqueBindings.length = task._directBindings.length = 0;
      task._transparentBindings.length = task._renderables.length = task._ob.length = 0;
      if (task._ownsTargets) {
        disposeRenderTarget(config.rt);
        disposeRenderTarget(config.rst);
      }
      if (!config.depth?._eager) {
        disposeRenderTarget(config.depth);
      }
      const buffer = task._sceneUBO;
      retireGpuResources(task.engine, () => buffer.destroy());
      task._batchState?._release(task.engine);
      task._batchState = void 0;
    }
  };
  return task;
}
function compareTransparentBindings(a, b) {
  return b._sortDistance - a._sortDistance || compareBindingOrder(a, b);
}
function compareBindingOrder(a, b) {
  return a.renderable.order - b.renderable.order;
}
function sortTransparentBindings(task, camera) {
  const arr = task._transparentBindings;
  if (arr.length <= 1 || !camera) {
    return;
  }
  const v = getViewMatrix(camera);
  for (const b of arr) {
    const renderable = b.renderable;
    const wc = renderable._worldCenter;
    b._sortDistance = wc ? wc[0] * v[2] + wc[1] * v[6] + wc[2] * v[10] + v[14] : renderable._sortDistance ?? 0;
  }
  arr.sort(compareTransparentBindings);
}
function _buildBindings(task, renderables = task._renderables, record = false, publish = true, retainedOnFailure) {
  const config = task._config;
  const rt = config.rt;
  const previousBatchState = task._batchState;
  const generation = createBindingGeneration(renderables, task.scene._renderableVersion);
  if (record) {
    const buildTarget = (target, always) => {
      if (target && (always || task._ownsTargets || target._eager)) {
        buildRenderTarget(target, task.engine);
      }
    };
    buildTarget(rt);
    if (rt._descriptor.samples > 1) {
      buildTarget(config.rst);
    }
    buildTarget(config.depth, true);
  }
  const { _opaqueBindings: opaque, _directBindings: direct, _transparentBindings: transparent } = generation;
  try {
    for (const renderable of renderables) {
      const binding = renderable.bind(task.engine, task._targetSignature);
      generation._batchState = task._targetSignature._collectBatches?.(generation._batchState, binding);
      if (renderable.isTransparent || renderable._transmissive) {
        transparent.push(binding);
      } else if (renderable._direct) {
        direct.push(binding);
      } else {
        opaque.push(binding);
      }
    }
    opaque.sort(compareBindingOrder);
    direct.sort(compareBindingOrder);
    if (record) {
      refreshTaskSceneBindGroup(task, task.engine, false);
    }
  } catch (error) {
    if (drawBindingLifecycle) {
      drawBindingLifecycle._retire(
        [generation._opaqueBindings, generation._directBindings, generation._transparentBindings],
        [task._opaqueBindings, task._directBindings, task._transparentBindings]
      );
    }
    generation._batchState?._release(void 0, retainedOnFailure ?? [previousBatchState]);
    throw error;
  }
  if (record) {
    buildRenderPassDescriptor(task, rt);
    const dimensions = config.depth ?? rt;
    task._updateContext.targetWidth = dimensions._width;
    task._updateContext.targetHeight = dimensions._height;
  }
  if (publish) {
    if (drawBindingLifecycle) {
      drawBindingLifecycle._retire([task._opaqueBindings, task._directBindings, task._transparentBindings], [opaque, direct, transparent]);
    }
    Object.assign(task, generation);
    previousBatchState?._release(task.engine, [generation._batchState]);
  }
  return generation;
}
function buildRenderPassDescriptor(task, rt) {
  const config = task._config;
  const att = task._colorAttachment;
  att.view = rt._colorView;
  task._renderPassDescriptor.colorAttachments = rt._descriptor.format ? [att] : [];
  const depthSrc = config.depth ?? rt;
  const depthView = depthSrc._depthView;
  let depthAttachment;
  if (depthView) {
    const dd = depthSrc._descriptor;
    const loadOp = (config.depth ? depthSrc._eager : config.depthClear === false) ? "load" : "clear";
    depthAttachment = {
      view: depthView,
      depthClearValue: dd.depthClearValue ?? 0,
      depthLoadOp: loadOp,
      depthStoreOp: "store"
    };
    if (dd.dFormat?.includes("stencil")) {
      depthAttachment.stencilClearValue = 0;
      depthAttachment.stencilLoadOp = loadOp;
      depthAttachment.stencilStoreOp = "store";
    }
  }
  task._renderPassDescriptor.depthStencilAttachment = depthAttachment;
}
function prepareRenderTaskPass(task, eng, targetSignature) {
  const sc = task.scene;
  if (task._config.autoMirror !== false && task._lastVersion !== sc._renderableVersion) {
    _buildBindings(task, sc._renderables.slice());
  }
  refreshTaskSceneBindGroup(task, eng);
  const context = task._updateContext;
  const camera = task._config.cam ?? sc.camera;
  if (targetSignature._colorFormat) {
    if (!task._config._skipClusteredLights) {
      sc._clusteredLightUpdater?.(camera, context.targetWidth, context.targetHeight);
    }
    refreshSceneLightsUBO(eng, sc);
  }
  _writePassSceneUBO(task, eng, sc, camera);
  context._camera = camera;
  task._batchState?._reset();
  updateBindings(task._opaqueBindings, context);
  updateBindings(task._directBindings, context);
  updateBindings(task._transparentBindings, context);
  task._batchState?._flush(eng);
  sortTransparentBindings(task, camera);
}
function executePass(task, eng, targetSignature) {
  if (task.enabled === false) {
    return 0;
  }
  const sc = task.scene;
  prepareRenderTaskPass(task, eng, targetSignature);
  const att = task._colorAttachment;
  const cfg = task._config;
  if (cfg.rt._colorView) {
    att.view = cfg.rt._colorView;
    att.resolveTarget = cfg.rst?._colorView ?? void 0;
    att.clearValue = cfg.clrColor ?? sc.clearColor;
    att.loadOp = cfg.clr ? "clear" : "load";
  }
  if (task._executeWithTransmission) {
    return task._executeWithTransmission(targetSignature._sampleCount);
  }
  const pass = eng._currentEncoder.beginRenderPass(task._renderPassDescriptor);
  const draws = drawTaskOpaque(task, pass) + drawList(pass, task._transparentBindings, eng, true);
  pass.end();
  return draws;
}
function setTaskPassState(task, pass) {
  const cfg = task._config;
  const rt = cfg.rt;
  _applyCameraViewport(pass, cfg.cam ?? task.scene.camera, rt._width, rt._height);
  pass.setBindGroup(0, task._sceneBG);
}
function drawTaskOpaque(task, pass) {
  const eng = task.engine;
  const rt = task._config.rt;
  const opaqueBindings = task._opaqueBindings;
  const opaqueBundles = task._ob;
  const sceneBG = task._sceneBG;
  setTaskPassState(task, pass);
  if (task._lastVis !== _vis || !opaqueBundles.length) {
    const desc = rt._descriptor;
    const be = eng._device.createRenderBundleEncoder({
      colorFormats: desc.format ? [desc.format] : [],
      // Use the task's target signature, not the RT descriptor: a depth
      // override (config.depth) supplies the depth format externally, so
      // the cached opaque pipelines are built with it while the colour RT
      // carries no depthStencilFormat of its own. The bundle encoder's
      // attachment state must match those pipelines exactly.
      depthStencilFormat: task._targetSignature._depthStencilFormat,
      sampleCount: desc.samples
    });
    be.setBindGroup(0, sceneBG);
    drawList(be, opaqueBindings, eng);
    opaqueBundles[0] = be.finish();
    task._lastVis = _vis;
  }
  pass.executeBundles(opaqueBundles);
  pass.setBindGroup(0, sceneBG);
  return opaqueBindings.length + drawList(pass, task._directBindings, eng);
}
function refreshTaskSceneBindGroup(task, eng, invalidateBundles = true) {
  const lightsUBO = ensureSceneLightState(eng, task.scene)._buffer;
  if (lightsUBO === task._lightsUBO) {
    return;
  }
  const sceneBG = eng._device.createBindGroup({
    layout: getSceneBindGroupLayout(eng),
    entries: [
      { binding: 0, resource: { buffer: task._sceneUBO } },
      { binding: 1, resource: { buffer: lightsUBO } }
    ]
  });
  task._lightsUBO = lightsUBO;
  task._sceneBG = sceneBG;
  if (invalidateBundles) {
    task._ob = [];
  }
}
function _writePassSceneUBO(task, eng, scene, camera) {
  if (!camera) {
    return;
  }
  const v = camera.viewport;
  const rt = task._config.rt;
  const aspect = (task._config.cs ? eng.canvas.width / eng.canvas.height : rt._width / rt._height) * (v ? v.width / v.height : 1);
  if (drawBindingLifecycle) {
    drawBindingLifecycle._setProjectionAspect(task._updateContext, aspect);
  }
  const fog = scene.fog;
  const img = scene.imageProcessing;
  const wv = _cameraChangeKey(camera);
  const envTextures = scene._envTextures;
  const s = task._sceneUboCacheKey;
  if (s[0] === camera && s[1] === fog && s[2] === wv && s[3] === aspect && s[4] === img.exposure && s[5] === img.contrast && s[6] === envTextures) {
    return;
  }
  s[0] = camera;
  s[1] = fog;
  s[2] = wv;
  s[3] = aspect;
  s[4] = img.exposure;
  s[5] = img.contrast;
  s[6] = envTextures;
  const data = task._suData;
  _packSceneUniforms(data, eng, scene, camera, aspect);
  const contribs = scene._sceneUboContributors;
  if (contribs) {
    for (const contributor of contribs) {
      contributor(data, scene);
    }
  }
  eng._device.queue.writeBuffer(task._sceneUBO, 0, data);
}
function updateBindings(list, context) {
  for (const binding of list) {
    binding.update?.(context);
  }
}
function drawList(enc, list, engine, transparent) {
  let lp = null;
  let draws = 0;
  for (const b of list) {
    const mesh = b.renderable.mesh;
    if (mesh && (mesh.visible === false || transparent && mesh._skipColorDraw)) {
      continue;
    }
    if (b.pipeline !== lp) {
      enc.setPipeline(b.pipeline);
      lp = b.pipeline;
    }
    draws += b.draw(enc, engine);
  }
  return draws;
}

// src/scene/scene-core.ts
init_render_target();
var _lateCleanup = null;
var _sceneChangeHook;
var _sceneDisposeHook;
function syncCameraFloatingOrigin(scene, fo) {
  const cam = scene.camera;
  if (cam && !cam._useFloatingOrigin !== !fo) {
    cam._useFloatingOrigin = fo;
    cam._viewVer = -1;
    cam._projFov = void 0;
  }
}
function createSceneContext(surface, options) {
  const eng = surface.engine;
  const ctxLocal = {
    _kind: "scene",
    surface,
    clearColor: { r: 0.2, g: 0.2, b: 0.3, a: 1 },
    camera: null,
    lights: [],
    meshes: [],
    animationGroups: [],
    fog: null,
    clipPlane: null,
    shadowGenerators: [],
    imageProcessing: { exposure: 1, contrast: 1, toneMappingEnabled: false },
    _renderables: [],
    _prePasses: [],
    _pickSources: [],
    _uniformUpdaters: [],
    fixedDeltaMs: 0,
    _beforeRender: [],
    _deferredBuilders: [],
    _groups: /* @__PURE__ */ new Map(),
    _disposables: [],
    _meshDisposables: /* @__PURE__ */ new Map(),
    _materialSwapQueue: [],
    _renderableVersion: 0,
    _materialEpoch: 0,
    _built: false,
    _drawCallsPre: 0,
    _update() {
      const d = ctx.fixedDeltaMs > 0 ? ctx.fixedDeltaMs : eng._currentDelta;
      const encoder = eng._currentEncoder;
      let draws = 0;
      syncCameraFloatingOrigin(ctx, eng.useFloatingOrigin);
      for (const cb of ctx._beforeRender) {
        cb(d);
      }
      syncCameraFloatingOrigin(ctx, eng.useFloatingOrigin);
      if (ctx._materialSwapQueue.length) {
        void processMaterialSwaps(ctx);
      }
      for (const pp of ctx._prePasses) {
        draws += pp.execute(encoder, eng);
      }
      for (const u of ctx._uniformUpdaters) {
        u.update(eng);
      }
      ctx._drawCallsPre = draws;
    },
    _record() {
      return ctx._frameGraph.execute();
    },
    _resize() {
      ctx._frameGraph.build();
    }
  };
  const ctx = ctxLocal;
  const fg = createFrameGraph(eng);
  ctx._frameGraph = fg;
  if (options?.defaultRenderTask !== false) {
    const msaa = surface.msaaSamples > 1;
    const rt = msaa ? _createDirectRenderTarget({ lbl: "scene-color", format: surface.format, dFormat: "depth24plus-stencil8", samples: surface.msaaSamples, size: surface }) : surface.scRT;
    const depth = msaa ? void 0 : _createDirectRenderTarget({ lbl: "scene-depth", dFormat: "depth24plus-stencil8", samples: 1, size: surface });
    const task = _createAutomaticRenderTask({ name: "scene", rt, rst: msaa ? surface.scRT : void 0, depth }, eng, ctx);
    Object.assign(ctx, { defaultRenderTask: task });
    _appendTask(fg, task);
  }
  ctx._disposables.push(() => fg.dispose());
  return ctx;
}
function _notifySceneChange(scene, entity, type) {
  _sceneChangeHook?.record(scene, entity, type);
}
function addToScene(scene, entity) {
  if (_sceneChangeHook && scene._sceneChanges && scene._sceneChanges.depth === 0) {
    _sceneChangeHook.run(scene, () => addToScene(scene, entity));
    return;
  }
  const ctx = scene;
  if ("entities" in entity) {
    const result = entity;
    for (const e of result.entities) {
      addToScene(scene, e);
    }
    if (result.clearColor) {
      ctx.clearColor = result.clearColor;
    }
    if (result.camera && !ctx.camera) {
      ctx.camera = result.camera;
    }
    if (result.animationGroups?.length) {
      const engine = ctx.surface.engine;
      const groups = result.animationGroups;
      ctx.animationGroups.push(...groups);
      const hook = (deltaMs) => {
        for (const g of groups) {
          tickAnimation(g, deltaMs, engine);
        }
      };
      result._beforeRenderHook = hook;
      ctx._beforeRender.push(hook);
    }
    result._sceneSetup?.(ctx, result);
    _notifySceneChange(ctx, entity, "added");
    return;
  }
  if ("_gpu" in entity && "material" in entity) {
    const mesh = entity;
    registerMeshScene(ctx, mesh);
    ctx.meshes.push(mesh);
    joinMaterialGroup(ctx, mesh);
    ctx._meshMaterialChange?.(mesh, mesh.material);
  } else if ("lightType" in entity) {
    ctx.lights.push(entity);
  } else if ("fov" in entity) {
    ctx.camera = entity;
  }
  _notifySceneChange(ctx, entity, "added");
  const kids = entity.children;
  if (kids?.length) {
    for (const child of kids) {
      child.parent = entity;
      addToScene(scene, child);
    }
  }
}
function joinMaterialGroup(ctx, mesh) {
  const build = mesh.material?._buildGroup;
  if (!build) {
    return;
  }
  const group = getMaterialGroup(ctx, build);
  group.push(mesh);
  if (ctx._built || group.r) {
    enqueueMaterialSwap(ctx, mesh);
  }
}
function disposeScene(scene) {
  const ctx = scene;
  if (ctx._z) {
    return;
  }
  ctx._z = true;
  ctx._earlyDispose?.();
  const lateCleanup = _lateCleanup ??= /* @__PURE__ */ new WeakMap();
  lateCleanup.set(ctx, () => 1);
  unregisterRenderingContext(ctx.surface, ctx);
  const cleanup = () => {
    lateCleanup.set(ctx, () => {
      for (const fns of ctx._meshDisposables.values()) {
        fns.forEach((dispose) => dispose());
      }
      ctx._meshDisposables.clear();
      ctx._disposables.splice(0).forEach((dispose) => dispose());
      ctx._renderables.length = ctx._uniformUpdaters.length = 0;
      return 1;
    });
    ctx._disposables.splice(0).forEach((fn) => fn());
    for (const fns of ctx._meshDisposables.values()) {
      for (const fn of fns) {
        fn();
      }
    }
    ctx._meshDisposables.clear();
    for (const mesh of ctx.meshes) {
      if (unregisterMeshScene(ctx, mesh)) {
        disposeMeshGpu(mesh);
      }
    }
    ctx._groups.clear();
    ctx.meshes.length = 0;
    ctx._renderables.length = 0;
    ctx._prePasses.length = 0;
    ctx._pickSources.length = 0;
    ctx._uniformUpdaters.length = 0;
    ctx._beforeRender.length = 0;
    ctx._deferredBuilders.length = 0;
    ctx._disposables.length = 0;
    ctx._materialSwapQueue.length = 0;
    ctx.lights.length = 0;
    ctx.animationGroups.length = 0;
    ctx.shadowGenerators.length = 0;
    ctx.camera = null;
  };
  _sceneChangeHook?.dispose(ctx);
  if (_sceneDisposeHook) {
    _sceneDisposeHook(ctx, cleanup);
  } else {
    cleanup();
  }
}
async function buildScene(scene) {
  for (const light of scene.lights) {
    light._validateLighting?.(scene._lighting);
  }
  const ctx = scene;
  if (!ctx._built && ctx._materialSwapQueue.splice(0)[0]) {
    ctx._groups.forEach((group) => group.length = 0);
    ctx.meshes.forEach((mesh) => joinMaterialGroup(ctx, mesh));
  }
  do {
    while (ctx._deferredBuilders.length) {
      const builders = ctx._deferredBuilders.splice(0);
      await Promise.all(builders.map((b) => b()));
    }
    await processMaterialSwaps(ctx);
  } while (ctx._deferredBuilders.length);
  _lateCleanup?.get(ctx)?.() || (ctx._runtimeBuilds?._e(), ctx._renderableVersion++, ctx._built = true);
  await ctx._rebuildHook?.(ctx);
}
var _prepareShaderPipelines = null;
var _overlaySceneRegistered;
async function registerSceneWithShadowSupport(scene) {
  const ctx = scene;
  const surface = ctx.surface;
  if (isRenderingContextRegistered(surface, ctx)) {
    return;
  }
  await buildScene(scene);
  ctx._renderables.sort(byOrder3);
  await ensureShadowTask(surface.engine, ctx);
  await Promise.all(ctx._frameGraph._tasks.map((task) => task._preload?.()));
  if (_prepareShaderPipelines) {
    await _prepareShaderPipelines(ctx);
  }
  ctx._frameGraph.build();
  _lateCleanup?.get(ctx)?.() || registerRenderingContext(surface, ctx) && _overlaySceneRegistered?.(ctx);
}
var byOrder3 = (a, b) => a.order - b.order;
async function ensureShadowTask(engine, scene) {
  if (scene._frameGraph._tasks.some((task) => task.name === "shadow")) {
    return;
  }
  const { createShadowTask: createShadowTask2 } = await Promise.resolve().then(() => (init_shadow_task(), shadow_task_exports));
  scene._frameGraph._tasks.unshift(createShadowTask2(engine, scene));
}

// src/scene/scene-ubo-extras.ts
function writeFogUbo(data, scene) {
  const fog = scene.fog;
  if (fog) {
    data[80] = fog.mode;
    data[81] = fog.start;
    data[82] = fog.end;
    data[83] = fog.density;
    data[84] = fog.color[0];
    data[85] = fog.color[1];
    data[86] = fog.color[2];
  }
}
function _registerSceneUboContributor(scene, contributor) {
  const list = scene._sceneUboContributors ??= [];
  if (!list.includes(contributor)) {
    list.push(contributor);
  }
}
function setFog(scene, config) {
  scene.fog = config;
  _registerSceneUboContributor(scene, writeFogUbo);
}

// src/mesh/mesh.ts
init_gpu_flags();

// src/resource/mapped-buffer.ts
init_typed_arrays();
init_gpu_flags();
init_buffer_alignment();
function createMappedBuffer(engine, data, usage, label) {
  const buffer = engine._device.createBuffer({
    label,
    size: align(Math.max(data.byteLength, 4), 4),
    usage: usage | BU.COPY_DST,
    mappedAtCreation: true
  });
  new U8(buffer.getMappedRange()).set(new U8(data.buffer, data.byteOffset, data.byteLength));
  buffer.unmap();
  return buffer;
}

// src/math/observable-vec3.ts
var ObservableVec3 = class {
  _x;
  _y;
  _z;
  _onDirty;
  constructor(x, y, z, onDirty) {
    this._x = x;
    this._y = y;
    this._z = z;
    this._onDirty = onDirty;
  }
  get x() {
    return this._x;
  }
  set x(v) {
    if (this._x !== v) {
      this._x = v;
      this._onDirty();
    }
  }
  get y() {
    return this._y;
  }
  set y(v) {
    if (this._y !== v) {
      this._y = v;
      this._onDirty();
    }
  }
  get z() {
    return this._z;
  }
  set z(v) {
    if (this._z !== v) {
      this._z = v;
      this._onDirty();
    }
  }
  /** Bulk set — one dirty notification instead of three. */
  set(x, y, z) {
    this._x = x;
    this._y = y;
    this._z = z;
    this._onDirty();
  }
  /** Copy values from another vector. */
  copyFrom(v) {
    this.set(v.x, v.y, v.z);
  }
  /** Copy into a Float32Array at offset. */
  toArray(out, offset = 0) {
    out[offset] = this._x;
    out[offset + 1] = this._y;
    out[offset + 2] = this._z;
  }
};

// src/math/observable-quat.ts
var ObservableQuat = class {
  _x;
  _y;
  _z;
  _w;
  _onDirty;
  /** Bumped on every value change. Lets derived caches (e.g. the Euler proxy) detect
   *  external quaternion writes and re-sync only when needed. */
  _version = 0;
  constructor(x, y, z, w, onDirty) {
    this._x = x;
    this._y = y;
    this._z = z;
    this._w = w;
    this._onDirty = onDirty;
  }
  /** Monotonic change counter — incremented whenever any component changes. */
  get version() {
    return this._version;
  }
  get x() {
    return this._x;
  }
  set x(v) {
    if (this._x !== v) {
      this._x = v;
      this._version++;
      this._onDirty();
    }
  }
  get y() {
    return this._y;
  }
  set y(v) {
    if (this._y !== v) {
      this._y = v;
      this._version++;
      this._onDirty();
    }
  }
  get z() {
    return this._z;
  }
  set z(v) {
    if (this._z !== v) {
      this._z = v;
      this._version++;
      this._onDirty();
    }
  }
  get w() {
    return this._w;
  }
  set w(v) {
    if (this._w !== v) {
      this._w = v;
      this._version++;
      this._onDirty();
    }
  }
  /** Bulk set — one dirty notification instead of four. */
  set(x, y, z, w) {
    this._x = x;
    this._y = y;
    this._z = z;
    this._w = w;
    this._version++;
    this._onDirty();
  }
  /** Copy values from another quaternion. */
  copyFrom(q) {
    this.set(q.x, q.y, q.z, q.w);
  }
  /** Copy into a Float32Array at offset. */
  toArray(out, offset = 0) {
    out[offset] = this._x;
    out[offset + 1] = this._y;
    out[offset + 2] = this._z;
    out[offset + 3] = this._w;
  }
};

// src/scene/world-matrix-state.ts
init_multiply_mat4_into_buffer();
init_matrix_allocator();

// src/math/compose-mat4-into-buffer.ts
function composeMat4IntoBuffer(dst, off, tx, ty, tz, qx, qy, qz, qw, sx, sy, sz) {
  const xx = qx * qx, yy = qy * qy, zz = qz * qz;
  const xy = qx * qy, xz = qx * qz, yz = qy * qz;
  const wx = qw * qx, wy = qw * qy, wz = qw * qz;
  dst[off] = (1 - 2 * (yy + zz)) * sx;
  dst[off + 1] = 2 * (xy + wz) * sx;
  dst[off + 2] = 2 * (xz - wy) * sx;
  dst[off + 3] = 0;
  dst[off + 4] = 2 * (xy - wz) * sy;
  dst[off + 5] = (1 - 2 * (xx + zz)) * sy;
  dst[off + 6] = 2 * (yz + wx) * sy;
  dst[off + 7] = 0;
  dst[off + 8] = 2 * (xz + wy) * sz;
  dst[off + 9] = 2 * (yz - wx) * sz;
  dst[off + 10] = (1 - 2 * (xx + yy)) * sz;
  dst[off + 11] = 0;
  dst[off + 12] = tx;
  dst[off + 13] = ty;
  dst[off + 14] = tz;
  dst[off + 15] = 1;
}

// src/scene/world-matrix-state.ts
var WM_STATE = /* @__PURE__ */ Symbol("wmState");
function attachWorldMatrixState(host, state) {
  host[WM_STATE] = state;
}
function peekWorldMatrixState(p) {
  if (p === null) {
    return null;
  }
  const s = p[WM_STATE];
  return s ?? null;
}
function composeTrsLocalMatrixIntoBuffer(local, position, rotation, scaling) {
  const isIdentity = position.x === 0 && position.y === 0 && position.z === 0 && rotation.x === 0 && rotation.y === 0 && rotation.z === 0 && rotation.w === 1 && scaling.x === 1 && scaling.y === 1 && scaling.z === 1;
  if (isIdentity) {
    local.fill(0);
    local[0] = local[5] = local[10] = local[15] = 1;
  } else {
    composeMat4IntoBuffer(local, 0, position.x, position.y, position.z, rotation.x, rotation.y, rotation.z, rotation.w, scaling.x, scaling.y, scaling.z);
  }
}
function createWorldMatrixState(getLocalMatrix) {
  let _worldVersion = 0;
  let _lastSeenParentVersion = -1;
  let _cachedLocal = null;
  let _cachedWorld = null;
  const _ownedWorld = allocateMat4();
  let _parent = null;
  let _parentState = null;
  const _children = [];
  function invalidate() {
    _cachedWorld = null;
    _worldVersion++;
    for (const child of _children) {
      child._invalidate();
    }
  }
  function pollForeignParent() {
    const pv = _parent.worldMatrixVersion;
    if (pv !== _lastSeenParentVersion) {
      _lastSeenParentVersion = pv;
      invalidate();
    }
  }
  const state = {
    get parent() {
      return _parent;
    },
    set parent(p) {
      if (p === _parent) {
        return;
      }
      if (_parentState !== null) {
        _parentState._removeChild(state);
      }
      _parent = p;
      _parentState = peekWorldMatrixState(p);
      if (_parentState !== null) {
        _parentState._addChild(state);
      }
      _lastSeenParentVersion = -1;
      invalidate();
    },
    markLocalDirty() {
      _cachedLocal = null;
      invalidate();
    },
    getWorldMatrix() {
      if (_parentState === null && _parent !== null) {
        pollForeignParent();
      }
      if (_cachedWorld !== null) {
        return _cachedWorld;
      }
      const local = _cachedLocal ??= getLocalMatrix();
      if (_parent !== null) {
        const pw = _parent.worldMatrix;
        multiplyMat4IntoBuffer(_ownedWorld, 0, pw, 0, local, 0);
        _cachedWorld = _ownedWorld;
      } else {
        _cachedWorld = local;
      }
      return _cachedWorld;
    },
    getWorldMatrixVersion() {
      if (_parentState === null && _parent !== null) {
        pollForeignParent();
      }
      return _worldVersion;
    },
    _invalidate: invalidate,
    _addChild(child) {
      _children.push(child);
    },
    _removeChild(child) {
      const i = _children.indexOf(child);
      if (i >= 0) {
        _children.splice(i, 1);
      }
    }
  };
  return state;
}

// src/math/quat-euler.ts
function eulerXYZToQuatTuple(rx, ry, rz) {
  const cx = Math.cos(rx * 0.5), sx_ = Math.sin(rx * 0.5);
  const cy = Math.cos(ry * 0.5), sy_ = Math.sin(ry * 0.5);
  const cz = Math.cos(rz * 0.5), sz_ = Math.sin(rz * 0.5);
  return [sx_ * cy * cz + cx * sy_ * sz_, cx * sy_ * cz - sx_ * cy * sz_, cx * cy * sz_ + sx_ * sy_ * cz, cx * cy * cz - sx_ * sy_ * sz_];
}
function quatToEulerXYZTuple(qx, qy, qz, qw) {
  const sinY = 2 * (qx * qz + qw * qy);
  const ry = Math.asin(Math.max(-1, Math.min(1, sinY)));
  const rx = Math.atan2(-(2 * (qy * qz - qw * qx)), 1 - 2 * (qx * qx + qy * qy));
  const rz = Math.atan2(-(2 * (qx * qy - qw * qz)), 1 - 2 * (qy * qy + qz * qz));
  return [rx, ry, rz];
}

// src/scene/scene-node.ts
init_matrix_allocator();
function createEulerProxy(rq) {
  let ex = 0;
  let ey = 0;
  let ez = 0;
  let syncedVersion = -1;
  const sync = () => {
    if (rq.version !== syncedVersion) {
      const e = quatToEulerXYZTuple(rq.x, rq.y, rq.z, rq.w);
      ex = e[0];
      ey = e[1];
      ez = e[2];
      syncedVersion = rq.version;
    }
  };
  const apply = (x, y, z) => {
    ex = x;
    ey = y;
    ez = z;
    const [a, b, c, d] = eulerXYZToQuatTuple(x, y, z);
    rq.set(a, b, c, d);
    syncedVersion = rq.version;
  };
  return {
    get x() {
      sync();
      return ex;
    },
    set x(v) {
      sync();
      apply(v, ey, ez);
    },
    get y() {
      sync();
      return ey;
    },
    set y(v) {
      sync();
      apply(ex, v, ez);
    },
    get z() {
      sync();
      return ez;
    },
    set z(v) {
      sync();
      apply(ex, ey, v);
    },
    set: apply
  };
}
function createSceneNode(name, px, py, pz, qx, qy, qz, qw, sx, sy, sz) {
  return createSceneNodeCore(name, null, px, py, pz, qx, qy, qz, qw, sx, sy, sz);
}
function createSceneNodeCore(name, matrix, px, py, pz, qx, qy, qz, qw, sx, sy, sz) {
  const node = initSceneNodeTransform({ name, children: [] }, px, py, pz, qx, qy, qz, qw, sx, sy, sz);
  if (matrix) {
    node._localMatrix = matrix;
  }
  return node;
}
function initSceneNodeTransform(partialNode, px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0, qw = 1, sx = 1, sy = 1, sz = 1) {
  const wm = createWorldMatrixState(() => {
    const rawMatrix = node._localMatrix;
    if (rawMatrix) {
      return rawMatrix;
    }
    const localMatrix = node._trsMatrix ??= allocateMat4();
    composeTrsLocalMatrixIntoBuffer(localMatrix, position, rq, scaling);
    return localMatrix;
  });
  const onWmDirty = () => {
    if (node._localMatrixLocked) {
      return;
    }
    node._localMatrix = void 0;
    wm.markLocalDirty();
  };
  const position = new ObservableVec3(px, py, pz, onWmDirty);
  const rq = new ObservableQuat(qx, qy, qz, qw, onWmDirty);
  const rotation = createEulerProxy(rq);
  const scaling = new ObservableVec3(sx, sy, sz, onWmDirty);
  const node = {
    ...partialNode,
    position,
    rotationQuaternion: rq,
    rotation,
    scaling,
    get parent() {
      return wm.parent;
    },
    set parent(v) {
      wm.parent = v;
    },
    get worldMatrix() {
      return wm.getWorldMatrix();
    },
    get worldMatrixVersion() {
      return wm.getWorldMatrixVersion();
    }
  };
  attachWorldMatrixState(node, wm);
  return node;
}

// src/mesh/mesh.ts
function initMeshTransform(partialMesh, px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const [iqx, iqy, iqz, iqw] = eulerXYZToQuatTuple(rx, ry, rz);
  const mesh = initSceneNodeTransform({ children: [], ...partialMesh }, px, py, pz, iqx, iqy, iqz, iqw, sx, sy, sz);
  Object.defineProperties(mesh, { worldMatrix: { enumerable: false }, worldMatrixVersion: { enumerable: false } });
  return mesh;
}
function uploadMeshToGPU(engine, positions, normals, indices, uvs, uvs2, tangents, colors) {
  const device = engine._device;
  const positionBuffer = createMappedBuffer(engine, positions, BU.VERTEX);
  const normalBuffer = createMappedBuffer(engine, normals, BU.VERTEX);
  const indexBuffer = createMappedBuffer(engine, indices, BU.INDEX);
  let uvBuffer;
  if (uvs && uvs.length > 0) {
    uvBuffer = createMappedBuffer(engine, uvs, BU.VERTEX);
  } else {
    uvBuffer = device.createBuffer({
      size: positions.length / 3 * 8,
      usage: BU.VERTEX,
      mappedAtCreation: true
    });
    uvBuffer.unmap();
  }
  let uv2Buffer = null;
  if (uvs2 && uvs2.length > 0) {
    uv2Buffer = createMappedBuffer(engine, uvs2, BU.VERTEX);
  }
  const tangentBuffer = tangents && tangents.length > 0 ? createMappedBuffer(engine, tangents, BU.VERTEX) : null;
  const colorBuffer = colors && colors.length > 0 ? createMappedBuffer(engine, colors, BU.VERTEX) : null;
  return {
    positionBuffer,
    normalBuffer,
    uvBuffer,
    uv2Buffer,
    tangentBuffer,
    colorBuffer,
    hasUv: !!uvs && uvs.length > 0,
    hasUv2: !!uvs2 && uvs2.length > 0,
    hasTangent: !!tangents && tangents.length > 0,
    hasColor: !!colors && colors.length > 0,
    indexBuffer,
    indexCount: indices.length,
    indexFormat: "uint32"
  };
}

// src/scene/transform-node.ts
function createTransformNode(name, px, py, pz, qx, qy, qz, qw, sx, sy, sz) {
  return createSceneNode(name, px, py, pz, qx, qy, qz, qw, sx, sy, sz);
}

// src/math/write-look-at-world-mat4-lh-into-buffer.ts
function writeLookAtWorldMat4LHIntoBuffer(out, eye, target, up) {
  out[3] = 0;
  out[7] = 0;
  out[11] = 0;
  out[12] = eye.x;
  out[13] = eye.y;
  out[14] = eye.z;
  out[15] = 1;
  let zx = target.x - eye.x;
  let zy = target.y - eye.y;
  let zz = target.z - eye.z;
  const zLen = Math.sqrt(zx * zx + zy * zy + zz * zz);
  let xx = 0;
  let xy = 0;
  let xz = 0;
  let xLen = 0;
  if (zLen >= 1e-10) {
    const invZ = 1 / zLen;
    zx *= invZ;
    zy *= invZ;
    zz *= invZ;
    xx = up.y * zz - up.z * zy;
    xy = up.z * zx - up.x * zz;
    xz = up.x * zy - up.y * zx;
    xLen = Math.sqrt(xx * xx + xy * xy + xz * xz);
  }
  if (xLen < 1e-10) {
    out[0] = 1;
    out[1] = 0;
    out[2] = 0;
    out[4] = 0;
    out[5] = 1;
    out[6] = 0;
    out[8] = 0;
    out[9] = 0;
    out[10] = 1;
    return;
  }
  const invX = 1 / xLen;
  xx *= invX;
  xy *= invX;
  xz *= invX;
  out[0] = xx;
  out[1] = xy;
  out[2] = xz;
  out[4] = zy * xz - zz * xy;
  out[5] = zz * xx - zx * xz;
  out[6] = zx * xy - zy * xx;
  out[8] = zx;
  out[9] = zy;
  out[10] = zz;
}

// src/math/vec3-up.ts
var Vec3Up = { x: 0, y: 1, z: 0 };

// src/camera/free-camera.ts
init_matrix_allocator();
init_coordinate_system_rh();
function createFreeCamera(position, target) {
  return _createFreeCamera(position, target, Vec3Up);
}
function _createFreeCamera(position, target, up) {
  const dx = target.x - position.x;
  const dy = target.y - position.y;
  const dz = target.z - position.z;
  const _localMat = allocateMat4();
  function cameraLocalWorldMatrix() {
    writeLookAtWorldMat4LHIntoBuffer(_localMat, cam.position, cam.target, up);
    if (_rightHanded !== null) {
      const s = _localMat;
      for (const i of [0, 1, 2, 8, 9, 10]) {
        s[i] = -s[i];
      }
    }
    return _localMat;
  }
  const wm = createWorldMatrixState(cameraLocalWorldMatrix);
  const onDirty = () => wm.markLocalDirty();
  let _yaw = Math.atan2(dx, dz);
  let _pitch = Math.atan2(dy, Math.sqrt(dx * dx + dz * dz));
  const cam = {
    position: new ObservableVec3(position.x, position.y, position.z, onDirty),
    target: new ObservableVec3(target.x, target.y, target.z, onDirty),
    fov: 0.8,
    nearPlane: 1,
    farPlane: 1e4,
    speed: 2,
    angularSensitivity: 2e3,
    inertia: 0.9,
    children: [],
    // Matrix caches use the process-global allocator.
    _viewCache: allocateMat4(),
    _projCache: allocateMat4(),
    _vpCache: allocateMat4(),
    get parent() {
      return wm.parent;
    },
    set parent(v) {
      wm.parent = v;
    },
    get worldMatrix() {
      return wm.getWorldMatrix();
    },
    get worldMatrixVersion() {
      return wm.getWorldMatrixVersion();
    }
  };
  Object.defineProperty(cam, "_yaw", {
    get() {
      return _yaw;
    },
    set(v) {
      if (_yaw !== v) {
        _yaw = v;
        onDirty();
      }
    },
    configurable: true,
    enumerable: true
  });
  Object.defineProperty(cam, "_pitch", {
    get() {
      return _pitch;
    },
    set(v) {
      if (_pitch !== v) {
        _pitch = v;
        onDirty();
      }
    },
    configurable: true,
    enumerable: true
  });
  attachWorldMatrixState(cam, wm);
  return cam;
}

// src/light/light-base.ts
function createLightBase(position) {
  const lvs = {
    _lightVersion: 0,
    b() {
      lvs._lightVersion++;
    }
  };
  return { node: initSceneNodeTransform({ name: "", children: [] }, position[0], position[1], position[2]), lvs };
}
function writeWorldLightDirection(data, offset, world, direction) {
  const x = world[0] * direction.x + world[4] * direction.y + world[8] * direction.z;
  const y = world[1] * direction.x + world[5] * direction.y + world[9] * direction.z;
  const z = world[2] * direction.x + world[6] * direction.y + world[10] * direction.z;
  const invLength = 1 / (Math.hypot(x, y, z) || 1);
  data[offset] = x * invLength;
  data[offset + 1] = y * invLength;
  data[offset + 2] = z * invLength;
}
function applyLightBase(node, target, lvs) {
  Object.assign(node, target);
  if (lvs) {
    Object.defineProperty(node, "_lightVersion", {
      get() {
        return lvs._lightVersion + node.worldMatrixVersion;
      },
      enumerable: false,
      configurable: true
    });
    node._bumpLightVersion = lvs.b;
  }
  return node;
}

// src/light/hemispheric.ts
function createHemisphericLight(direction = [0, 1, 0], intensity = 1) {
  const { node, lvs } = createLightBase([0, 0, 0]);
  const light = applyLightBase(
    node,
    {
      lightType: "hemispheric",
      direction: new ObservableVec3(direction[0], direction[1], direction[2], lvs.b),
      intensity,
      diffuseColor: [1, 1, 1],
      specularColor: [1, 1, 1],
      groundColor: [0, 0, 0],
      _cloneNode: (copyBase) => {
        const clone = createHemisphericLight([light.direction.x, light.direction.y, light.direction.z], light.intensity);
        clone.diffuseColor = [...light.diffuseColor];
        clone.specularColor = [...light.specularColor];
        clone.groundColor = [...light.groundColor];
        copyBase(light, clone);
        return clone;
      },
      _writeLightUbo: (data, offset) => {
        const o = offset;
        const w = light.worldMatrix;
        writeWorldLightDirection(data, o, w, light.direction);
        data[o + 3] = 3;
        data[o + 4] = light.diffuseColor[0] * light.intensity;
        data[o + 5] = light.diffuseColor[1] * light.intensity;
        data[o + 6] = light.diffuseColor[2] * light.intensity;
        data[o + 8] = light.specularColor[0] * light.intensity;
        data[o + 9] = light.specularColor[1] * light.intensity;
        data[o + 10] = light.specularColor[2] * light.intensity;
        data[o + 12] = light.groundColor[0] * light.intensity;
        data[o + 13] = light.groundColor[1] * light.intensity;
        data[o + 14] = light.groundColor[2] * light.intensity;
      }
    },
    lvs
  );
  return light;
}

// src/light/point-light.ts
function createPointLight(position, intensity = 1) {
  const { node, lvs } = createLightBase(position);
  const light = applyLightBase(
    node,
    {
      lightType: "point",
      diffuse: [1, 1, 1],
      specular: [1, 1, 1],
      intensity,
      range: Number.MAX_VALUE,
      _cloneNode: (copyBase) => {
        const clone = createPointLight([light.position.x, light.position.y, light.position.z], light.intensity);
        clone.diffuse = [...light.diffuse];
        clone.specular = [...light.specular];
        clone.range = light.range;
        copyBase(light, clone);
        return clone;
      },
      _writeLightUbo: (data, offset) => {
        const o = offset;
        const w = light.worldMatrix;
        data[o] = w[12];
        data[o + 1] = w[13];
        data[o + 2] = w[14];
        data[o + 3] = 0;
        data[o + 4] = light.diffuse[0] * light.intensity;
        data[o + 5] = light.diffuse[1] * light.intensity;
        data[o + 6] = light.diffuse[2] * light.intensity;
        data[o + 7] = light.range;
        data[o + 8] = light.specular[0] * light.intensity;
        data[o + 9] = light.specular[1] * light.intensity;
        data[o + 10] = light.specular[2] * light.intensity;
      }
    },
    lvs
  );
  return light;
}

// src/light/spot-light.ts
function createSpotLight(position, direction, angle, exponent, intensity = 1) {
  const { node, lvs } = createLightBase(position);
  let _angle = angle;
  let _cosHalfAngle = Math.cos(angle * 0.5);
  const light = applyLightBase(
    node,
    {
      lightType: "spot",
      direction: new ObservableVec3(direction[0], direction[1], direction[2], lvs.b),
      angle: 0,
      // placeholder — overridden by defineProperty below
      exponent,
      diffuse: [1, 1, 1],
      specular: [1, 1, 1],
      intensity,
      range: Number.MAX_VALUE,
      _cloneNode: (copyBase) => {
        const clone = createSpotLight(
          [light.position.x, light.position.y, light.position.z],
          [light.direction.x, light.direction.y, light.direction.z],
          light.angle,
          light.exponent,
          light.intensity
        );
        clone.diffuse = [...light.diffuse];
        clone.specular = [...light.specular];
        clone.range = light.range;
        copyBase(light, clone);
        return clone;
      },
      _writeLightUbo: (data, offset) => {
        const o = offset;
        const w = light.worldMatrix;
        data[o] = w[12];
        data[o + 1] = w[13];
        data[o + 2] = w[14];
        data[o + 3] = 2;
        data[o + 4] = light.diffuse[0] * light.intensity;
        data[o + 5] = light.diffuse[1] * light.intensity;
        data[o + 6] = light.diffuse[2] * light.intensity;
        data[o + 7] = light.range;
        data[o + 8] = light.specular[0] * light.intensity;
        data[o + 9] = light.specular[1] * light.intensity;
        data[o + 10] = light.specular[2] * light.intensity;
        data[o + 11] = light.exponent;
        writeWorldLightDirection(data, o + 12, w, light.direction);
        data[o + 15] = _cosHalfAngle;
      }
    },
    lvs
  );
  Object.defineProperty(light, "angle", {
    get() {
      return _angle;
    },
    set(v) {
      if (v !== _angle) {
        _angle = v;
        _cosHalfAngle = Math.cos(v * 0.5);
        lvs.b();
      }
    },
    configurable: true,
    enumerable: true
  });
  return light;
}

// src/light/set-light-intensity.ts
function setLightIntensity(light, intensity) {
  if (!Number.isFinite(intensity)) {
    throw new Error(`setLightIntensity: expected a finite intensity, got ${intensity}`);
  }
  if (light.intensity === intensity) {
    return;
  }
  light.intensity = intensity;
  light._bumpLightVersion?.();
}

// src/shadow/pcf-spotlight-shadow-generator.ts
init_typed_arrays();
init_gpu_flags();

// src/shadow/shadow-base.ts
init_typed_arrays();
init_coordinate_system_rh();
init_camera();
init_uniform_buffer();
init_matrix_allocator();
init_multiply_mat4_into_buffer();
function writeShadowUboFields(out, sg) {
  out.set(sg._lightMatrix);
  out.set(sg._depthValues, 16);
  out.fill(0, 18, 20);
  out.set(sg._shadowsInfo, 20);
}
function buildLightViewMatrix(dirX, dirY, dirZ, px, py, pz) {
  const len = Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ) || 1;
  const fx = dirX / len;
  const fy = dirY / len;
  const fz = dirZ / len;
  const vertical = Math.abs(fy) > 0.99;
  const upY = vertical ? 0 : 1;
  const upZ = vertical ? 1 : 0;
  let rx = upY * fz - upZ * fy;
  let ry = upZ * fx - 0 * fz;
  let rz = 0 * fy - upY * fx;
  const rLen = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;
  const ux = fy * rz - fz * ry;
  const uy = fz * rx - fx * rz;
  const uz = fx * ry - fy * rx;
  if (_rightHanded !== null) {
    rx = -rx;
    ry = -ry;
    rz = -rz;
  }
  return new F32([rx, ux, fx, 0, ry, uy, fy, 0, rz, uz, fz, 0, -(rx * px + ry * py + rz * pz), -(ux * px + uy * py + uz * pz), -(fx * px + fy * py + fz * pz), 1]);
}
function getShadowLightView(light, offX, offY, offZ) {
  const world = light.worldMatrix;
  const { x, y, z } = light.direction;
  const dx = world[0] * x + world[4] * y + world[8] * z;
  const dy = world[1] * x + world[5] * y + world[9] * z;
  const dz = world[2] * x + world[6] * y + world[10] * z;
  return buildLightViewMatrix(dx, dy, dz, world[12] - offX, world[13] - offY, world[14] - offZ);
}
function multiply4x4(a, b) {
  const out = new F32(16);
  multiplyMat4IntoBuffer(out, 0, a, 0, b, 0);
  return out;
}
function createShadowParamsUBO(engine, bias, depthScale) {
  const data = new F32([bias, 0, depthScale, 0, 0, 1, 0, 0]);
  return createUniformBuffer(engine, data);
}
function createShadowRenderTarget(sg, colorTexture = null, depthTexture = sg._depthTexture) {
  const mapSize = sg._config._mapSize;
  return {
    _descriptor: {
      size: { width: mapSize, height: mapSize },
      format: colorTexture ? "rgba16float" : void 0,
      dFormat: "depth32float",
      depthClearValue: 1,
      depthCompare: "less-equal",
      samples: 1
    },
    _colorTexture: colorTexture,
    _colorView: colorTexture?.createView() ?? null,
    _depthTexture: depthTexture,
    _depthView: depthTexture.createView(),
    _width: mapSize,
    _height: mapSize,
    _eager: true,
    // Borrowed: the depth map is the generator's shared shadow map (persists for the generator's
    // lifetime); per-task render-target disposal must NOT destroy it (it's reused after rebuilds).
    _ownsDepthTexture: false
  };
}
function createSharedShadowUBO(engine, _lightMatrix, _depthValues, _shadowsInfo) {
  const data = new F32(24);
  writeShadowUboFields(data, { _lightMatrix, _depthValues, _shadowsInfo });
  const ubo = createUniformBuffer(engine, data);
  return { ubo, data };
}
function casterVersionSum(casterMeshes) {
  let sum = 0;
  for (const mesh of casterMeshes) {
    sum += mesh.worldMatrixVersion + ~~mesh.thinInstances?._version + ~~mesh._visVersion;
  }
  return sum;
}
function createShadowCamera(sg) {
  return {
    fov: 1,
    nearPlane: 1,
    farPlane: 1,
    children: [],
    _viewCache: allocateMat4(),
    _projCache: allocateMat4(),
    _vpCache: allocateMat4(),
    get worldMatrix() {
      return sg._light.worldMatrix;
    },
    get worldMatrixVersion() {
      const state = this._shadowCameraVersion;
      return state ?? sg._light._lightVersion;
    }
  };
}
function updateShadowCameraBase(camera, cameraVersion, near, far, view, viewProj) {
  camera.nearPlane = near;
  camera.farPlane = far;
  camera._shadowCameraVersion = cameraVersion;
  camera._viewCache = view;
  camera._viewVer = cameraVersion;
  camera._vpCache = viewProj;
  camera._vpVer = _cameraChangeKey(camera);
  camera._vpAspect = 1;
}

// src/shadow/pcf-shadow-task-hooks.ts
init_typed_arrays();

// src/frame-graph/render-task.ts
init_gpu_resource_retirement();

// src/frame-graph/render-task-transaction.ts
init_gpu_resource_retirement();

// src/material/resolve-mesh-rebuild.ts
function resolveMeshRebuild(scene, builder) {
  const group = scene._groups.get(builder);
  return group ? group.r : builder._sceneIndependentRebuild ? builder._rebuildSingle : void 0;
}

// src/frame-graph/render-task-transaction.ts
function resolvePendingTaskMeshes(candidate, created = []) {
  for (const { mesh, material } of candidate._pendingMeshes) {
    if (!material) {
      continue;
    }
    const resources = { _lifetimeDisposers: [] };
    const rebuild = resolveMeshRebuild(candidate.scene, material._buildGroup);
    if (!rebuild) {
      throw new Error("Material group has not completed its initial build in this scene.");
    }
    created.push(resources);
    const renderable = rebuild(candidate.scene, mesh, material, resources);
    renderable._lifetimeDisposers = resources._lifetimeDisposers;
    candidate._renderables.push(renderable);
  }
  candidate._pendingMeshes.length = 0;
  return created;
}
function transactRenderTask(task, record = false) {
  if (task._disposed) {
    throw new Error("RenderTask has been disposed.");
  }
  const previousBatchState = task._batchState;
  const created = [];
  const pending = task._pendingMeshes.length > 0;
  const autoMirror = task._config.autoMirror !== false;
  const candidate = {
    scene: task.scene,
    _renderables: autoMirror ? pending ? [] : task.scene._renderables.slice() : task._renderables.slice(),
    _pendingMeshes: task._pendingMeshes.slice()
  };
  let generation;
  try {
    task._prepareTaskMeshes?.(candidate, true);
    resolvePendingTaskMeshes(candidate, created);
    generation = _buildBindings(task, candidate._renderables, record, false);
  } catch (error) {
    for (const resources of created) {
      runGpuResourceCallbacks(resources._lifetimeDisposers);
    }
    throw error;
  }
  if (pending) {
    task._config.autoMirror = false;
  }
  task._pendingMeshes = candidate._pendingMeshes;
  if (drawBindingLifecycle) {
    drawBindingLifecycle._retire(
      [task._opaqueBindings, task._directBindings, task._transparentBindings],
      [generation._opaqueBindings, generation._directBindings, generation._transparentBindings]
    );
  }
  Object.assign(task, generation);
  previousBatchState?._release(task.engine, [generation._batchState]);
}

// src/frame-graph/render-task.ts
function createRenderTask(config, engine, scene) {
  return _createAutomaticRenderTask(config, engine, scene);
}
function _enableTaskMeshPopulation(task) {
  if (task._addMesh) {
    return;
  }
  task._pendingMeshes ??= [];
  task._addMesh = queueMesh;
  task._recordExplicit = transactRenderTask;
  task._retireRenderable = retireRenderable;
}
function retireRenderable(engine, renderable) {
  if (renderable._lifetimeDisposers) {
    retireGpuResourceBatch(engine, renderable._lifetimeDisposers);
  }
}
function queueMesh(mesh, opts) {
  if (this._disposed) {
    throw new Error("RenderTask has been disposed.");
  }
  const material = opts?.material ?? mesh.material;
  if (!material) {
    return;
  }
  this._pendingMeshes.push({ mesh, material });
  if (this._sceneBG) {
    _rebindRenderTask(this);
  }
}
function _rebindRenderTask(task) {
  transactRenderTask(task);
}

// src/shadow/pcf-shadow-task-hooks.ts
init_gpu_resource_retirement();
init_shadow_inputs();

// src/shadow/shadow-task-meshes.ts
function _dropTaskMeshes(task, drop) {
  let removed = false;
  const prune = (list, meshOf, onDrop) => {
    let kept = 0;
    for (const entry of list) {
      if (drop.has(meshOf(entry))) {
        onDrop?.(entry);
        removed = true;
      } else {
        list[kept++] = entry;
      }
    }
    list.length = kept;
  };
  prune(task._pendingMeshes ?? [], (request) => request.mesh);
  prune(
    task._renderables,
    (renderable) => renderable.mesh,
    (renderable) => task._retireRenderable?.(task.engine, renderable)
  );
  for (const bindings of [task._opaqueBindings, task._directBindings, task._transparentBindings]) {
    prune(bindings, (binding) => binding.renderable.mesh);
  }
  if (removed) {
    const previous = task._batchState;
    task._batchState = previous?._select([task._opaqueBindings, task._directBindings, task._transparentBindings]);
    previous?._release(task.engine, [task._batchState]);
    task._ob.length = 0;
    task._lastVersion = -1;
  }
}

// src/shadow/shadow-caster-terminal.ts
function resolveShadowCasterMaterial(material) {
  let terminal = material;
  while (terminal._shadowCasterMaterial) {
    terminal = terminal._shadowCasterMaterial;
  }
  return terminal;
}

// src/shadow/pcf-shadow-task-hooks.ts
var createStandardNoColorMaterialView2;
var createPbrNoColorMaterialView2;
var createNodeNoColorMaterialView2;
var createShaderNoColorMaterialView2;
async function preloadPcfShadowTaskState(casterMeshes, loads = []) {
  let needsStandard = false;
  let needsPbr = false;
  let needsNode = false;
  let needsShader = false;
  for (const mesh of casterMeshes) {
    const material = mesh.material ? resolveShadowCasterMaterial(mesh.material) : void 0;
    const family = material?._buildGroup._materialFamily;
    needsStandard ||= family === "standard";
    needsPbr ||= family === "pbr";
    needsNode ||= family === "node";
    needsShader ||= family === "shader";
  }
  if (needsStandard && !createStandardNoColorMaterialView2) {
    loads.push(
      Promise.resolve().then(() => (init_no_color_view(), no_color_view_exports)).then((module) => {
        createStandardNoColorMaterialView2 = module.createStandardNoColorMaterialView;
      })
    );
  }
  if (needsPbr && !createPbrNoColorMaterialView2) {
    loads.push(
      Promise.resolve().then(() => (init_no_color_view2(), no_color_view_exports2)).then((module) => {
        createPbrNoColorMaterialView2 = module.createPbrNoColorMaterialView;
      })
    );
  }
  if (needsNode && !createNodeNoColorMaterialView2) {
    loads.push(
      Promise.resolve().then(() => (init_no_color_view3(), no_color_view_exports3)).then((module) => {
        createNodeNoColorMaterialView2 = module.createNodeNoColorMaterialView;
      })
    );
  }
  if (needsShader && !createShaderNoColorMaterialView2) {
    loads.push(
      Promise.resolve().then(() => (init_no_color_view4(), no_color_view_exports4)).then((module) => {
        createShaderNoColorMaterialView2 = module.createShaderNoColorMaterialView;
      })
    );
  }
  await Promise.all(loads);
}
function ensurePcfShadowTaskState(engine, scene, sg, casterMeshes, existingState) {
  const existing = existingState;
  if (existing) {
    const rt2 = existing._task._config.rt;
    if (rt2._depthTexture === sg._depthTexture && rt2._width === sg._config._mapSize) {
      reconcilePcfCasters(scene, sg, existing, casterMeshes);
      return existing;
    }
    retireGpuResources(engine, existing._task.dispose);
  }
  const camera = createShadowCamera(sg);
  const rt = createShadowRenderTarget(sg);
  const state = {
    _task: createRenderTask(
      {
        name: "pcf",
        rt,
        clr: true,
        cam: camera,
        // The render list is the caster set only: an empty set must not mirror the scene into the map
        // (the receivers sample this depth texture — see the CSM hooks).
        autoMirror: false,
        _skipClusteredLights: true
      },
      engine,
      scene
    ),
    _camera: camera,
    _lastCasterVersion: -1,
    _lastLightVersion: -1,
    _lastFoVersion: -1,
    _shadowUboData: new F32(24),
    _casterMeshes: [],
    _casterSnapshots: /* @__PURE__ */ new Map(),
    _materialSnapshots: /* @__PURE__ */ new Map(),
    _scene: scene
  };
  reconcilePcfCasters(scene, sg, state, casterMeshes);
  return state;
}
function reconcilePcfCasters(scene, sg, state, casterMeshes) {
  const casters = state._casterSnapshots;
  const materials = state._materialSnapshots;
  let drop;
  let queued;
  for (const mesh of casterMeshes) {
    const material = mesh.material;
    const terminal = material ? resolveShadowCasterMaterial(material) : null;
    const previous = casters.get(mesh);
    const snapshot = terminal ? materials.get(terminal) : void 0;
    const materialChanged = terminal && (!snapshot || snapshot._generation !== terminal._csmGen || !!terminal._renderFeatures && snapshot._features !== terminal._renderFeatures);
    const changed = materialChanged || !previous || previous._material !== material || previous._terminal !== terminal || previous._renderableGen !== mesh._renderableGen;
    if (!material || changed && holdShadowCaster(scene, sg, material)) {
      if (previous) {
        (drop ??= /* @__PURE__ */ new Set()).add(mesh);
      }
      casters.set(mesh, null);
      continue;
    }
    if (changed) {
      if (materialChanged) {
        materials.delete(terminal);
      }
      if (previous) {
        (drop ??= /* @__PURE__ */ new Set()).add(mesh);
      }
      (queued ??= /* @__PURE__ */ new Set()).add(mesh);
      casters.delete(mesh);
    }
  }
  if (!drop && !queued && state._casterMeshes === casterMeshes && casters.size === casterMeshes.length) {
    return;
  }
  const next = new Set(casterMeshes);
  for (const [mesh, snapshot] of casters) {
    if (!next.has(mesh)) {
      casters.delete(mesh);
      if (snapshot) {
        (drop ??= /* @__PURE__ */ new Set()).add(mesh);
      }
    }
  }
  const task = state._task;
  if (drop) {
    _dropTaskMeshes(task, drop);
  }
  if (drop || queued) {
    task._lastVersion = -1;
    task._ob.length = 0;
    state._lastCasterVersion = -1;
  }
  if (queued) {
    state._recordedVersion = -1;
    _enableTaskMeshPopulation(task);
    for (const mesh of queued) {
      const material = mesh.material;
      const terminal = resolveShadowCasterMaterial(material);
      let snapshot = materials.get(terminal);
      if (!snapshot) {
        snapshot = { _view: createNoColorView(terminal), _generation: terminal._csmGen, _features: terminal._renderFeatures };
        materials.set(terminal, snapshot);
      }
      task._pendingMeshes.push({ mesh, material: snapshot._view ?? material });
      casters.set(mesh, { _material: material, _terminal: terminal, _renderableGen: mesh._renderableGen });
    }
  }
  const used = /* @__PURE__ */ new Set();
  for (const snapshot of casters.values()) {
    if (snapshot) {
      used.add(snapshot._terminal);
    }
  }
  for (const material of materials.keys()) {
    if (!used.has(material)) {
      materials.delete(material);
    }
  }
  state._casterMeshes = casterMeshes;
}
function holdShadowCaster(scene, sg, material) {
  const terminal = resolveShadowCasterMaterial(material);
  if (!hasNoColorViewFactory(terminal)) {
    _preloadRegisteredShadowCasters(sg);
    return true;
  }
  return terminal === material && !resolveMeshRebuild(scene, terminal._buildGroup);
}
function hasNoColorViewFactory(terminal) {
  const family = terminal._buildGroup._materialFamily;
  return !!(family === "standard" ? createStandardNoColorMaterialView2 : family === "pbr" ? createPbrNoColorMaterialView2 : family === "node" ? createNodeNoColorMaterialView2 : family !== "shader" || createShaderNoColorMaterialView2);
}
function renderPcfShadowMap(engine, sg, state, computeLightMatrix) {
  const casterMeshes = state._casterMeshes;
  const casterVersion = casterVersionSum(casterMeshes);
  const lightVersion = sg._light._lightVersion;
  const foCam = engine.useFloatingOrigin ? state._scene.camera : null;
  const foVersion = foCam ? foCam.worldMatrixVersion : 0;
  const offX = foCam ? foCam.worldMatrix[12] : 0;
  const offY = foCam ? foCam.worldMatrix[13] : 0;
  const offZ = foCam ? foCam.worldMatrix[14] : 0;
  const foChanged = foVersion !== state._lastFoVersion || foCam !== state._lastFoCamera;
  if (!sg._config._forceRefreshEveryFrame && casterVersion === state._lastCasterVersion && lightVersion === state._lastLightVersion && !foChanged) {
    return 0;
  }
  const matrix = computeLightMatrix(casterMeshes, offX, offY, offZ);
  if (!matrix) {
    return 0;
  }
  const matrixChanged = sg._light.lightType === "directional" || lightVersion !== state._lastLightVersion || foChanged;
  if (matrixChanged) {
    sg._lightMatrix.set(matrix._viewProj);
    sg._version++;
    writeShadowUboFields(state._shadowUboData, sg);
    engine._device.queue.writeBuffer(sg._shadowUBO, 0, state._shadowUboData);
  }
  updateShadowCamera(state, sg, matrix);
  state._lastCasterVersion = casterVersion;
  state._lastLightVersion = lightVersion;
  state._lastFoVersion = foVersion;
  state._lastFoCamera = foCam;
  return state._task.execute?.() ?? 0;
}
function updateShadowCamera(state, sg, matrix) {
  const camera = state._camera;
  camera.fov = sg._light.lightType === "spot" ? sg._light.angle : 1;
  updateShadowCameraBase(camera, camera.worldMatrixVersion + 1, matrix._near, matrix._far, matrix._view, biasViewProjection(matrix._viewProj, sg._config._bias));
}
function biasViewProjection(viewProj, bias) {
  const biased = new F32(viewProj);
  const b = bias * 0.5;
  for (let col = 0; col < 4; col++) {
    const z = 2 + col * 4;
    const w = 3 + col * 4;
    biased[z] = biased[z] + b * biased[w];
  }
  return biased;
}
function createNoColorView(material) {
  const family = material._buildGroup._materialFamily;
  let view;
  if (family === "standard") {
    view = createStandardNoColorMaterialView2(material);
  } else if (family === "pbr") {
    view = createPbrNoColorMaterialView2(material);
  } else if (family === "node") {
    view = createNodeNoColorMaterialView2(material);
  } else if (family === "shader") {
    view = createShaderNoColorMaterialView2(material);
  }
  return view;
}

// src/shadow/pcf-spotlight-shadow-generator.ts
function _computeSpotLightMatrix(light, near, far, offX = 0, offY = 0, offZ = 0) {
  const view = getShadowLightView(light, offX, offY, offZ);
  const f = 1 / Math.tan(light.angle * 0.5);
  const proj = new F32(16);
  proj[0] = f;
  proj[5] = f;
  proj[10] = far / (far - near);
  proj[11] = 1;
  proj[14] = -(far * near) / (far - near);
  return { _view: view, _viewProj: multiply4x4(proj, view), _near: near, _far: far };
}
function createPcfSpotlightShadowGenerator(engine, _light, cfg = {}) {
  const device = engine._device;
  const mapSize = cfg.mapSize ?? 512;
  const bias = cfg.bias ?? 5e-5;
  const darkness = cfg.darkness ?? 0;
  const near = cfg.near ?? 1;
  const far = cfg.far ?? (_light.range === Number.MAX_VALUE ? 1e4 : _light.range);
  const _depthTexture = device.createTexture({
    size: { width: mapSize, height: mapSize },
    format: "depth32float",
    usage: TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING
  });
  const _depthSampler = device.createSampler({
    compare: "less",
    magFilter: "linear",
    minFilter: "linear"
  });
  const _shadowParamsUBO = createShadowParamsUBO(engine, bias, 1 / mapSize);
  const _lightMatrix = new F32(16);
  const _shadowsInfo = new F32([darkness, mapSize, 1 / mapSize, 0]);
  const _depthValues = new F32([0, far]);
  const { ubo: _shadowUBO } = createSharedShadowUBO(engine, _lightMatrix, _depthValues, _shadowsInfo);
  const _config = {
    _mapSize: mapSize,
    _bias: bias,
    _forceRefreshEveryFrame: cfg.forceRefreshEveryFrame ?? false
  };
  const sg = {
    _shadowType: "pcf",
    _light,
    _depthTexture,
    _depthSampler,
    _lightMatrix,
    _shadowsInfo,
    _depthValues,
    _shadowParamsUBO,
    _shadowUBO,
    _config,
    _version: 0
  };
  sg._preloadShadowTask = preloadPcfShadowTaskState;
  sg._ensureShadowTaskState = (engine2, scene, casterMeshes) => {
    const state = ensurePcfShadowTaskState(engine2, scene, sg, casterMeshes, sg._shadowTaskState ?? null);
    sg._shadowTaskState = state;
    return state;
  };
  sg._renderShadowMap = (engine2, state) => {
    return renderPcfShadowMap(engine2, sg, state, (_casterMeshes, offX, offY, offZ) => _computeSpotLightMatrix(_light, near, far, offX, offY, offZ));
  };
  return sg;
}

// zz-entry.ts
init_shadow_inputs();

// src/frame-graph/frame-graph-actions.ts
function isFrameGraph(value) {
  return typeof value === "object" && value !== null && "_tasks" in value;
}
function resolveFg(target) {
  if (isFrameGraph(target)) {
    return target;
  }
  if ("_frameGraph" in target && isFrameGraph(target._frameGraph)) {
    return target._frameGraph;
  }
  throw new Error("FrameGraph target does not expose a frame graph.");
}
function addTask(target, task) {
  _appendTask(resolveFg(target), task);
}

// src/frame-graph/post-process-task.ts
init_typed_arrays();
init_gpu_flags();
init_render_target();
init_render_target_signature();

// src/resource/texture-sampler-pool.ts
var samplerCaches = null;
var defaultFilter = "nearest";
var defaultAddressMode = "clamp-to-edge";
var textureSamplerDefaults = {
  minFilter: defaultFilter,
  magFilter: defaultFilter,
  mipmapFilter: defaultFilter,
  addressModeU: defaultAddressMode,
  addressModeV: defaultAddressMode,
  addressModeW: defaultAddressMode,
  maxAnisotropy: 1
};
function getOrCreateSampler(engine, descriptor = {}, extraKey = "") {
  const device = engine._device;
  const caches = samplerCaches ??= /* @__PURE__ */ new WeakMap();
  let cache = caches.get(device);
  if (!cache) {
    caches.set(device, cache = /* @__PURE__ */ new Map());
  }
  let key = extraKey;
  for (const property in textureSamplerDefaults) {
    const field = property;
    key += `:${descriptor[field] ?? textureSamplerDefaults[field]}`;
  }
  let sampler = cache.get(key);
  if (!sampler) {
    cache.set(key, sampler = device.createSampler(descriptor));
  }
  return sampler;
}

// src/resource/samplers.ts
var _nearestDesc = { magFilter: "nearest", minFilter: "nearest" };
var _bilinearDesc = { magFilter: "linear", minFilter: "linear" };
function getNearestSampler(engine) {
  return getOrCreateSampler(engine, _nearestDesc);
}
function getBilinearSampler(engine) {
  return getOrCreateSampler(engine, _bilinearDesc);
}

// src/frame-graph/post-process-task.ts
init_wgsl();
var fullscreenVertexWGSL = (extraOutput, extraMain) => wgsl`struct PostProcessVertexOutput{@builtin(position) position:vec4f,@location(0) uv:vec2f${extraOutput}}
@vertex fn postProcessVertex(@builtin(vertex_index) vertexIndex:u32)->PostProcessVertexOutput{var positions=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));let p=positions[vertexIndex];var out:PostProcessVertexOutput;out.position=vec4f(p,0,1);out.uv=vec2f(p.x*0.5+0.5,0.5-p.y*0.5);${extraMain}return out;}`;
var SOURCE_WGSL = wgsl`@group(0) @binding(0) var sourceSampler:sampler;
@group(0) @binding(1) var sourceTextureSampler:texture_2d<f32>;
fn samplePostProcessSource(uv:vec2f)->vec4f{return textureSample(sourceTextureSampler,sourceSampler,uv);}
fn readPostProcessSource(uv:vec2f)->vec4f{let dims=vec2f(textureDimensions(sourceTextureSampler));let p=clamp(floor(uv*dims)+vec2f(0.5),vec2f(0.5),dims-vec2f(0.5));return textureSampleLevel(sourceTextureSampler,sourceSampler,p/dims,0);}`;
var FRAGMENT_WRAPPER_WGSL = wgsl`@fragment fn postProcessFragment(input:PostProcessVertexOutput)->@location(0) vec4f{return applyPostProcess(samplePostProcessSource(input.uv),input.uv);}`;
function createPostProcessTask(config, engine, scene) {
  const source = config.sourceTexture;
  const internalTarget = config.targetTexture ? null : createInternalTarget(config.name ?? "post-process", source);
  const colorAttachment = {
    view: void 0,
    loadOp: "clear",
    storeOp: "store"
  };
  const task = {
    name: config.name ?? "post-process",
    engine,
    scene,
    _passes: [],
    sourceTexture: source,
    sourceSamplingMode: config.sourceSamplingMode ?? "linear",
    targetTexture: config.targetTexture ?? null,
    resolveTexture: config.resolveTexture ?? null,
    alphaMode: config.alphaMode ?? 0,
    viewport: config.viewport ?? null,
    clear: config.clear ?? true,
    outputTexture: config.targetTexture ?? internalTarget,
    _shader: config._shader,
    _internalTarget: internalTarget,
    _internalTargetKey: internalTarget ? internalTargetKey(source) : "",
    _pipeline: null,
    _bindGroup: null,
    _bindGroupLayout: null,
    _pipelineLayout: null,
    _shaderModule: null,
    _shaderModuleCode: "",
    _uniformBuffer: null,
    _uniformData: null,
    _renderPassDescriptor: { label: config.name ?? "post-process", colorAttachments: [colorAttachment] },
    _colorAttachment: colorAttachment,
    record() {
      prepareOutputTarget(task);
      buildRenderTarget(task.outputTexture, engine);
      if (task.resolveTexture) {
        validateResolveTargetAliases(task);
        buildRenderTarget(task.resolveTexture, engine);
        validateResolveTarget(task);
      }
      createPostProcessGpuState(task, engine);
    },
    execute() {
      applyColorAttachmentState(task._colorAttachment, task.outputTexture, task.resolveTexture, task.clear);
      const pass = engine._currentEncoder.beginRenderPass(task._renderPassDescriptor);
      applyViewport(pass, task.viewport, task.outputTexture);
      pass.setPipeline(task._pipeline);
      pass.setBindGroup(0, task._bindGroup);
      pass.draw(3);
      pass.end();
      return 1;
    },
    updateUniforms() {
      writePostProcessUniforms(task, engine);
    },
    _rebuildGpuState() {
      createPostProcessGpuState(task, engine);
    },
    dispose() {
      task._passes.length = 0;
      task._uniformBuffer?.destroy();
      task._uniformBuffer = null;
      task._uniformData = null;
      task._pipeline = null;
      task._bindGroup = null;
      task._bindGroupLayout = null;
      task._pipelineLayout = null;
      task._shaderModule = null;
      task._shaderModuleCode = "";
      disposeRenderTarget(task._internalTarget);
    }
  };
  return task;
}
function createPostProcessGpuState(task, engine) {
  const source = task.sourceTexture;
  if (!source._colorTexture || !source._colorView) {
    throw new Error(`PostProcessTask "${task.name}": sourceTexture has no color texture. Render the source to an offscreen RenderTarget before post-processing.`);
  }
  if ((source._descriptor.samples ?? 1) !== 1) {
    throw new Error(`PostProcessTask "${task.name}": multisampled source textures are not supported. Use a sampleCount: 1 source RenderTarget.`);
  }
  const target = task.outputTexture;
  const format = target._descriptor.format;
  if (!format) {
    throw new Error(`PostProcessTask "${task.name}": outputTexture must have a format.`);
  }
  task._uniformBuffer ??= createUniformBuffer2(task, engine);
  task._uniformData ??= createUniformData(task);
  writePostProcessUniforms(task, engine);
  const bgl = getBindGroupLayout(task, engine);
  task._pipelineLayout ??= engine._device.createPipelineLayout({ label: `${task.name}-pipeline-layout`, bindGroupLayouts: [bgl] });
  const signature = {
    _colorFormat: format,
    _sampleCount: target._descriptor.samples ?? 1
  };
  task._pipeline = engine._device.createRenderPipeline({
    label: `${task.name}-${targetSignatureKey(signature)}-${task.alphaMode}`,
    layout: task._pipelineLayout,
    vertex: { module: getShaderModule(task, engine), entryPoint: "postProcessVertex" },
    fragment: {
      module: getShaderModule(task, engine),
      entryPoint: "postProcessFragment",
      targets: [{ format, blend: alphaModeToBlend(task.alphaMode) }]
    },
    primitive: { topology: "triangle-list" },
    multisample: { count: signature._sampleCount }
  });
  const entries = [
    { binding: 0, resource: task.sourceSamplingMode === "nearest" ? getNearestSampler(engine) : getBilinearSampler(engine) },
    { binding: 1, resource: source._colorSamplingView ?? source._colorView }
  ];
  const extraTextures = task._shader.extraTextures ?? [];
  if (task._uniformBuffer) {
    entries.push({ binding: getUniformBinding(task), resource: { buffer: task._uniformBuffer } });
  }
  for (let i = 0; i < extraTextures.length; i++) {
    const texture = extraTextures[i];
    if (!texture._colorView) {
      throw new Error(`PostProcessTask "${task.name}": extra texture ${i} has no color texture.`);
    }
    entries.push({ binding: 2 + i, resource: texture._colorSamplingView ?? texture._colorView });
  }
  task._bindGroup = engine._device.createBindGroup({
    label: `${task.name}-bind-group`,
    layout: bgl,
    entries
  });
}
function validateResolveTargetAliases(task) {
  const resolve = task.resolveTexture;
  if (resolve === task.sourceTexture || task._shader.extraTextures?.includes(resolve)) {
    throw new Error(`PostProcessTask "${task.name}": resolveTexture must differ from sampled input textures.`);
  }
}
function validateResolveTarget(task) {
  const output = task.outputTexture;
  const resolve = task.resolveTexture;
  if ((output._descriptor.samples ?? 1) < 2) {
    throw new Error(`PostProcessTask "${task.name}": resolveTexture requires a multisampled outputTexture.`);
  }
  if ((resolve._descriptor.samples ?? 1) !== 1) {
    throw new Error(`PostProcessTask "${task.name}": resolveTexture must be single-sample.`);
  }
  if (output._descriptor.format !== resolve._descriptor.format) {
    throw new Error(`PostProcessTask "${task.name}": resolveTexture format must match outputTexture format.`);
  }
  if (output._width !== resolve._width || output._height !== resolve._height) {
    throw new Error(`PostProcessTask "${task.name}": resolveTexture size must match outputTexture size.`);
  }
}
function prepareOutputTarget(task) {
  const target = task.targetTexture;
  if (target) {
    task.outputTexture = target;
    return;
  }
  const key = internalTargetKey(task.sourceTexture);
  if (task._internalTarget && task._internalTargetKey === key) {
    task.outputTexture = task._internalTarget;
    return;
  }
  if (task._internalTarget) {
    disposeRenderTarget(task._internalTarget);
  }
  task._internalTarget = createInternalTarget(task.name, task.sourceTexture);
  task._internalTargetKey = key;
  task.outputTexture = task._internalTarget;
}
function createInternalTarget(name, source) {
  const srcDesc = source._descriptor;
  if (!srcDesc.format) {
    throw new Error(`PostProcessTask "${name}": sourceTexture must have a format.`);
  }
  const desc = {
    lbl: `${name}-output`,
    format: srcDesc.format,
    samples: 1,
    size: srcDesc.size
  };
  return createRenderTarget(desc);
}
function internalTargetKey(source) {
  const desc = source._descriptor;
  const sz = desc.size;
  const sizeKey = "canvas" in sz ? `surface:${sz._uniqueId}` : "surface" in sz ? `surface:${sz.surface._uniqueId}@${sz.scale}` : `${sz.width}x${sz.height}`;
  return `${desc.format ?? "-"}|${desc.samples ?? 1}|${sizeKey}`;
}
function getBindGroupLayout(task, engine) {
  const hasUniform = (task._shader.uniformByteLength ?? 0) > 0;
  if (task._bindGroupLayout) {
    return task._bindGroupLayout;
  }
  const entries = [
    { binding: 0, visibility: SS.FRAGMENT, sampler: { type: "filtering" } },
    { binding: 1, visibility: SS.FRAGMENT, texture: { sampleType: "float" } }
  ];
  const extraTextures = task._shader.extraTextures ?? [];
  for (let i = 0; i < extraTextures.length; i++) {
    entries.push({ binding: 2 + i, visibility: SS.FRAGMENT, texture: { sampleType: "float" } });
  }
  if (hasUniform) {
    entries.push({ binding: getUniformBinding(task), visibility: SS.VERTEX | SS.FRAGMENT, buffer: { type: "uniform" } });
  }
  task._bindGroupLayout = engine._device.createBindGroupLayout({ label: `${task.name}-bind-group-layout`, entries });
  return task._bindGroupLayout;
}
function getUniformBinding(task) {
  return task._shader.uniformBinding ?? 2 + (task._shader.extraTextures?.length ?? 0);
}
function getShaderModule(task, engine) {
  const code = wgsl`${fullscreenVertexWGSL(task._shader.vertexOutputWGSL ?? "", task._shader.vertexMainWGSL ?? "")}\n${SOURCE_WGSL}\n${task._shader.extraTextureWGSL ?? ""}\n${task._shader.uniformWGSL ?? ""}\n${task._shader.fragmentWGSL}\n${task._shader.fragmentWrapperWGSL ?? FRAGMENT_WRAPPER_WGSL}`;
  if (!task._shaderModule || task._shaderModuleCode !== code) {
    task._shaderModuleCode = code;
    task._shaderModule = engine._device.createShaderModule({
      label: task.name,
      code
    });
  }
  return task._shaderModule;
}
function createUniformBuffer2(task, engine) {
  const size = align16(task._shader.uniformByteLength ?? 0);
  if (size === 0) {
    return null;
  }
  return engine._device.createBuffer({
    label: `${task.name}-uniforms`,
    size,
    usage: BU.UNIFORM | BU.COPY_DST
  });
}
function createUniformData(task) {
  const size = align16(task._shader.uniformByteLength ?? 0);
  return size === 0 ? null : new F32(size / 4);
}
function writePostProcessUniforms(task, engine) {
  if ((task._shader.uniformByteLength ?? 0) === 0) {
    return;
  }
  task._uniformData.fill(0);
  task._shader.writeUniforms?.(task._uniformData);
  engine._device.queue.writeBuffer(task._uniformBuffer, 0, task._uniformData);
}
function applyColorAttachmentState(att, rt, resolve, clear) {
  att.view = rt._colorView;
  att.resolveTarget = resolve?._colorView ?? void 0;
  att.loadOp = clear ? "clear" : "load";
}
function applyViewport(pass, viewport, rt) {
  if (!viewport) {
    return;
  }
  const x = Math.floor(viewport.x * rt._width);
  const y = Math.floor((1 - viewport.y - viewport.height) * rt._height);
  const w = Math.ceil((viewport.x + viewport.width) * rt._width) - x;
  const h = Math.ceil((1 - viewport.y) * rt._height) - y;
  pass.setViewport(x, y, w, h, 0, 1);
  pass.setScissorRect(x, y, w, h);
}
function alphaModeToBlend(mode) {
  switch (mode) {
    case 1:
      return {
        color: { srcFactor: "src-alpha", dstFactor: "one", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one", operation: "add" }
      };
    case 2:
      return {
        color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" }
      };
    case 7:
      return {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" }
      };
    default:
      return void 0;
  }
}
function align16(value) {
  return Math.ceil(value / 16) * 16;
}

// src/post-process/custom.ts
function createCustomPostProcessTask(config, engine, scene) {
  return createPostProcessTask({ ...config, _shader: config }, engine, scene);
}

// src/math/compute-aabb.ts
function computeAabb(positions, world) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  if (world) {
    const m0 = world[0], m1 = world[1], m2 = world[2], m4 = world[4], m5 = world[5], m6 = world[6], m8 = world[8], m9 = world[9], m10 = world[10], m12 = world[12], m13 = world[13], m14 = world[14];
    for (let i = 0; i < positions.length; i += 3) {
      const lx = positions[i];
      const ly = positions[i + 1];
      const lz = positions[i + 2];
      const x = m0 * lx + m4 * ly + m8 * lz + m12;
      const y = m1 * lx + m5 * ly + m9 * lz + m13;
      const z = m2 * lx + m6 * ly + m10 * lz + m14;
      if (x < minX) {
        minX = x;
      }
      if (x > maxX) {
        maxX = x;
      }
      if (y < minY) {
        minY = y;
      }
      if (y > maxY) {
        maxY = y;
      }
      if (z < minZ) {
        minZ = z;
      }
      if (z > maxZ) {
        maxZ = z;
      }
    }
  } else {
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i];
      const y = positions[i + 1];
      const z = positions[i + 2];
      if (x < minX) {
        minX = x;
      }
      if (x > maxX) {
        maxX = x;
      }
      if (y < minY) {
        minY = y;
      }
      if (y > maxY) {
        maxY = y;
      }
      if (z < minZ) {
        minZ = z;
      }
      if (z > maxZ) {
        maxZ = z;
      }
    }
  }
  return [
    [minX, minY, minZ],
    [maxX, maxY, maxZ]
  ];
}

// src/mesh/create-sphere.ts
init_typed_arrays();
function createSphereData(options = {}) {
  const segments = Math.max(3, options.segments ?? 32);
  const baseDiameter = options.diameter ?? 1;
  const rx = (options.diameterX ?? baseDiameter) / 2;
  const ry = (options.diameterY ?? baseDiameter) / 2;
  const rz = (options.diameterZ ?? baseDiameter) / 2;
  const totalZRotationSteps = 2 + segments;
  const totalYRotationSteps = 2 * totalZRotationSteps;
  const totalVertices = (totalZRotationSteps + 1) * (totalYRotationSteps + 1);
  const totalIndices = totalZRotationSteps * totalYRotationSteps * 6;
  const positions = new F32(totalVertices * 3);
  const normals = new F32(totalVertices * 3);
  const uvs = new F32(totalVertices * 2);
  const indices = new U32(totalIndices);
  let vIdx = 0;
  for (let zStep = 0; zStep <= totalZRotationSteps; zStep++) {
    const normalizedZ = zStep / totalZRotationSteps;
    const angleZ = normalizedZ * Math.PI;
    for (let yStep = 0; yStep <= totalYRotationSteps; yStep++) {
      const normalizedY = yStep / totalYRotationSteps;
      const angleY = normalizedY * Math.PI * 2;
      const nx = Math.sin(angleZ) * Math.cos(angleY);
      const ny = Math.cos(angleZ);
      const nz = -Math.sin(angleZ) * Math.sin(angleY);
      positions[vIdx * 3] = rx * nx;
      positions[vIdx * 3 + 1] = ry * ny;
      positions[vIdx * 3 + 2] = rz * nz;
      normals[vIdx * 3] = nx;
      normals[vIdx * 3 + 1] = ny;
      normals[vIdx * 3 + 2] = nz;
      uvs[vIdx * 2] = normalizedY;
      uvs[vIdx * 2 + 1] = normalizedZ;
      vIdx++;
    }
  }
  let iIdx = 0;
  for (let zStep = 0; zStep < totalZRotationSteps; zStep++) {
    for (let yStep = 0; yStep < totalYRotationSteps; yStep++) {
      const a = zStep * (totalYRotationSteps + 1) + yStep;
      const b = a + totalYRotationSteps + 1;
      indices[iIdx++] = a;
      indices[iIdx++] = a + 1;
      indices[iIdx++] = b;
      indices[iIdx++] = b;
      indices[iIdx++] = a + 1;
      indices[iIdx++] = b + 1;
    }
  }
  return {
    positions,
    normals,
    uvs,
    indices,
    vertexCount: totalVertices,
    indexCount: totalIndices
  };
}

// src/mesh/create-box.ts
init_typed_arrays();
var BOX_POSITION_SIGNS = [1260470181, 3738583663, 128];
var BOX_NORMALS = new F32([
  // +Z
  0,
  0,
  1,
  0,
  0,
  1,
  0,
  0,
  1,
  0,
  0,
  1,
  // -Z
  0,
  0,
  -1,
  0,
  0,
  -1,
  0,
  0,
  -1,
  0,
  0,
  -1,
  // +X
  1,
  0,
  0,
  1,
  0,
  0,
  1,
  0,
  0,
  1,
  0,
  0,
  // -X
  -1,
  0,
  0,
  -1,
  0,
  0,
  -1,
  0,
  0,
  -1,
  0,
  0,
  // +Y
  0,
  1,
  0,
  0,
  1,
  0,
  0,
  1,
  0,
  0,
  1,
  0,
  // -Y
  0,
  -1,
  0,
  0,
  -1,
  0,
  0,
  -1,
  0,
  0,
  -1,
  0
]);
var BOX_UVS = new F32([
  // Each face: (1,1), (0,1), (0,0), (1,0) — matching BJS box UV layout
  1,
  1,
  0,
  1,
  0,
  0,
  1,
  0,
  // +Z
  1,
  1,
  0,
  1,
  0,
  0,
  1,
  0,
  // -Z
  1,
  1,
  0,
  1,
  0,
  0,
  1,
  0,
  // +X
  1,
  1,
  0,
  1,
  0,
  0,
  1,
  0,
  // -X
  1,
  1,
  0,
  1,
  0,
  0,
  1,
  0,
  // +Y
  1,
  1,
  0,
  1,
  0,
  0,
  1,
  0
  // -Y
]);
var BOX_INDICES = new U32([
  0,
  1,
  2,
  0,
  2,
  3,
  4,
  5,
  6,
  4,
  6,
  7,
  8,
  9,
  10,
  8,
  10,
  11,
  12,
  13,
  14,
  12,
  14,
  15,
  16,
  17,
  18,
  16,
  18,
  19,
  20,
  21,
  22,
  20,
  22,
  23
]);
function createBoxData(options = 1) {
  let dimensions;
  if (typeof options === "number") {
    dimensions = [options, options, options];
  } else {
    const { size = 1, width = size, height = size, depth = size } = options;
    dimensions = [width, height, depth];
  }
  const positions = new F32(72);
  for (let index = 0; index < positions.length; index++) {
    const sign = BOX_POSITION_SIGNS[index >> 5] >>> (index & 31) & 1;
    positions[index] = (sign - 0.5) * dimensions[index % 3];
  }
  return {
    positions,
    normals: BOX_NORMALS.slice(),
    uvs: BOX_UVS.slice(),
    indices: BOX_INDICES.slice(),
    vertexCount: 24,
    indexCount: 36
  };
}

// src/mesh/create-torus.ts
init_typed_arrays();
function createTorusData(opts = {}) {
  const diameter = opts.diameter ?? 1;
  const thickness = opts.thickness ?? 0.5;
  const tessellation = opts.tessellation ?? 16;
  const R = diameter / 2;
  const r = thickness / 2;
  const stride = tessellation + 1;
  const vertexCount = stride * stride;
  const indexCount = stride * stride * 6;
  const positions = new F32(vertexCount * 3);
  const normals = new F32(vertexCount * 3);
  const uvs = new F32(vertexCount * 2);
  const indices = new U32(indexCount);
  const TWO_PI = Math.PI * 2;
  let vi = 0;
  let ui = 0;
  let ii = 0;
  for (let i = 0; i <= tessellation; i++) {
    const outerAngle = i * TWO_PI / tessellation - Math.PI / 2;
    const cosOuter = Math.cos(outerAngle);
    const sinOuter = Math.sin(outerAngle);
    for (let j = 0; j <= tessellation; j++) {
      const innerAngle = j * TWO_PI / tessellation + Math.PI;
      const dx = Math.cos(innerAngle);
      const dy = Math.sin(innerAngle);
      const px = dx * r;
      const x = (px + R) * cosOuter;
      const y = dy * r;
      const z = -(px + R) * sinOuter;
      positions[vi] = x;
      positions[vi + 1] = y;
      positions[vi + 2] = z;
      normals[vi] = dx * cosOuter;
      normals[vi + 1] = dy;
      normals[vi + 2] = -dx * sinOuter;
      vi += 3;
      uvs[ui] = i / tessellation;
      uvs[ui + 1] = 1 - j / tessellation;
      ui += 2;
      const nextI = (i + 1) % stride;
      const nextJ = (j + 1) % stride;
      indices[ii++] = i * stride + j;
      indices[ii++] = i * stride + nextJ;
      indices[ii++] = nextI * stride + j;
      indices[ii++] = i * stride + nextJ;
      indices[ii++] = nextI * stride + nextJ;
      indices[ii++] = nextI * stride + j;
    }
  }
  return { positions, normals, uvs, indices };
}

// src/mesh/create-cylinder.ts
init_typed_arrays();
function createCylinderData(options = {}) {
  const height = options.height ?? 2;
  let diameterTop = options.diameterTop === 0 ? 0 : options.diameterTop ?? options.diameter ?? 1;
  let diameterBottom = options.diameterBottom === 0 ? 0 : options.diameterBottom ?? options.diameter ?? 1;
  if (diameterTop === 0) {
    diameterTop = 1e-5;
  }
  if (diameterBottom === 0) {
    diameterBottom = 1e-5;
  }
  const tessellation = Math.max(3, (options.tessellation ?? 24) | 0);
  const subdivisions = Math.max(1, (options.subdivisions ?? 1) | 0);
  const arc = 1;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const angleStep = Math.PI * 2 * arc / tessellation;
  const tan = (diameterBottom - diameterTop) / 2 / height;
  for (let i = 0; i <= subdivisions; i++) {
    const h = i / subdivisions;
    const radius = (h * (diameterTop - diameterBottom) + diameterBottom) / 2;
    for (let j = 0; j <= tessellation; j++) {
      const angle = j * angleStep;
      const rvx = Math.cos(-angle) * radius;
      const rvy = -height / 2 + h * height;
      const rvz = Math.sin(-angle) * radius;
      let nx;
      let ny;
      let nz;
      if (options.diameterTop === 0 && i === subdivisions) {
        const base = normals.length - (tessellation + 1) * 3;
        nx = normals[base];
        ny = normals[base + 1];
        nz = normals[base + 2];
      } else {
        nx = rvx;
        nz = rvz;
        ny = Math.sqrt(nx * nx + nz * nz) * tan;
        const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= invLen;
        ny *= invLen;
        nz *= invLen;
      }
      positions.push(rvx, rvy, rvz);
      normals.push(nx, ny, nz);
      uvs.push(j / tessellation, h);
    }
  }
  const e = tessellation;
  for (let s = 0; s < subdivisions; s++) {
    for (let j = 0; j < tessellation; j++) {
      const i0 = s * (e + 1) + j;
      const i1 = (s + 1) * (e + 1) + j;
      const i2 = s * (e + 1) + (j + 1);
      const i3 = (s + 1) * (e + 1) + (j + 1);
      indices.push(i0, i1, i2);
      indices.push(i3, i2, i1);
    }
  }
  const createCap = (isTop) => {
    const radius = isTop ? diameterTop / 2 : diameterBottom / 2;
    if (radius === 0) {
      return;
    }
    const vbase = positions.length / 3;
    const offset = isTop ? height / 2 : -height / 2;
    positions.push(0, offset, 0);
    normals.push(0, isTop ? 1 : -1, 0);
    uvs.push(0.5, 0.5);
    for (let i = 0; i <= tessellation; i++) {
      const angle = Math.PI * 2 * i * arc / tessellation;
      const cos = Math.cos(-angle);
      const sin = Math.sin(-angle);
      positions.push(cos * radius, offset, sin * radius);
      normals.push(0, isTop ? 1 : -1, 0);
      uvs.push(cos * 0.5 + 0.5, sin * 0.5 + 0.5);
    }
    for (let i = 0; i < tessellation; i++) {
      if (!isTop) {
        indices.push(vbase, vbase + (i + 1), vbase + (i + 2));
      } else {
        indices.push(vbase, vbase + (i + 2), vbase + (i + 1));
      }
    }
  };
  createCap(false);
  createCap(true);
  return {
    positions: new F32(positions),
    normals: new F32(normals),
    uvs: new F32(uvs),
    indices: new U32(indices)
  };
}

// src/mesh/create-capsule.ts
init_typed_arrays();
function createCapsuleData(options = {}) {
  const subdivisions = Math.max(options.subdivisions ? options.subdivisions : 2, 1) | 0;
  const tessellation = Math.max(options.tessellation ? options.tessellation : 16, 3) | 0;
  const height = Math.max(options.height ? options.height : 1, 0);
  const radius = Math.max(options.radius ? options.radius : 0.25, 0);
  const capDetail = Math.max(options.capSubdivisions ? options.capSubdivisions : 6, 1) | 0;
  const radialSegments = tessellation;
  const heightSegments = subdivisions;
  const radiusTop = Math.max(options.radiusTop ? options.radiusTop : radius, 0);
  const radiusBottom = Math.max(options.radiusBottom ? options.radiusBottom : radius, 0);
  const heightMinusCaps = height - (radiusTop + radiusBottom);
  const thetaStart = 0;
  const thetaLength = 2 * Math.PI;
  const capsTopSegments = Math.max(options.topCapSubdivisions ? options.topCapSubdivisions : capDetail, 1);
  const capsBottomSegments = Math.max(options.bottomCapSubdivisions ? options.bottomCapSubdivisions : capDetail, 1);
  const alpha = Math.acos((radiusBottom - radiusTop) / height);
  let indices = [];
  const vertices = [];
  const normals = [];
  const uvs = [];
  let index = 0;
  const indexArray = [];
  const halfHeight = heightMinusCaps * 0.5;
  const pi2 = Math.PI * 0.5;
  let x;
  let y;
  const cosAlpha = Math.cos(alpha);
  const sinAlpha = Math.sin(alpha);
  const coneLengthX = radiusTop * sinAlpha - radiusBottom * sinAlpha;
  const coneLengthY = halfHeight + radiusTop * cosAlpha - (-halfHeight + radiusBottom * cosAlpha);
  const coneLength = Math.sqrt(coneLengthX * coneLengthX + coneLengthY * coneLengthY);
  const vl = radiusTop * alpha + coneLength + radiusBottom * (pi2 - alpha);
  let v = 0;
  for (y = 0; y <= capsTopSegments; y++) {
    const indexRow = [];
    const a = pi2 - alpha * (y / capsTopSegments);
    v += radiusTop * alpha / capsTopSegments;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const ringRadius = cosA * radiusTop;
    for (x = 0; x <= radialSegments; x++) {
      const u = x / radialSegments;
      const theta = u * thetaLength + thetaStart;
      const sinTheta = Math.sin(theta);
      const cosTheta = Math.cos(theta);
      vertices.push(ringRadius * sinTheta, halfHeight + sinA * radiusTop, ringRadius * cosTheta);
      normals.push(cosA * sinTheta, sinA, cosA * cosTheta);
      uvs.push(u, 1 - v / vl);
      indexRow.push(index);
      index++;
    }
    indexArray.push(indexRow);
  }
  const coneHeight = height - radiusTop - radiusBottom + cosAlpha * radiusTop - cosAlpha * radiusBottom;
  const slope = sinAlpha * (radiusBottom - radiusTop) / coneHeight;
  for (y = 1; y <= heightSegments; y++) {
    const indexRow = [];
    v += coneLength / heightSegments;
    const ringRadius = sinAlpha * (y * (radiusBottom - radiusTop) / heightSegments + radiusTop);
    for (x = 0; x <= radialSegments; x++) {
      const u = x / radialSegments;
      const theta = u * thetaLength + thetaStart;
      const sinTheta = Math.sin(theta);
      const cosTheta = Math.cos(theta);
      vertices.push(ringRadius * sinTheta, halfHeight + cosAlpha * radiusTop - y * coneHeight / heightSegments, ringRadius * cosTheta);
      const inv = 1 / Math.sqrt(sinTheta * sinTheta + slope * slope + cosTheta * cosTheta);
      normals.push(sinTheta * inv, slope * inv, cosTheta * inv);
      uvs.push(u, 1 - v / vl);
      indexRow.push(index);
      index++;
    }
    indexArray.push(indexRow);
  }
  for (y = 1; y <= capsBottomSegments; y++) {
    const indexRow = [];
    const a = pi2 - alpha - (Math.PI - alpha) * (y / capsBottomSegments);
    v += radiusBottom * alpha / capsBottomSegments;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const ringRadius = cosA * radiusBottom;
    for (x = 0; x <= radialSegments; x++) {
      const u = x / radialSegments;
      const theta = u * thetaLength + thetaStart;
      const sinTheta = Math.sin(theta);
      const cosTheta = Math.cos(theta);
      vertices.push(ringRadius * sinTheta, -halfHeight + sinA * radiusBottom, ringRadius * cosTheta);
      normals.push(cosA * sinTheta, sinA, cosA * cosTheta);
      uvs.push(u, 1 - v / vl);
      indexRow.push(index);
      index++;
    }
    indexArray.push(indexRow);
  }
  for (x = 0; x < radialSegments; x++) {
    for (y = 0; y < capsTopSegments + heightSegments + capsBottomSegments; y++) {
      const i1 = indexArray[y][x];
      const i2 = indexArray[y + 1][x];
      const i3 = indexArray[y + 1][x + 1];
      const i4 = indexArray[y][x + 1];
      indices.push(i1, i2, i4);
      indices.push(i2, i3, i4);
    }
  }
  indices = indices.reverse();
  return {
    positions: new F32(vertices),
    normals: new F32(normals),
    uvs: new F32(uvs),
    indices: new U32(indices)
  };
}

// src/mesh/mesh-factories.ts
function createMeshFromData(engine, name, positions, normals, indices, uvs, uvs2, tangents, colors) {
  const [min, max] = computeAabb(positions);
  const mesh = initMeshTransform({
    name,
    material: null,
    receiveShadows: false,
    boundMin: isFinite(min[0]) ? min : void 0,
    boundMax: isFinite(max[0]) ? max : void 0,
    _gpu: uploadMeshToGPU(engine, positions, normals, indices, uvs, uvs2, tangents, colors),
    _cpuPositions: positions,
    _cpuNormals: normals,
    _cpuUvs: uvs,
    _cpuUv2s: uvs2,
    _cpuTangents: tangents,
    _cpuColors: colors,
    _cpuIndices: indices
  });
  engine._dlr?.m(mesh, uvs2, tangents, colors, indices, "uint32");
  return mesh;
}

// src/texture/solid-texture.ts
init_typed_arrays();
init_gpu_flags();
init_texture_acquire();
function createSolidTexture2D(engine, r, g, b, a = 1) {
  const device = engine._device;
  const texture = device.createTexture({
    size: { width: 1, height: 1 },
    format: "rgba8unorm",
    usage: TU.TEXTURE_BINDING | TU.COPY_DST
  });
  const data = new U8([Math.round(r * 255), Math.round(g * 255), Math.round(b * 255), Math.round(a * 255)]);
  device.queue.writeTexture({ texture }, data, { bytesPerRow: 4, rowsPerImage: 1 }, { width: 1, height: 1 });
  const sampler = getBilinearSampler(engine);
  const tex = { texture, view: texture.createView(), sampler, width: 1, height: 1 };
  engine._dlr?.s(tex, r, g, b, a);
  acquireTexture(tex);
  return tex;
}

// src/material/pbr/pbr-material.ts
init_pbr_pipeline();

// src/material/pbr/pbr-group-builder.ts
var _pbrGroupBuilder = null;
function getPbrGroupBuilder() {
  if (_pbrGroupBuilder) {
    return _pbrGroupBuilder;
  }
  const builder = async (scene, meshes) => {
    const envTex = scene._envTextures;
    const renderableMod = await Promise.resolve().then(() => (init_pbr_renderable(), pbr_renderable_exports));
    const result = await renderableMod.buildPbrRenderables(scene, meshes, envTex);
    builder._rebuildSingle = result.rebuildSingle;
    return result;
  };
  builder._materialFamily = "pbr";
  return _pbrGroupBuilder = builder;
}

// src/material/pbr/pbr-material.ts
function createPbrMaterial(props) {
  _installPbrFallbackResolver((engine) => engine._pbrFallbackTex ??= createSolidTexture2D(engine, 1, 1, 1));
  return {
    ...props,
    _buildGroup: getPbrGroupBuilder(),
    _uboVersion: 0
  };
}

// src/material/pbr/fragments/unlit-fragment.ts
init_wgsl();
var PBR2_HAS_UNLIT = 1 << 8;
function createUnlitFragment(hasIbl) {
  const assign = wgsl`color = baseColor * material.unlitColor;`;
  return {
    _id: "unlit",
    _dependencies: hasIbl ? ["ibl"] : void 0,
    _uboFields: [
      { _name: "unlitColor", _type: "vec3<f32>" },
      { _name: "_unlitColorPad", _type: "f32" }
    ],
    _fragmentSlots: hasIbl ? { AI: assign } : { NI: assign }
  };
}
function writeUnlitUBO(data, material, offsets) {
  if (!material._unlit || !offsets.has("unlitColor")) {
    return;
  }
  const off = offsets.get("unlitColor") / 4;
  const tint = material._unlitColor ?? [1, 1, 1];
  data[off] = tint[0];
  data[off + 1] = tint[1];
  data[off + 2] = tint[2];
}
var pbrExt4 = {
  id: "unlit",
  phase: "fragment",
  detect(mat) {
    return mat._unlit ? { f: 0, f2: PBR2_HAS_UNLIT } : { f: 0, f2: 0 };
  },
  frag(ctx) {
    if (!(ctx._features2 & PBR2_HAS_UNLIT)) {
      return null;
    }
    return createUnlitFragment(ctx._hasIbl);
  },
  writeUbo: writeUnlitUBO
};

// src/material/pbr/set-unlit.ts
init_pbr_flags();
function setPbrUnlit(mat, unlitColor) {
  mat._unlit = true;
  if (unlitColor) {
    mat._unlitColor = unlitColor;
  }
  _registerPbrExt(pbrExt4);
}

// src/texture/dynamic-texture.ts
init_gpu_flags();
init_texture_acquire();

// src/texture/generate-mipmaps.ts
init_gpu_flags();
init_wgsl();
var BLIT_SHADER = wgsl`@group(0)@binding(0)var t:texture_2d<f32>;@group(0)@binding(1)var s:sampler;
struct V{@builtin(position)p:vec4f,@location(0)u:vec2f};
@vertex fn vs(@builtin(vertex_index)i:u32)->V{let p=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3))[i];return V(vec4f(p,0,1),p*vec2f(.5,-.5)+.5);}
@fragment fn fs(v:V)->@location(0)vec4f{return textureSample(t,s,v.u);}`;
var pipelineCache = null;
var shaderModule = null;
var linearSampler = null;
var bindGroupLayout = null;
var cachedDevice = null;
function clearCache() {
  pipelineCache?.clear();
  pipelineCache = null;
  shaderModule = null;
  linearSampler = null;
  bindGroupLayout = null;
  cachedDevice = null;
}
function ensureResources(engine) {
  const device = engine._device;
  if (device !== cachedDevice) {
    clearCache();
    cachedDevice = device;
  }
  shaderModule ??= device.createShaderModule({ code: BLIT_SHADER });
  linearSampler ??= getBilinearSampler(engine);
  bindGroupLayout ??= device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: SS.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 1, visibility: SS.FRAGMENT, sampler: {} }
    ]
  });
}
function getPipeline(engine, format) {
  const device = engine._device;
  ensureResources(engine);
  pipelineCache ??= /* @__PURE__ */ new Map();
  let pipeline = pipelineCache.get(format);
  if (!pipeline) {
    pipeline = device.createRenderPipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
      vertex: { module: shaderModule, entryPoint: "vs" },
      fragment: { module: shaderModule, entryPoint: "fs", targets: [{ format }] },
      primitive: { topology: "triangle-list" }
    });
    pipelineCache.set(format, pipeline);
  }
  return pipeline;
}
function generateMipmaps(engine, texture, face) {
  const device = engine._device;
  const encoder = device.createCommandEncoder();
  recordMipmaps(engine, texture, encoder, face);
  device.queue.submit([encoder.finish()]);
}
function recordMipmaps(engine, texture, encoder, face) {
  if (texture.mipLevelCount <= 1) {
    return;
  }
  const device = engine._device;
  const pipeline = getPipeline(engine, texture.format);
  const vp = face != null ? { dimension: "2d", baseArrayLayer: face, arrayLayerCount: 1 } : {};
  for (let mip = 1; mip < texture.mipLevelCount; mip++) {
    const srcView = texture.createView({ baseMipLevel: mip - 1, mipLevelCount: 1, ...vp });
    const dstView = texture.createView({ baseMipLevel: mip, mipLevelCount: 1, ...vp });
    const bindGroup = device.createBindGroup({
      layout: bindGroupLayout,
      entries: [
        { binding: 0, resource: srcView },
        { binding: 1, resource: linearSampler }
      ]
    });
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: dstView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } }]
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
  }
}

// src/texture/mip-count.ts
function mipLevelCount(width, height) {
  return Math.floor(Math.log2(Math.max(width, height))) + 1;
}

// src/texture/dynamic-texture.ts
function createDynamicTexture(engine, width, height, options = {}) {
  if (width < 1 || height < 1) {
    throw new Error(`createDynamicTexture: width/height must be >= 1 (got ${width}x${height})`);
  }
  const device = engine._device;
  const mipMaps = options.mipMaps ?? false;
  const format = options.srgb ? "rgba8unorm-srgb" : "rgba8unorm";
  const levels = mipMaps ? mipLevelCount(width, height) : 1;
  const texture = device.createTexture({
    size: { width, height },
    format,
    mipLevelCount: levels,
    usage: TU.TEXTURE_BINDING | TU.COPY_DST | TU.RENDER_ATTACHMENT
  });
  const samplerDesc = {
    addressModeU: options.addressModeU ?? "clamp-to-edge",
    addressModeV: options.addressModeV ?? "clamp-to-edge",
    minFilter: options.minFilter ?? "linear",
    magFilter: options.magFilter ?? "linear",
    mipmapFilter: mipMaps ? "linear" : "nearest"
  };
  const sampler = getOrCreateSampler(engine, samplerDesc);
  const tex = { texture, view: texture.createView(), sampler, width, height };
  acquireTexture(tex);
  engine._dlr?.dt(tex, width, height, format, levels, samplerDesc);
  return tex;
}
function updateDynamicTexture(engine, tex, source, opts = {}) {
  const invertY = opts.invertY ?? true;
  const premultipliedAlpha = opts.premultiplyAlpha ?? false;
  engine._device.queue.copyExternalImageToTexture({ source, flipY: invertY }, { texture: tex.texture, premultipliedAlpha }, [tex.width, tex.height]);
  engine._updateCapturedDynamicTexture?.(tex, source, invertY, premultipliedAlpha);
  if (tex.texture.mipLevelCount > 1) {
    generateMipmaps(engine, tex.texture);
  }
}

// zz-entry.ts
init_texture_release();
init_wgsl();
export {
  addTask,
  addToScene,
  createBoxData,
  createCapsuleData,
  createCustomPostProcessTask,
  createCylinderData,
  createDynamicTexture,
  createEngine,
  createFreeCamera,
  createHemisphericLight,
  createMeshFromData,
  createPbrMaterial,
  createPcfSpotlightShadowGenerator,
  createPointLight,
  createRenderTarget,
  createRenderTask,
  createSceneContext,
  createSphereData,
  createSpotLight,
  createTorusData,
  createTransformNode,
  disposeEngine,
  disposeRenderTarget,
  disposeScene,
  registerSceneWithShadowSupport,
  releaseTexture,
  renderFrame,
  setEngineSize,
  setFog,
  setLightIntensity,
  setPbrUnlit,
  setShadowTaskCasterMeshes,
  updateDynamicTexture,
  wgsl
};
