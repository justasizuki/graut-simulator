# Graut Simulator v4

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
