# People

## dutch.glb

Dutch the guard. He's Security_Male_01 from Microsoft Rocketbox, https://github.com/microsoft/Microsoft-Rocketbox, commit 0943055db6ec570bcef9f2c8b41c9e5467c808f9. Copyright (c) 2020 Microsoft, MIT license, see LICENSE. Keep the LICENSE with him wherever he goes.

- 861,148 bytes, 9,515 triangles, 81 bones, 1.83 meters tall, feet at 0, facing +Z
- sha256 3f209c7a247cb7491bb4037133016f028b0159bbd7d81fc4a5b1abd73821b4e1

| Move | Rocketbox file | Length |
|---|---|---|
| idle | m_idle_neutral_01 | 11.67 s |
| look | m_idle_look_around_01 | 4.63 s |
| walk | m_walk_neutral_01 | 1.2 s, 1.214 m a loop |
| talk | m_gestic_talk_neutral_01, first 10 s of 35.6 | 10 s |

What we changed: FBX and TGA turned into one GLB, centimeters into meters, repeated corners merged, pictures shrunk from 2048 to 1024 (body), 768 (head) and 512 (equipment) and saved as JPEG, the shine pictures left out, the moves cut to 15 poses a second (walk 30), the walk made to stay on the spot, and the end of each move blended into its start. His looks and clothes weren't changed.

To make him again: open read_rocketbox.html in a browser with the FBX files under /raw and three.js 0.188.0's example files under /js, save window.out as dump.json, then run make_dutch.py.
