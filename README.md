# Graut Simulator v8

Collect graut (cement), sand and bricks in the jungle, mix mortar, and build houses.

## Play in a browser
    npm install
    npm run dev

## Build the Android APK
Push to `main`. GitHub Actions builds `GrautSimulator.apk`, which is attached to the run
(Actions artifact) and to a new Release.

## Project layout
- `src/main.js`: game logic, 3D scene, HUD
- `src/icons.js`: vector icon set (all icons are inline SVG, no emoji)
- `public/icon-512.png`: app icon source (used for the favicon and the Android launcher icon)
- `public/sounds/`: sound effects
- `.github/workflows/build-apk.yml`: APK build pipeline

## Changes in v8
- Camera: drag anywhere on the screen to turn and tilt, pinch with two fingers to zoom (mouse: drag and wheel). No buttons. Movement follows the camera, and the minimap turns with it
- Screen rotation: the app now works in portrait and landscape (Android build uses fullSensor orientation)
- UI rebuilt so nothing overlaps in either orientation: one grid for the top stack, joystick and minimap sized per orientation, safe-area aware sheets
- Music, effects and the mixer loop stop when the app goes to the background or is closed (AudioContext is suspended via @capacitor/app events), and resume on return

## Changes in v7
- Landscape orientation on Android, with a landscape HUD layout that respects phone notches
- Credits screen (Settings > Credits): made by Rualic Games

## Changes in v6
- New app logo: "GRAUT / SIMULATOR" title with a purple worker, bricks and plank background

## Changes in v5
- Settings sheet (side button) with effects volume slider (default 150%, up to 200%), sound and music toggles
- Guide arrow can be turned off in Settings
- Sound and music buttons moved into Settings, leaving four side buttons
- Stats tracking (graut, sand, bricks, mortar, blocks, houses, lucky hits)
- Six achievements with in-game popups
- Reset progress (tap twice to confirm; keeps sound and arrow settings)

## Changes in v4
- Android build installs ImageMagick so the app icon step works on GitHub runners
- Version bump to 4.0.0

## Changes in v3
- Emoji replaced with vector icons throughout the HUD, tutorial, upgrades and messages
- Redesigned HUD, side buttons, objective banner, mixer and house panels
- Minimap now stays in its corner (it was being pulled to the top-left by a canvas rule)
- Upgrade buttons work when tapping the icon inside them
- New app icon
- Save data is kept: same save key as v2, so existing progress carries over
