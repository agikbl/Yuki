oh# YUKI Stitch Design Specifications & Screen Architecture Manifest

**Document Version**: 2.0.0  
**Project**: YUKI (Desktop Living Dynamic Island & Taskbar Replacement for Windows 11)  
**Author**: Alexandria Pratama (Principal Architect & Engineering Manager)  
**Workspace Backup Path**: `c:\Users\Agiksopan\Documents\Proyek Pribadi\YUKI\stitch_mockups\`  
**Target Platform**: Google Stitch / Figma Design System / Tauri v2 Desktop Webview Windows

---

## 1. Executive Summary & Design Scope

This formal design manifest specifies the complete multi-screen design system for YUKI in Google Stitch and associated Figma/Tauri production components. The design spans two primary paradigms:

1. **Current YUKI UI Architecture (Baseline Replica)**: Complete capture of the 4 independent desktop windows (`main` Notch, `dock` Bottom Bar, `overlay` Side HUDs, and `settings` Mica Window).
2. **Student-Focused Workflow Enhancements**: High-impact academic utilities organized across a 3-tier progressive disclosure model (Glanceable Pill → Dynamic Island Drawer → Interactive Side-Sheet Modal) with an 8-state zero-overhead living cyber-minimalist mascot eye companion.

---

## 2. Global Design Tokens & Theme Parameters

All screens are governed by the following CSS custom properties and spring physics definitions (conforming to `src/theme.ts` and `src/App.css`):

### 2.1 Color Token Matrix by Mode

| Design Token          | Dark Mode (Default)         | Pink Mode                   | Light Mode                  | Custom / Adaptive Mode      |
| :-------------------- | :-------------------------- | :-------------------------- | :-------------------------- | :-------------------------- |
| `--bloom-bg`          | `rgba(0, 0, 0, 0.82)`       | `rgba(236, 72, 153, 0.85)`  | `rgba(255, 255, 255, 0.85)` | `rgba(26, 32, 44, 0.88)`    |
| `--bloom-bg-expanded` | `rgba(0, 0, 0, 0.94)`       | `rgba(219, 39, 119, 0.95)`  | `rgba(245, 245, 247, 0.95)` | `rgba(17, 24, 39, 0.96)`    |
| `--bloom-text`        | `#ffffff`                   | `#ffffff`                   | `#1c1c1e`                   | `#f9fafb`                   |
| `--bloom-text-muted`  | `rgba(255, 255, 255, 0.65)` | `rgba(255, 255, 255, 0.84)` | `rgba(28, 28, 30, 0.68)`    | `rgba(243, 244, 246, 0.70)` |
| `--bloom-border`      | `rgba(255, 255, 255, 0.14)` | `rgba(255, 255, 255, 0.26)` | `rgba(0, 0, 0, 0.12)`       | `rgba(255, 255, 255, 0.16)` |
| `--bloom-group-bg`    | `rgba(255, 255, 255, 0.05)` | `rgba(255, 255, 255, 0.16)` | `rgba(0, 0, 0, 0.05)`       | `rgba(255, 255, 255, 0.07)` |
| `--bloom-accent`      | `#007aff` / `#00e5ff`       | `#f472b6`                   | `#007aff`                   | `#10b981`                   |
| `--bloom-accent-soft` | `rgba(0, 229, 255, 0.20)`   | `rgba(244, 114, 182, 0.32)` | `rgba(0, 122, 255, 0.15)`   | `rgba(16, 185, 129, 0.25)`  |

### 2.2 Glassmorphism & Surface Filters

- Standard Surface Glass: `backdrop-filter: blur(28px) saturate(190%);`
- Settings Mica Window: `backdrop-filter: blur(35px) saturate(200%);`
- Drop Shadow (Elevation 1 - Pill): `box-shadow: 0 12px 36px rgba(0, 0, 0, 0.45);`
- Drop Shadow (Elevation 2 - Dialog): `box-shadow: 0 24px 60px rgba(0, 0, 0, 0.60);`

### 2.3 Edge Surface Concave Flare Geometry

Top Notch, Bottom Dock, and Side HUDs employ concave cubic-bezier bezier edge flares bridging the floating pill seamlessly to the monitor bezel:

