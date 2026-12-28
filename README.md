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
| `tools/` | Python scripts that generate the character and textures |

## Credits
- Body mesh, morph targets, rig weights and base skin photo texture: MakeHuman community assets, CC0. The skin came from the older 1.1.1 package, whose file headers still say AGPL; the project's current licence places its bundled assets, textures included, under CC0.
- three.js (MIT), including the example floorboard and brick textures, regraded.
- Everything else (hair, gown, expressions mix, furniture, wallpaper, sound, story) was made for this game.
