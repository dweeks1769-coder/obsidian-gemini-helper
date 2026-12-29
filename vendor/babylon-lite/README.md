# Babylon Lite 1.48.0, our own copy

Built from https://github.com/BabylonJS/Babylon-Lite, tag `npm-lite-v1.48.0`, commit `c0f7468ef0a1c29d108b9a8ecc665f1cbce7ded7` (Apache License 2.0, see LICENSE). Locked: it only changes when we change it here.

`babylon-lite.js` is not the file the makers publish. We changed two things: it holds only the parts listed in `entry.txt`, joined into one file, and it is built right-handed, so the room uses the same directions as the other engines. None of the outside helpers in the full package (Recast, Manifold, Text Shaper, Navcat) are in it.

It runs on WebGPU only. To make it again, or to add a part to it, put `entry.txt` in `packages/babylon-lite` of that tag as `entry.ts`, and run this there:

    esbuild entry.ts --bundle --format=esm --target=es2022 --conditions=babylon-lite-rh,module --define:__BL_VERSION__='"1.48.0"' --loader:.wgsl=text --legal-comments=inline --outfile=babylon-lite.js
