# Galactic Christmas Novella — Project Rules & Engineering Standards

Dedicated to **Duyên** (*Hổ con*).

## 1. Non-Negotiable Architecture Rules
- **Pure Three.js Engine (No React Three Fiber)**: All WebGL rendering, scene graph, cameras, post-processing (`EffectComposer`), and animation loops live in pure, strictly typed TypeScript modules under `src/webgl/`. React only mounts a container `div` ref and coordinates high-level UI state.
- **Single-Pass GPU Particle System**: All particle physics, morphing between target layouts, curl-noise turbulence, spiral rotation, twinkling, and audio reactivity **MUST** execute on the GPU via custom GLSL shaders (`particleVertex.glsl` & `particleFragment.glsl`) inside a **single `THREE.Points` draw call**.
- **Target Performance**: 60fps desktop experience with dense, cinema-grade cosmic sand aesthetics.
- **Full Resource Lifecycle & Cleanup**: Every engine class must implement `.dispose()` to cancel `requestAnimationFrame`, remove DOM/window listeners, and dispose all geometries, materials, shaders, render targets, textures, and `EffectComposer` passes on unmount.
- **Raw GLSL Imports**: Shaders live as standalone `.glsl` files in `src/webgl/shaders/` and are imported with Vite's `?raw` suffix (typed in `src/vite-env.d.ts`).
- **Strictly Typed TypeScript**: `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`. No implicit `any`.

## 2. Folder Structure
```text
src/
├── config/
│   └── giftConfig.ts              # All customizable text, dates, URLs, & particle quality presets
├── webgl/
│   ├── GalaxyEngine.ts            # Scene, camera, renderer, EffectComposer, resize & RAF lifecycle
│   ├── ParticleSystem.ts          # BufferGeometry attributes, morph target layouts, uniforms
│   ├── AudioEngine.ts             # Web Audio API procedural music box + optional MP3 + AnalyserNode
│   └── shaders/
│       ├── particleVertex.glsl    # GPU physics, curl noise, spiral rotation, morphing, audio sync
│       └── particleFragment.glsl  # Soft glowing cosmic sand sprites & color grading
├── components/
│   └── hud/                       # Minimalist desktop floating glassmorphic UI overlays
├── App.tsx                        # React mount shell (ref → GalaxyEngine + HUD overlays)
├── index.css                      # Tailwind CSS v4 + typography & glassmorphism tokens
├── main.tsx                       # React root entry point
└── vite-env.d.ts                  # Vite & *.glsl?raw module declarations
```

## 3. Configuration & Customization
- Never hardcode recipient names, dates, love notes, photo URLs, or Messenger links inside WebGL or HUD components. Always import from `src/config/giftConfig.ts`.
- Quality presets (`low`, `medium`, `high`, `ultra`) control particle count, DPR cap, and bloom resolution from `giftConfig.ts`.

## 4. Typography & Visual Direction
- **Display / Handwritten**: `Dancing Script` (Vietnamese supported)
- **Editorial / Novella Serif**: `Cormorant Garamond` (Vietnamese supported)
- **UI / Body Sans**: `Be Vietnam Pro` (native Vietnamese diacritics)
- **Aesthetic**: Deep cosmic obsidian canvas, champagne gold, warm rose quartz, icy nebula cyan, ultra-thin floating glassmorphic desktop HUDs. Never clutter the 3D viewport.

## 5. Audio Standards
- Always unlock `AudioContext` on first user gesture.
- Support both procedural Web Audio API celesta/music-box synthesis and optional MP3 playback.
- Expose normalized frequency bands (bass / mid / treble / overall energy) updated per frame for smooth shader uniform interpolation.

## 6. Code Hygiene
- Keep changes modular and strictly scoped to the current milestone.
- Always run `npm run build` (`tsc -b && vite build`) to verify zero TypeScript or bundling errors before moving to the next step.