```css
/* Top Edge Surface Left Flare */
clip-path: path("M 14 0 C 14 0, 14 3, 11 8 C 8 13, 0 13, 0 13 L 14 13 Z");

/* Top Edge Surface Right Flare */
clip-path: path("M 0 0 C 0 0, 0 3, 3 8 C 6 13, 14 13, 14 13 L 0 13 Z");
```

### 2.4 Motion & Spring Physics

- Notch Expansion Width: `stiffness: 400, damping: 31, mass: 1.0`
- Notch Expansion Height: `stiffness: 450, damping: 29, mass: 1.0`
- Vertical Snapping (y): `stiffness: 550, damping: 45, mass: 0.8`

---

## 3. Formal Screen Inventory (Stitch Screen IDs)

```
STITCH PROJECT ROOT
│
├── [SCR-01] Screen 01: Top Notch — Collapsed Status & Ambient Pill
├── [SCR-02] Screen 02: Top Notch — Expanded Calendar & Pomodoro Hub
├── [SCR-03] Screen 03: Top Notch — Offline File Converter (PDF <-> Word)
├── [SCR-04] Screen 04: Top Notch — Drop Shelf Carousel
├── [SCR-05] Screen 05: Top Notch — Student Todo Checklist
├── [SCR-06] Screen 06: Top Notch — Synced Karaoke Lyrics Roller
├── [SCR-07] Screen 07: Top Notch — Command Center (Wi-Fi, BT, Sliders)
├── [SCR-08] Screen 08: Top Notch — Water Reminder Donut
├── [SCR-09] Screen 09: Bottom Dock — Taskbar Replacement with App Previews
├── [SCR-10] Screen 10: Screen Overlays — Left Volume HUD & Right Brightness HUD
├── [SCR-11] Screen 11: Settings Window — 6-Tab Mica Configuration
├── [SCR-12] Screen 12: Student Suite — 3-Tier Progressive Disclosure HUD
├── [SCR-13] Screen 13: Student Suite — LMS Document Compressor (<5MB/<10MB)
├── [SCR-14] Screen 14: Student Suite — Deep Work Lo-Fi Pomodoro & Monospace Scratchpad
├── [SCR-15] Screen 15: Student Suite — Academic Citation Formatter (APA/IEEE/Harvard)
├── [SCR-16] Screen 16: Student Suite — Multi-Page PDF Batch Splitter & SKS Schedule (Tier 3)
└── [SCR-17] Screen 17: Living Mascot — 8-State Parametric Vector SVG Companion
```

---

## 4. Screen Specifications & Component Breakdown

### SCR-01: Top Notch — Collapsed Status Pill

- **Viewport**: `1920 × 220 px` (Webview Window: `main`, transparent)
- **Component Dimensions**: `140 px × 36 px` (Expanding to `380 px` on hover)
- **Positioning**: Top-center `(x: 50%, y: 0)`, anchor `translate(-50%, 0)`
- **Border Radius**: `border-radius: 0 0 18px 18px`
- **Subcomponents**:
  - `EdgeSurface`: Twin concave flares `14 × 13 px`
  - `BatteryWidget`: Icon + percentage (`⚡ 98%`)
  - `CenterClock`: Flip digit typography (`10:42 AM`)
  - `WaterMiniWidget`: Quick intake glyph (`💧 0.5L`)

### SCR-02: Top Notch — Calendar & Pomodoro Hub

- **Component Dimensions**: `480 px × 275 px`
- **Border Radius**: `border-radius: 0 0 26px 26px`
- **Subcomponents**:
  - `CalendarGrid`: 7-column month matrix, today indicator (`31`), month selector
  - `PomodoroCard`: Monospace rolling countdown (`25:00`), presets (`5m`, `15m`, `25m`, `50m`), Start/Pause primary button

### SCR-03: Top Notch — Offline File Converter

- **Component Dimensions**: `380 px × 220 px`
- **Border Radius**: `border-radius: 0 0 24px 24px`
- **Subcomponents**:
  - `DashedDropZone`: Cyan hover border, download tray icon, offline guarantee text
  - `FormatTargetCards`: `[PDF → Word (.docx)]`, `[Word → PDF (.pdf)]`, `[Markdown (.md)]`
  - `ConversionProgress`: Inline progress indicator, open file and locate in folder buttons

