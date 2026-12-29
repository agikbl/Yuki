# Project: YUKI Lyrics Pacing, Player Transition, Flat Black Styling & Bundle Optimization

## Architecture

- **Window Target**: Main Webview (`"main"` window, `src/App.tsx`).
- **Subsystems**:
  - Synced Lyrics Engine (`src/hooks/useSyncedLyrics.ts`, `src/components/nusa/SyncedLyrics.tsx`).
  - Notch State Transition & Collision Armor (`src/App.tsx`, `src/App.css`).
  - Container Theme & Styling (`src/App.css`, `src/components/nusa/nusa.css`).
  - Bundle & Packaging Configuration (`src-tauri/tauri.conf.json`, `build_msvc.ps1`).

## Feature Inventory

| #   | Feature                                                                 | Description                                                                                                                                                                                                                      | Milestone | Source                     |
| --- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | -------------------------- |
| 1   | Lyrics Synchronization & Pacing Normalization (R1)                      | Eliminate rushing ahead of music; fix plain-lyrics linear distribution, include duration in LRCLIB query, parse `[offset]` tag, stabilize live position extrapolation with refs, remove duplicate hook.                          | M1        | Survey (explorer_survey_1) |
| 2   | Player Button Transition Bug Fix (R2)                                   | Clicking 'Player' in lyrics view cleanly returns to media player notch without leaving empty black elongated pill; add view transition lock grace period, remove freezing `display: none !important` collision rule during exit. | M1        | Survey (explorer_survey_2) |
| 3   | Solid Flat Black Lyrics UI Styling (R3)                                 | Update compact and expanded lyrics view to solid flat black (`#000000`); remove container `borderGlow` shadow, decommission `notch-lyrics-ambient` mesh/radial layers, remove blue gradient in `nusa-lyrics-wrapper`.            | M1        | Survey (explorer_survey_2) |
| 4   | Bundle Packaging Optimization & Preservation of `pdf2docx-cli.exe` (R4) | Keep `src-tauri/binaries/pdf2docx-cli.exe` 100% untouched; optimize `src-tauri/tauri.conf.json` targets to `["nsis"]` eliminating 158MB WiX MSI duplication.                                                                     | M1        | Survey (explorer_survey_3) |
| 5   | Scoped Release Build & Pipeline Verification (R5)                       | Strictly isolate edits to designated files; pass `bun run build`, run `build_msvc.ps1` to produce verified `yuki_setup.exe`.                                                                                                     | M2        | Survey (explorer_survey_3) |

## Milestones

| #   | Name                                                                 | Scope                                                                                                                                                 | Dependencies | Status |
| --- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------ |
| 1   | Lyrics Pacing, Player Transition, Flat Black Styling & Bundle Config | Fix `useSyncedLyrics.ts`, `SyncedLyrics.tsx`, `App.tsx`, `App.css`, `nusa.css`, and `tauri.conf.json`. Update downstream test expectations if needed. | Survey       | DONE   |
| 2   | Build Release Installer & Verification Gate                          | Execute `build_msvc.ps1` to generate verified `yuki_setup.exe`; run Reviewers, Challengers, and Forensic Auditor.                                     | M1           | DONE   |

## Interface Contracts

### SyncedLyrics ↔ App

- `onClose()`: Triggers view switch back to active media player mode (`yukiMode = "music"`, `isOpen = true`, with transition lock protection).
- `lyricsState`: Single authoritative state passed from `App.tsx` down to `SyncedLyrics.tsx` (no duplicate hook instantiation).

### Styling Contract

- When `yukiMode === "lyrics"` (compact or expanded):
  - Background: black at the **main notch theme opacity** (`--yuki-lyrics-bg` /
    `--yuki-lyrics-bg-expanded`, both published by `applyTheme` in `src/theme.ts`
    as `rgba(0, 0, 0, opacity)`). Solid `#000000` is a regression.
  - Lyric text colour: `var(--yuki-lyrics-text, #ffffff)`, driven by the
    `yuki-lyrics-text-color` setting (`applyLyricsTextColor` in `src/theme.ts`).
  - Box-shadow: `none !important`.
  - Ambient glow / gradients: 0 layers.
- Lyrics surfaces must stay transparent themselves (`.compact-lyrics-row`,
  `.nusa-lyrics-wrapper`, the expanded container's inline style) so the notch
  surface shows through; painting them black again hides the theme opacity.

### Lyrics Provider Contract

- Provider cascade lives in `src/lyrics/`:
  - `resolve.ts` — orchestration: LRCLIB + NetEase in parallel, Megalobiz then
    lyrics.ovh only when both miss. Picks the highest-scoring hit.
  - `providers.ts` — one function per provider; `text.ts` — cleaning, query
    variants, similarity scoring; `lrc.ts` — LRC/plain parsing.
- Every candidate is scored against title (0.58) + artist (0.27) + duration
  (0.15) and must clear `isAcceptableMatch` (title ≥ 0.45, total ≥ 0.5).
  Never display the first hit unchecked — that is how a wrong song appears.
- Japanese coverage comes from NetEase (`music.163.com/api/song/lyric?...&rv=-1`),
  whose `romalrc` field is a synced **romaji** LRC. `yuki-lyrics-romaji`
  (Settings → Appearance, default on) switches between romaji and the original
  script; both variants are cached separately.
- NetEase sends no CORS headers, so its requests go through the Rust command
  `lyrics_http_get` (`src-tauri/src/commands.rs`), which is restricted to an
  origin allow-list. Keep that list in sync with `src/lyrics/providers.ts`.

### Lyrics Sync Contract

- Saved per-song offsets live in `localStorage["yuki_song_lyrics_offsets"]` and must
  be matched tolerantly (`matchStoredOffset`): exact canonical key first, then
  normalised `artist:::title` comparison, because keys saved by older builds used
  raw `Artist - Topic ::: Artist - Title` forms. Never clamp on read, and keep
  `OFFSET_MIN`/`OFFSET_MAX` at ±60 s (a real song needed +14.6 s).
- The live clock anchors on `position_ms` **aged by `position_updated_at`**
  (`ageSample`) and re-anchors on any drift beyond ±0.45 s (`decideSync`), in both
  directions. One-way "monotonic" clocks drift permanently late — do not reintroduce.

### Packaging Contract

- `src-tauri/binaries/pdf2docx-cli.exe` size: exactly `142,021,228 bytes` (UNTOUCHED).
- Tauri bundle target: `["nsis"]`.
- Installer output: `yuki_setup.exe` in root workspace. The exact byte count and hash change on every build, so verify against the file itself (`stat -c %s`, `sha256sum`) instead of trusting a number written here — the previous entry had drifted by ~8.7 MB.

## Code Layout

- Permitted files:
  - `src/hooks/useSyncedLyrics.ts`
  - `src/components/nusa/SyncedLyrics.tsx`
  - `src/App.tsx`
  - `src/App.css`
  - `src/components/nusa/nusa.css`
  - `src-tauri/tauri.conf.json`
  - Test files in `tests/`
- Strictly untouched:
  - `src-tauri/binaries/pdf2docx-cli.exe`
  - `src/utils/converter.ts`
  - `src-tauri/src/commands.rs`, `services.rs`, `main.rs`
  - `src/Dock.tsx`, `src/Overlay.tsx`, `src/Settings.tsx`
