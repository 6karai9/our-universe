# Our Universe — Agent Guide & Architecture Map

Interactive romantic 3D experience built with React, TypeScript, Three.js (`@react-three/fiber`), GLSL shaders, and Zustand, deployed to GitHub Pages (`./` relative base).

## Architecture Map (Read Targeted Files Only)

- **State & Motion**
  - `src/store/useUniverseStore.ts` — UI & scene state (`sceneState`, `activeSection`, `memories`, hover/modal IDs, `soundEnabled`, `isMobile`).
  - `src/utils/motionState.ts` — Mutable 60 FPS `pointer` and `scrollOffset`. **Read inside `useFrame` only.**
- **Dynamic Photos & Assets**
  - `public/images/memories/` — Drop/remove photos here (`.jpg/.png/.webp/.avif/.svg`). Scanned by `memoriesManifestPlugin` in `vite.config.ts` (`virtual:memories-manifest`). Empty folder = zero interactive stars.
  - `src/data/memories.json` — Optional metadata overrides (`file`, `date`, `title`, `description`, `position`, `size`, `glowColor`).
  - `src/utils/loadMemories.ts` & `src/utils/envPaths.ts` — Always resolve asset URLs via `import.meta.env.BASE_URL` (GitHub Pages safe).
- **3D Scenes & Shaders**
  - `src/components/canvas/Experience.tsx` — Single unified `<Canvas>`, `CameraController`, `PostProcessing`.
  - `src/components/canvas/welcome/` — `WelcomeScene.tsx`, `GlassHeart.tsx`, `LiquidWaves.tsx`, `OrbitLines.tsx`.
  - `src/components/canvas/universe/` — `UniverseScene.tsx`, `SkyDome.tsx`, `CloudLayers.tsx`, `BackgroundStars.tsx`, `MemoryStars.tsx`, `Ocean.tsx`.
  - `src/shaders/` — `liquidWavesShader.ts`, `skyShader.ts`, `oceanShader.ts`, `starShader.ts`.
- **UI & Lazy Sections**
  - `src/App.tsx` — Lazy-loads `MemoryModal.tsx` and `SectionDrawer.tsx`.
  - `src/components/ui/` — `WelcomeOverlay.tsx`, `Navigation.tsx`, `StarPopupCard.tsx`, `MemoryModal.tsx`, `SectionDrawer.tsx`.
  - `src/components/ui/sections/` — Isolated section modules (`MemoriesSection.tsx`, `LetterSection.tsx`, `TimelineSection.tsx`).
- **Styles (`src/styles/`)**
  - `universe.css` imports `base.css`, `welcome.css`, `navigation.css`, `popup-modal.css`, `sections.css`.

## Engineering Invariants

1. **Zero Re-Renders on 60 FPS Input**: Never store `pointer`, `scrollOffset`, or per-frame coordinates in React state or Zustand. Mutate and read `motionState` in `useFrame`.
2. **Modular Context**: Keep components and CSS files single-purpose (<150 lines). Edit only the specific section or shader file needed.
3. **WebGL Resource Discipline**: Reuse module-level `THREE.BufferGeometry` for repeated meshes; skip `useFrame` updates when `document.hidden` is true; never use leading `/images/...` paths (breaks GitHub Pages subpath).
4. **Dynamic Photos Rule**: Interactive stars exist strictly for files in `public/images/memories/`.

## Windows Workspace Commands

- `npm.cmd run typecheck` — Fast TypeScript check (`tsc --noEmit`, use after small edits instead of full build).
- `npm.cmd run build` — Full production bundle into `dist/` (required before commit/deploy).
- Git & GitHub CLI live at `C:\Program Files\Git\cmd` and `C:\Program Files\GitHub CLI` (prepend to `$env:Path` when needed).