### SCR-04: Top Notch — Drop Shelf Carousel

- **Component Dimensions**: `420 px × 180 px`
- **Border Radius**: `border-radius: 0 0 24px 24px`
- **Subcomponents**:
  - `ShelfHeader`: Item count badge (`5 items`), "Delete All" button
  - `ThumbCarousel`: 5-item horizontal list, thumbnail previews, remove badges, native OS drag-out handle

### SCR-05: Top Notch — Student Todo Checklist

- **Component Dimensions**: `400 px × 225 px`
- **Border Radius**: `border-radius: 0 0 24px 24px`
- **Subcomponents**:
  - `DoneBadge`: `2 / 3 Tasks Done Today` counter
  - `ScrollList`: Coursework items (`"Kerja tugas 3 STQA"`), strikethrough completed state, add task button

### SCR-06: Top Notch — Synced Karaoke Lyrics Roller

- **Component Dimensions**: `540 px × 195 px`
- **Border Radius**: `border-radius: 0 0 26px 26px`
- **Subcomponents**:
  - `AlbumArt`: 48x48px album artwork with ambient glow
  - `TrackMeta`: Song title, artist, sync timestamp offset (`±0.2s`)
  - `VerticalLyricsRoller`: 3-line rolling lyrics, active line neon bloom text-shadow

### SCR-07: Top Notch — Command Center

- **Component Dimensions**: `350 px × 250 px`
- **Border Radius**: `border-radius: 0 0 24px 24px`
- **Subcomponents**:
  - `QuickTiles`: Wi-Fi SSID toggle, Bluetooth device toggle
  - `VolumeSlider`: Horizontal slider with volume icon and percentage
  - `BrightnessSlider`: Horizontal slider with rotating sun icon

### SCR-08: Top Notch — Nusa Water Reminder

- **Component Dimensions**: `440 px × 205 px`
- **Border Radius**: `border-radius: 0 0 24px 24px`
- **Subcomponents**:
  - `CircularDonut`: 92px SVG ring, stroke-dashoffset transition, remaining ml indicator
  - `QuickAddAction`: `+500 ml` quick button, Reset button

### SCR-09: Bottom Dock — Taskbar Replacement

- **Viewport**: `1920 × 600 px` (Webview Window: `dock`, anchored at bottom center)
- **Component Dimensions**: `Auto-fit (wrapping 36px icons + padding) × 52 px` height
- **Border Radius**: `border-radius: 18px 18px 0 0`
- **Subcomponents**:
  - `DockEdgeSurface`: Twin concave bottom flares `14 × 13 px`
  - `AppIcons`: Explorer, Chrome/Browser, VS Code, Word, Spotify, Yuki Settings
  - `RunningDots`: Up to 3 active white dots below running app instances
  - `PreviewTooltip`: Hover card showing window title and live desktop thumbnail
  - `StudyGlowBar`: Neon blue underline illuminating academic tools during active Pomodoro

### SCR-10: Screen Overlays — Left Volume HUD & Right Brightness HUD

- **Viewport**: `1920 × 1080 px` (Webview Window: `overlay`, click-through)
- **Volume HUD**:
  - Dimensions: `42 px × 196 px`, `border-radius: 0 18px 18px 0`
  - Position: Left display edge `(x: 0, y: 50%, translateY(-50%))`
  - Components: Concave edge flares, vertical track with white fill, speaker glyph, percentage readout
- **Brightness HUD**:
  - Dimensions: `42 px × 196 px`, `border-radius: 18px 0 0 18px`
  - Position: Right display edge `(x: 100%, y: 50%, translateY(-50%))`
  - Components: Concave edge flares, vertical track with white fill, rotating sun icon `(deg = bri/100 * 180)`

### SCR-11: Settings Window — 6-Tab Mica Configuration

