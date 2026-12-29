# Hyperframes Composition Brief: Yuki

## Objective

Create a short, polished launch-style brag video for Yuki.

## Output

- Composition directory: `brag-output/composition/`
- Rendered video: `brag-output/brag.mp4`
- Format: landscape — 1920x1080 (also compatible with vertical 1080x1920)
- Duration: 20 seconds (1200 frames @ 60 FPS)

## Source Material

- Project root: `c:\Users\Agiksopan\Documents\Proyek Pribadi\YUKI`
- Primary files read: `README.md`, `src/App.tsx`, `src/Dock.tsx`, `public/bloom.png`, `public/yuki.png`, `src-tauri/src/main.rs`
- Product name: Yuki
- Tagline / strongest claim: "Your desktop has been asleep for years. This wakes it up."
- Key UI or visual moment to recreate: The spring-physics Dynamic Island with 5-band audio visualizer and the native interactive Dock with live window previews.
- Copy that must appear verbatim:
  - "Your desktop has been asleep for years."
  - "Every transition is a physics simulation."
  - "It's not an overlay. It is your taskbar."
  - "Yuki — Wake up your desktop."

## Creative Direction

- Tone preset: `polished`
- Creative direction: "Sleek mechanical desktop wake-up film"
- Interpretation: Ultra-smooth 60 FPS spring physics, dark glassmorphism, snappy mechanical sound effects, and clean aesthetic typography.
- Angle: Modernizing the Windows desktop by replacing the archaic taskbar with an interactive Dock and top-screen Dynamic Island powered by Rust and React 19.
- Hook: A static Windows 11 desktop suddenly shattering/dissolving into Yuki's floating spring-physics Dock.
- Outro / punchline: "Yuki — Wake up your desktop. Open Source on GitHub."
- Avoid:
  - Generic SaaS buzzwords ("Streamline your productivity", etc.)
  - Abstract 3D filler shapes
  - Flat uninspired presentation slides

## Visual Identity

- Background: `#09090b` (Deep obsidian dark)
- Surface: `rgba(24, 24, 27, 0.8)` with backdrop blur
- Text: `#f4f4f5` (Clean white/zinc)
- Accent: `#38bdf8` (Electric Sky Blue) & `#a855f7` (Neon Purple)
- Display font: `Inter`, system-ui, -apple-system, sans-serif
- Body font: `Inter`, sans-serif
- Visual references from the project: The Island notch shape, the Dock pill geometry, the 5-band audio visualizer bars, and the bloom logo icon.

## Storyboard

Use the storyboard in `brag-output/brag-plan.md` as the creative contract.

Scene summary:

1. **The Wake Up Call** (3.0s) — Native Windows taskbar replaced by spring-loaded Yuki Dock.
2. **The Mechanical Island** (4.5s) — Dynamic Island expanding with live 5-band music visualizer and Command Center.
3. **The Living Dock** (4.5s) — App icon drag-to-reorder and live thumbnail preview on hover.
4. **Under The Hood** (4.0s) — Performance badges: Rust Win32 Hooks, WASAPI audio, Defender Verified Clean.
5. **Outro & CTA** (4.0s) — Full glowing living desktop + Yuki bloom logo + GitHub link.

## Audio

- Audio role: Cinematic electronic bed with tactile mechanical clicks.
- Audio arc: Intro sub-bass shock -> rhythmic beat-synced UI clicks -> satisfying outro harmonic chord.
- SFX files to use: `switch1.ogg`, `switch4.ogg`, `pop.ogg`, `whoosh.ogg` from the bundled brag assets.
