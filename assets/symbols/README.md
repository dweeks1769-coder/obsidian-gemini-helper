# Button pictures

- `wave-*`, `vault-*` and `table-workbench`: our own, drawn by Claude for Darren, Dec 30, 2026.
- `vault-simple-*`, `maptable-*` and `house-plain-*`: our own too, second round, same day. The plain houses aren't Apple's artwork.
- The other `house-*` and `table-toolbox`: Microsoft Fluent Emoji, MIT license, in the file beside this one.

After changing a picture, run `node scripts/bundle-symbols.mjs`. It writes them into `src/ui/symbolPictures.ts`, since only main.js, manifest.json and styles.css reach the phone.