- **Viewport / Dimensions**: `620 px × 480 px` (Webview Window: `settings`)
- **Border Radius**: `border-radius: 14px`
- **Subcomponents**:
  - `MicaTitleBar`: Window drag area, title, circular close button
  - `NavigationSidebar`: 6 tabs (`General`, `Appearance`, `Notch`, `Dock`, `Overlays`, `About`)
  - `SettingCardGroups`: iOS toggle switches, sliders for scale factor and glass opacity, accent color picker

### SCR-12: Student Suite — 3-Tier Progressive Disclosure HUD

- **Tier 1 (Pill)**: `220 px × 36 px` with urgent deadline badge (`"STQA: 2h 15m"`) + active Yuki glance
- **Tier 2 (Drawer)**: `440 px × 235 px` with segmented student hub navigation bar: `[ Converter | LMS Limit | Deep Work | Scratchpad | Citations ]`
- **Tier 3 (Side-Sheet)**: `480 px × 100vh` modal drawer anchoring to right screen border

### SCR-13: Student Suite — LMS Document Compressor

- **Component Placement**: Tier 2 Drawer tab `LMS Limit`
- **Subcomponents**:
  - `PresetCapCards`: `<5 MB` (LMS Standard Cap), `<10 MB` (Portal High Limit), `<2 MB` (Email/Minimal)
  - `SplitRangeInput`: Monospace input for page extraction (`1-5, 8, 12-15`)

### SCR-14: Student Suite — Deep Work Pomodoro & Monospace Scratchpad

- **Component Placement**: Tier 2 Drawer tabs `Deep Work` and `Scratchpad`
- **Subcomponents**:
  - `FocusTimer`: 34px bold monospace countdown (`25:00`), Start/Pause/Reset
  - `LoFiToggle`: Synthetic ambient rain/focus beat audio toggle using Web Audio API
  - `AcademicScratchpad`: Monospace textarea with persistent `localStorage` synchronization and 1-click Markdown copy

### SCR-15: Student Suite — Academic Citation Formatter

- **Component Placement**: Tier 2 Drawer tab `Citations`
- **Subcomponents**:
  - `IdentifierInput`: DOI, arXiv URL, or ISBN resolution bar
  - `StylePills`: `[APA 7th]`, `[IEEE]`, `[Harvard]`, `[BibTeX]`
  - `MonospaceResult`: Preformatted scholarly citation with 1-click copy to clipboard

### SCR-16: Student Suite — Multi-Page PDF Batch Splitter (Tier 3)

- **Viewport**: `480 px × 100vh` Right Screen Overlay
- **Subcomponents**:
  - `PageThumbnailGrid`: 3-column interactive page cards (`P1` Title, `P2` Literature Review, `P3` Methodology, `P4` Results, `P5` Discussion, `P6` References)
  - `SKSGradeTracker`: Current semester course credit breakdown
  - `ExportPackageAction`: Merged PDF export button

### SCR-17: Living Mascot — 8-State Parametric Vector SVG Companion

- **Dimensions**: `96 px × 32 px` (scaled inside `150 px × 34 px` Notch Pill)
- **Vector Anatomy**: Sclera slot (`#06080D`), dual-layer iris with radial gradient (`#FFFFFF` → `#00E5FF` → `#2563EB`), specular catchlight glint, eyelid clipping rects
- **8 Visual State Matrix**:
  1. `Alert / Normal`: Soft vertical breathing wave (`scaleY: 1.0 -> 0.96`), periodic natural blinks
  2. `Looking Around`: Saccadic gaze drift (`translate3d(±4px, ±2px, 0)`)
  3. `Cursor Tracking`: 2D clamped gaze follow (`±4.5px X, ±2.5px Y`)
  4. `Drowsy / Heavy`: Upper eyelid drop 50% (`scaleY: 0.55`), warm amber halo
  5. `Deep Sleep`: Closed upward curved arcs, slow 5.2s breathing wave, floating `Zzz` particles
  6. `Happy / Celebration`: Upward crescent eyes, vertical hop (`translateY(-4px)`), mint green glow
  7. `Focus / Study`: Determined angular eyelids (`±3.5deg` tilt), concentrated iris reticle
  8. `Thinking / Converting`: Widened pupil with rotating orbital data spark particles

---

## 5. Visual Comparison Matrix: Current YUKI vs Enhanced Student UI

