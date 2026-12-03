# Titan Wall: Build & Survive

Made by Rualic Games. Gather graut, sand and bricks in the jungle, mix mortar, build houses, buy land and wall it in
before the titans come. Version 9.0.0 (the successor of Graut Simulator v8; same Android app ID, so installs update and saves carry over).

## Play in a browser
    npm install
    npm run dev
    npm test          # unit tests for the rules (time, land, walls, waves, titan AI)

## Build the Android APK
Push to `main`. GitHub Actions runs the tests, builds `TitanWall.apk`, attaches it to the run and to a new Release.

## How the game works
- **Time**: 1 game day = 2 real minutes (HUD: `Day X/15` + sun/moon bar). 1 game hour = 5 real seconds. Time and the wave timer pause in the background and are saved.
- **Land**: you start with one fenced plot (mixer + first house plot). Tap a glowing plot, or stand still on it, to buy it. Price rises about 1.6x each time (100, 160, 255, 410 ...). Max 16 plots. Each new plot adds 4 house plots and more wall edges.
- **Walls**: every outer edge of your land is a segment of 4 blocks (1 mortar + 2 bricks each, auto-built when you stand next to it). Open edges are red dashed lines on the ground and on the minimap. The player can walk through walls (gates); titans cannot.
- **Titans**: every 5 real minutes a wave of 1-2 titans (more as days pass) appears in the jungle for about 90 s. Wanderer: random path. Hunter: chases you inside 26 m. Breaker: walks to the weakest wall and pounds it. Warning 8 s before: horn, screen-edge flash, red minimap dots, banner.
- A titan touching you: you respawn at home, lose half of the bag (not coins), 5 s protection. Coins, houses, land, upgrades and walls are never lost.
- A titan that reaches an open edge walks in and hunts you. Breakers can crack one block of a built wall after pounding it for a while (Wood 14 s, Stone 26 s, Reinforced 50 s).
- **Deadline**: finish every edge by the end of Day 15. Warnings on Day 10, 13 and 14; the HUD always shows `Wall X/Y, N days left`. Missing it: titans breach every open edge (up to 8) and hunt you until the wall is finished (success) or you die (they withdraw and you get 3 more days). Success: bonus coins, next wall tier unlocked (Wood > Stone > Reinforced, bought with coins in Upgrades), next 15-day cycle with a harder first wave.

## Project layout
- `src/main.js`: scene, HUD, audio, controls, game loop
- `src/logic.js`: pure rules (time, land grid, wall edges, waves, deadline, save migration)
- `src/titans.js`: pure titan behaviour (no allocations while stepping)
- `src/icons.js`: vector icon set (inline SVG, no emoji)
- `public/logo.svg`, `public/icon-512.png`, `assets/icon-512.png`: logo and app icon
- `tests/`: `logic.test.mjs` (run by `npm test`), plus the smoke and layout scripts used during development (`smoke.mjs`, `layout.mjs`, `stubs/`)

## Changelog

### v9.0.0 - Titan Wall: Build & Survive
- Rebrand: new name, credits, README, workflow release name, package name, new vector logo. App ID unchanged
- Time system: 2-minute days, 5-second hours, Day X/15 HUD with sun/moon bar, day/night lighting
- Land expansion: grid of plots, glowing buyable outlines with price, tap or stand still to buy, max 16 plots
- Walls: segments on every outer edge, per-segment and total progress, red dashed open edges (ground + minimap), wall tiers
- Titans: Wanderer, Hunter, Breaker; stomp camera shake; wave warning; death and respawn rules; despawn when far or after the wave
- 15-day deadline with breach, warnings, bonus coins, tier unlock, next cycle
- HUD: new status row (day, wall, wave/danger), edge flash, banners, death and deadline screens, 4 new achievements and new stats
- Audio: generated rumble, stomp, death and warning horn; every sound source is stopped when the app goes to the background
- Performance: houses, walls, fence, dashes and trees are instanced; FX are pooled; no allocations in the main loop
- Save: same key, new fields get defaults. Old saves get enough land for the houses they already built (walls for that land are not pre-built)

### v8 (Graut Simulator)
- Camera: drag anywhere on the screen to turn and tilt, pinch with two fingers to zoom (mouse: drag and wheel). No buttons. Movement follows the camera, and the minimap turns with it
- Screen rotation: the app now works in portrait and landscape (Android build uses fullSensor orientation)
- UI rebuilt so nothing overlaps in either orientation: one grid for the top stack, joystick and minimap sized per orientation, safe-area aware sheets
- Music, effects and the mixer loop stop when the app goes to the background or is closed (AudioContext is suspended via @capacitor/app events), and resume on return

### v7
- Landscape orientation on Android, with a landscape HUD layout that respects phone notches
- Credits screen (Settings > Credits): made by Rualic Games

### v6
- New app logo: "GRAUT / SIMULATOR" title with a purple worker, bricks and plank background

### v5
- Settings sheet (side button) with effects volume slider (default 150%, up to 200%), sound and music toggles
- Guide arrow can be turned off in Settings
- Sound and music buttons moved into Settings, leaving four side buttons
- Stats tracking (graut, sand, bricks, mortar, blocks, houses, lucky hits)
- Six achievements with in-game popups
- Reset progress (tap twice to confirm; keeps sound and arrow settings)

### v4
- Android build installs ImageMagick so the app icon step works on GitHub runners
- Version bump to 4.0.0

### v3
- Emoji replaced with vector icons throughout the HUD, tutorial, upgrades and messages
- Redesigned HUD, side buttons, objective banner, mixer and house panels
- Minimap now stays in its corner (it was being pulled to the top-left by a canvas rule)
- Upgrade buttons work when tapping the icon inside them
- New app icon
- Save data is kept: same save key as v2, so existing progress carries over
