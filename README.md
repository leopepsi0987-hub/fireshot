# FireShot
Free Fire style 3D battle royale (three.js). Procedural models and textures, icons generated with an image model.
Run: `npm install && npm run dev` (or `npm run build` then serve `dist/`).
Desktop: WASD, mouse, click shoot, R reload, Space jump, Shift sprint. Touch: left stick, drag right side to aim, buttons.

## Mixamo assets
The soldier model and animations come from Mixamo (Adobe) and are NOT in this repo (Mixamo terms forbid redistributing the raw files). Put your own downloads in `public/mixamo/`: `vanguard.fbx` (character, with skin) and `idle.fbx`, `run.fbx`, `fire.fbx`, `die.fbx` (animations, without skin; Rifle Idle, Rifle Run, Firing Rifle, Rifle Run To Dying). The hosted game bundles them as part of the game.

## v2 (lobby update)
- Landscape only, fullscreen on Play, real download progress screen, then a lobby (profile, 4 characters, 6 dances).
- Characters: Vanguard, X-Bot, Michelle, Robo. Third-person camera (V toggles first person), G to dance, Space jump.
- Animations: idle, walk, run, jump, death, dances. Music and sound effects are synthesized with WebAudio (no audio files).
- All UI icons were generated with an image generation tool.
- Assets not in this repo: `public/mixamo/*` (Mixamo, see terms) and Soldier/Xbot/Michelle glb (run `scripts/fetch-models.sh`). The live build on gh-pages includes them.