| Visual / Functional Dimension  | Current YUKI UI (Survey 1)                                                 | Enhanced Student Workflow UI (Survey 2)                                                                                         | Impact / Student Benefit                                                                     |
| :----------------------------- | :------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------- |
| **Notch Disclosure Hierarchy** | 2-Tier: Collapsed Pill (`140x36px`) or Static Expanded Mode (`380-480px`)  | **3-Tier Progressive Disclosure**: Compact Pill (`220x36px`) → Dynamic Island Drawer (`440x235px`) → Side-Sheet Modal (`480px`) | Eliminates UI clutter; provides micro-glances during lectures and deep controls during study |
| **Resting Mascot Eye**         | Static 2-dot CSS blinker in `150x34px` pill, no pupils or emotional states | **Parametric Vector SVG Anatomy**: Dual-layer iris, specular glints, and **8 distinct emotional/activity states**               | Turns passive desktop notch into an engaging cyber companion with **0.0% CPU overhead**      |
| **Document Processing**        | Single drag-drop card for generic file conversion                          | **Quick Conversion Hub + LMS Compressor (<5MB/<10MB) + Split Page Builder**                                                     | Directly prevents LMS portal upload rejections on Moodle, Google Classroom, and Canvas       |
| **Study & Focus HUD**          | Basic countdown timer without audio feedback                               | **Deep Work Pomodoro with built-in Lo-Fi Synthetic Audio Stream + DND**                                                         | Provides distraction-free focus blocks with pleasant ambient focus beats                     |
| **Quick Note Taking**          | Basic 3-item checklist only                                                | **Monospace Academic Scratchpad** with auto-save to `localStorage` & Markdown export                                            | Quick buffer for Zoom links, math equations, code snippets, and research notes               |
| **Academic Citations**         | None                                                                       | **Rapid Citation Formatter** with instant toggle between APA 7th, IEEE, Harvard, and BibTeX                                     | Saves 15-20 minutes per research paper draft formatting bibliographies                       |
| **Bottom Dock Synergy**        | Standard app icons with running dots                                       | **Active Study Glow Bar + Shelf Stash Sync Icon** reflecting notch item counts                                                  | Seamless visual feedback bridging top attention notch with bottom app bar                    |

---

## 6. Offline Workspace Backup Mockups Suite Directory

The complete interactive backup mockups suite is stored directly in the repository and functions 100% offline in any modern web browser:

1. **`stitch_mockups/01_current_yuki_ui.html`**:
   - Exact interactive replica of current YUKI UI (Top Notch with 9 selectable panels, Bottom Dock with tooltips and running dots, Left Volume HUD, Right Brightness HUD, 6-Tab Settings Mica Window, and Dark/Pink/Light/Custom mode switcher).
2. **`stitch_mockups/02_student_workflow_enhancements.html`**:
   - Complete 3-tier progressive disclosure implementation, Quick Document Tools, LMS Document Compressor, Deep Work Pomodoro with Web Audio synthetic lo-fi beats, Monospace Scratchpad, Rapid Citation Formatter, and Active Study Glow Dock.
3. **`stitch_mockups/03_mascot_eye_idle_companion.html`**:
   - Complete 8-state interactive Parametric Vector SVG companion, real-time mouse gaze tracking demo arena, natural idle auto-blink scheduler, and live hardware resource metrics HUD (0.0% CPU, 1 GPU layer, <1.2 MB memory).
4. **`stitch_mockups/05_yuki_dynamic_notch_specific.html`** _(Newly Generated via Stitch MCP)_:
   - Dedicated interactive screen for YUKI Living Dynamic Top Notch: Physical Top-Edge Bezel-flush ($y=0$), twin concave flare ears, interactive switcher for 4 primary states (Collapsed Glanceable Pill, Media & Synced Lyrics, Pomodoro Focus & Academic Calendar, Quick Command Center), and technical physics telemetry deck.
   - **Stitch Screen Resource**: `projects/10609640012753165174/screens/b94c3846f2f8409c84f463928a1a6175`
5. **`stitch_mockups/index.html`**:
   - Unified Navigation Hub & Visual Comparison Gallery providing direct access to all mockups, side-by-side design comparisons, and architectural documentation.
