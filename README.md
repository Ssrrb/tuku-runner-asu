# Tuku Runner

A 3D arcade runner from **Shibuya Crossing** to **Shibuya Stream – Google Tokyo**, built with **React**, **TypeScript**, **Three.js**, **Tailwind CSS**, and **Vite**.

## Features

- **Dark-Mode Shibuya Map Overview**: Interactive full-screen OpenStreetMap-derived Shibuya canvas featuring animated transit/route streaks, pulsing start and beacon markers, collision-aware Japanese/English street labels, and route shields.
- **Sky Drop & 3D Neon Shibuya World**: Seamless transition from aerial map view down into street-level Shibuya with extruded buildings, procedural window/facade/wet-asphalt textures, glowing neon signs, neon arch laser curtains, Tokyo taxi/drift traffic, and moving Yamanote Line trains.
- **Arcade Parkour & Physics**:
  - 3-lane dodging, jumping, air flips, sliding under neon arches, rail grinding on Yamanote/elevated rails, wall running, roof vaults, pin-gate boosts, near-miss sparks, and overcharge speed-lines.
  - 3 lives with combo multipliers (`1x`–`12x`) and celebratory Google Tokyo letter ignition finale.
- **Web Audio Engine**: Background music (`shibuya_bgm.mp3`), directional/event SFX, looping rail-grind & overcharge wind audio, and mute toggle.
- **Post-Processing**: AgX golden tone mapping, vignette, subtle film grain, and overcharge peripheral filaments via Three.js `EffectComposer` (with automatic software-GL fallback).

## Controls

- **A / D** or **Arrow Left / Right**: Switch lanes
- **Space / W / Arrow Up**: Jump & Roof Vault
- **S / Arrow Down**: Slide
- **Touch / Pointer**: Swipe left/right to change lanes, swipe up to jump, swipe down to slide
- **Demo Mode (`?demo=1`)**: Enables Auto-Pilot toggle and Photo Mode (`P` to toggle, `1`/`2`/`3` camera presets, drag to orbit, scroll to zoom)

## Development

```bash
npm install
npm run dev
```

Build and type-check:

```bash
npm run build
npm run lint
```

Map data © OpenStreetMap contributors.
