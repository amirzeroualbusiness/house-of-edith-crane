# The House of Edith Crane

First-person 3D horror game for the browser (desktop and phone). No build step.

Run it locally: `python3 -m http.server 8000` in this folder, then open http://localhost:8000

| File | What it holds |
| --- | --- |
| `js/main.js` | Player, puzzles, notes, difficulty (`DIFF`), lighting, menus |
| `js/ai.js` | Edith's behaviour: patrol, listen, investigate, search, chase |
| `js/world.js` | Rooms, furniture, doors, hiding places, pathfinding |
| `js/edith.js` | Her body, face, lantern and animation |
| `js/audio.js` | All sound, synthesised live |
| `tools/` | Python scripts that generate the character and textures, and `package.sh`, which makes the itch.io zip |
| `store/` | itch.io cover, screenshots and page text |

## Credits
- Body mesh, morph targets and rig weights: MakeHuman community assets, CC0.
- three.js, MIT licence (`vendor/three-LICENSE.txt`).
- Fonts: IM Fell English by Igino Marini and Alegreya Sans by The Alegreya Sans Project Authors, SIL Open Font License (`fonts/`).
- Everything else (skin, hair, gown, all textures, furniture, sound, story) was made for this game.
