---
name: webgl-shaders
description: >-
  Use when editing GLSL shaders, tuning Welcome/Universe 3D scenes, adjusting
  parallax layers, or optimizing WebGL performance and FPS.
---

# Editing WebGL Scenes & GLSL Shaders

## Key Files

- Shaders: `src/shaders/` (`liquidWavesShader.ts`, `skyShader.ts`, `oceanShader.ts`, `starShader.ts`)
- Shared 60 FPS input: [src/utils/motionState.ts](../../../src/utils/motionState.ts)
- Cover projection helper: `getCoverPlaneDimensions` in [src/components/canvas/universe/SkyDome.tsx](../../../src/components/canvas/universe/SkyDome.tsx)

## Rules

1. **Never put per-frame input into React/Zustand**: Read `motionState.pointer` and `motionState.scrollOffset` inside `useFrame`.
2. **Pause work when hidden**: Guard `useFrame` callbacks with `if (document.hidden) return;`.
3. **Keep textures & geometries cached**:
   - Load environment plates (`welcome-waves.webp`, `universe-plate.webp`) via `resolveEnvAssetUrl` and preload them in `Experience.tsx`.
   - Share `THREE.BufferGeometry` instances at module scope for repeated stars/particles.
4. **Keep horizon pinned**: In `oceanVertexShader` / `oceanFragmentShader`, attenuate displacement and flow near `uv.y -> 1.0` so `Ocean` meets `SkyDome` seamlessly.

## Verification

1. Run `npm.cmd run typecheck`.
2. Run `npm.cmd run build` and check `npm.cmd run preview -- --port 4174 --host 127.0.0.1` for zero WebGL shader compilation warnings.
