# LittleJS 1.31.9, our own copy

Copied from https://github.com/KilledByAPixel/LittleJS, commit 89577c21ee0f38c7a3d045cb13b3ac388d93f3b5 (MIT license, see LICENSE). Locked: it only changes when we change it here.

`littlejs.min.txt` is their `dist/littlejs.min.js`, byte for byte. It ends in `.txt` so the build carries it as words instead of running it: LittleJS has no off switch, so the test room starts it inside a throwaway window. `littlejs.d.ts` is ours, and lists only the parts the room uses.
