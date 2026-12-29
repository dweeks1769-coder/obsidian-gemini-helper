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

## The other five, and the shared moves

All from Microsoft Rocketbox at the same commit as Dutch. Copyright (c) 2020 Microsoft, MIT license, see LICENSE.

| File | Rocketbox name | Bytes | Triangles | Height | sha256 |
|---|---|---|---|---|---|
| worker.glb | Construction_Male_01 | 789,192 | 10,260 | 1.85 m | a4cb389fac711b5c89bc730d0a1d31649b8434bb1a0e2ea9fbfcc97a04fe4538 |
| medic.glb | Medical_Female_01 | 540,508 | 8,328 | 1.74 m | c67aeef05e7265ed9c3774d21ed38608aa44f4cf45e8e2b4b91e324149037190 |
| soldier.glb | Military_Male_01 | 909,644 | 15,387 | 1.84 m | 836508a75c178b9206ebfa7426a07a43d829500cad52af1b176088ac5c94042e |
| older-man.glb | Male_Adult_03 | 563,304 | 6,994 | 1.81 m | d31b5c8adee18186a383401f45c35d75107c69bc2fdba35f61ee3ab329ee0294 |
| woman.glb | Female_Adult_04 | 651,480 | 9,284 | 1.76 m | 9ff3a4dc06e5c00711d10071c06a6a1847aff495d3612ed40f669e8a9634072f |
| moves-men.glb | see below | 1,018,880 | | | 864779742cc7c8410ece3905d9e6eb5783a129a8cb2a6345dfc488b72de02d60 |
| moves-women.glb | see below | 979,884 | | | 973427f0b5637431b3509bee4a032464128305adc70b1e2b4725d631b2efc4cc |

Every Rocketbox man has the same 81 bones in the same places, and so does every woman. So the people carry no moves of their own: moves-men.glb works on every man, Dutch too, and moves-women.glb works on every woman.

| Move | Men (m_) | Women (f_) |
|---|---|---|
| idle | idle_neutral_01 | idle_neutral_01 |
| look | idle_look_around_01 | idle_look_around_01 |
| walk | walk_neutral_01, 1.214 m a loop | walk_neutral_01, 1.456 m a loop |
| run | run_neutral_01, 2.112 m a loop | run_neutral_01, 2.12 m a loop |
| limp | walk_bruised, 1.806 m a loop | walk_injured, 1.299 m a loop |
| crouch | crouch_in, crouch_idle, crouch_out joined | the same three |
| sit | sit_chair_idle_neutral_01, 10 s from 10.67 | the same, 10 s from 17.67 |
| talk | gestic_talk_neutral_01, first 10 s | the same |
| listen | gestic_listen_neutral_01, first 10 s | the same |
| laugh | gestic_laugh_loud, first 10 s | the same |
| argue | gestic_talk_angry_01, 10 s from 19.67 | the same, 10 s from 22 |
| knock | knock_door | knock_door |
| left, right | turn_left_90, turn_right_90 | the same |

What we changed is the same as for Dutch, plus: hair and mesh pictures are small see-through PNGs, the older man's loose hair strands are left out, and walk, run, limp and the turns stay on the spot. Each of those keeps a note in its extras: `stride` is the meters one loop covers, `turn` is how far it turns in radians, and `reach` is how far in front the knuckles land.

To make them again: serve read_people.html with the FBX files under /raw and three.js 0.188.0 under /three and /js, run dump_people.py, then make_people.py.
