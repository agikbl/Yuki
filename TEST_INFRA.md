# TEST_INFRA.md — YUKI E2E Test Suite Infrastructure

## 1. Overview & Architecture

This document establishes the test infrastructure for the YUKI Desktop Companion Enhancement suite, covering Requirements R1 through R4 across all defined features in `PROJECT.md` and `ORIGINAL_REQUEST.md`.

The testing suite uses an opaque-box, requirement-driven 4-tier methodology executed in pure ESM Node.js 22 using the standard `node:test` framework and `node:assert/strict`. It verifies runtime logic, state transitions, mathematical bounding boxes, storage migrations, CSS keyframe properties, and Win32 coordinate aggregations without altering any production application code.

### Core Principles

1. **Zero Production Code Intrusion**: The test suite resides strictly in `tests/e2e/` and executes without mutating production source files (`src/` and `src-tauri/`).
2. **Deterministic Authoritative Oracles**: Every assertion is derived directly from mathematical, geometric, and functional contracts specified in `ORIGINAL_REQUEST.md` and `PROJECT.md`.
3. **Headless Execution Compatibility**: Operates cleanly in headless CI environments (Windows, Linux, macOS) by simulating DOM geometry and Tauri IPC invocations without requiring a physical display or GPU.
4. **Progressive Testability**: Organized in 4 progressive tiers ensuring feature isolation, boundary hardening, pairwise cross-feature coverage, and real-world student workflows.

---

## 2. Directory Layout

```
tests/
└── e2e/
    ├── harness/
    │   ├── env-mock.mjs              # Headless Storage, DOM, and Tauri IPC simulation harness
    │   ├── oracle-models.mjs         # Authoritative mathematical and logical reference models
    │   └── ast-inspector.mjs         # Source code and CSS AST inspection oracle
    ├── tier1-features/
    │   ├── t1-mascot-eye.test.mjs    # >= 5 test cases per feature for R1 (Mascot & Dynamic Notch)
    │   ├── t1-calendar-agenda.test.mjs # >= 5 test cases per feature for R2 (Calendar & Scheduling)
    │   ├── t1-urgent-bubble.test.mjs # >= 5 test cases per feature for R3 (Urgent Task Indicator)
    │   └── t1-scope-preservation.test.mjs # Feature tests for R4 (Scope preservation & visual polish)
    ├── tier2-boundaries/
    │   ├── t2-mascot-boundaries.test.mjs # Edge cases, clamps, and rapid toggling for R1
    │   ├── t2-calendar-boundaries.test.mjs # Leap years, month boundaries, and auto-activation limits for R2
    │   ├── t2-urgent-boundaries.test.mjs # 0, 1, N, 99+ tasks, text overflow, and special chars for R3
    │   └── t2-hit-test-boundaries.test.mjs # Negative coords, subpixel rounding, and multi-bubble bounds
    ├── tier3-combinations/
    │   └── t3-cross-feature-combinations.test.mjs # Pairwise interaction coverage across R1, R2, and R3
    ├── tier4-scenarios/
    │   └── t4-real-world-scenarios.test.mjs # End-to-end student daily workflows
    └── runner.mjs                    # Unified CLI runner with structured ANSI/JSON summary reporting
```

---

## 3. 4-Tier Test Taxonomy

### Tier 1: Feature Coverage (>= 5 cases per feature)

Covers the primary happy paths and expected functional behaviors for each discrete feature:

- **Feature 1**: Mascot Eye vector anatomy, SVG capsule placement, mood props, and double-click dismissal.
- **Feature 2**: Mouthless singing / listening animation, SVG keyframe integration, and eye curvature.
- **Feature 3**: Dynamic notch horizontal expansion (140px -> 204px) at constant 36px height with side-by-side mascot and clock.
- **Feature 4**: Autonomous idle interval engine with randomized durations between 5m and 60m.
- **Feature 5**: Context-aware triggers for music playback without lyrics and active study/focus (Pomodoro).
- **Feature 6**: Interactive calendar date selection, date cell click handlers, and month navigation.
- **Feature 7**: Alternating stopwatch in the timer column with independent start/pause/reset states.
- **Feature 8**: Date agenda view in the right column showing task lists and quick-add controls.
- **Feature 9**: Date-linked to-do schema (`yuki_scheduled_tasks`) and auto-activation into daily checklist (`yuki_todo_tasks`).
- **Feature 10**: Persistent urgent task bubble anchoring (right side of notch, `#000000` pill, white text, `#ef4444` dot).
- **Feature 11**: Urgent bubble display formatting (0 tasks = hidden, 1 task = title, >1 tasks = count).
- **Feature 12**: Win32 hit-test boundary calculation aggregating notch, shelf bubble, and urgent bubble.
- **Feature 13**: Scope preservation of unrelated modules (Dock, Shelf, Water Reminder, File Converter, Quick Panel).

### Tier 2: Boundary & Corner Cases (>= 5 cases per feature)

Exercises extreme values, boundary conditions, and adversarial inputs:

- Interval limits strictly bounded to [300,000ms, 3,600,000ms].
- 24-hour clock formatting width adjustments (124px base, 188px expanded).
- Month boundary transitions (Feb 28/29 leap years, 30 vs 31 days).
- Scheduled task auto-activation under midnight rollovers, past-due dates, and empty task text.
- Urgent task bubble scaling with 0, 1, 2, 10, and 100+ tasks, multiline task titles, and unicode characters.
- Win32 hit-test bounding box calculations with negative coordinates, subpixel float rounding, and zero-sized elements.

### Tier 3: Cross-Feature Combinations

Validates pairwise feature interactions and state synchronization:

- Mascot singing state active concurrently with the urgent task bubble.
- Calendar open with stopwatch active while an urgent task status update arrives.
- Scheduled task auto-activation occurring while the urgent bubble is rendered.
- Full notch width solver under simultaneous Shelf bubble (left), Mascot-Clock combo (center), and Urgent bubble (right).
- Dynamic Win32 hit-test rect expansion containing all 4 bounding elements without gaps or coordinate clipping.

### Tier 4: Real-World Application Scenarios

Simulates realistic student daily companion workflows end-to-end:

- **Scenario 1**: College Student Study Session ("Nugas" Pomodoro -> Mascot Focus Eye -> Auto-Activation at midnight -> Urgent Task Alert).
- **Scenario 2**: Music Listening & Groove Session (Spotify playback -> No lyrics -> Mascot singing groove -> Toggle lyrics -> Mascot transition -> Stop playback).
- **Scenario 3**: Multi-Day Academic Planning (Navigating months, scheduling assignments for future dates, task dots, auto-migration to daily checklist).
- **Scenario 4**: Urgent Assignment Crisis Management (Adding urgent tasks -> Bubble transforms from "🔴 [Title]" to "🔴 [N] tugas" -> Completing tasks -> Bubble auto-dissolves).
- **Scenario 5**: Full Desktop Companion Integration Lifecycle (Startup -> Idle mascot -> Music -> Urgent alert -> Dismissal -> Clean shutdown).

---

## 4. Test Runtimes & Execution Commands

### Primary CLI Test Runner

Execute the entire test suite with structured summary output:

```bash
node tests/e2e/runner.mjs
```

### Standard Node.js Test Runner

Run all test suites using the native Node.js test engine:

```bash
node --test tests/e2e/tier1-features/*.test.mjs tests/e2e/tier2-boundaries/*.test.mjs tests/e2e/tier3-combinations/*.test.mjs tests/e2e/tier4-scenarios/*.test.mjs
```

### Granular Tier Runs

Run specific tiers independently:

```bash
# Run Tier 1 only (Feature Coverage)
node --test tests/e2e/tier1-features/*.test.mjs

# Run Tier 2 only (Boundaries & Limits)
node --test tests/e2e/tier2-boundaries/*.test.mjs

# Run Tier 3 only (Cross-Feature Combinations)
node --test tests/e2e/tier3-combinations/*.test.mjs

# Run Tier 4 only (Real-World Scenarios)
node --test tests/e2e/tier4-scenarios/*.test.mjs
```

---

## 5. Coverage Mapping Matrix

| Requirement | Feature ID | Feature Description                             | Primary Test Suite               | Tier Coverage  |
| :---------- | :--------- | :---------------------------------------------- | :------------------------------- | :------------- |
| **R1**      | F1         | Mascot Eye Vector Anatomy & Reactive Props      | `t1-mascot-eye.test.mjs`         | T1, T2, T3, T4 |
| **R1**      | F2         | Mouthless Singing / Listening Animation         | `t1-mascot-eye.test.mjs`         | T1, T2, T3, T4 |
| **R1**      | F3         | Dynamic Notch Clock Expansion (204px)           | `t1-mascot-eye.test.mjs`         | T1, T2, T3, T4 |
| **R1**      | F4         | Autonomous Idle Interval Engine (5m-60m)        | `t1-mascot-eye.test.mjs`         | T1, T2, T4     |
| **R1**      | F5         | Context-Aware Triggers (Music, Study)           | `t1-mascot-eye.test.mjs`         | T1, T3, T4     |
| **R2**      | F6         | Interactive Calendar Date Selection             | `t1-calendar-agenda.test.mjs`    | T1, T2, T3, T4 |
| **R2**      | F7         | Alternating Stopwatch in Timer Column           | `t1-calendar-agenda.test.mjs`    | T1, T2, T3, T4 |
| **R2**      | F8         | Date Agenda View in Right Column                | `t1-calendar-agenda.test.mjs`    | T1, T2, T3, T4 |
| **R2**      | F9         | Date-Linked To-Do Schema & Auto-Activation      | `t1-calendar-agenda.test.mjs`    | T1, T2, T3, T4 |
| **R3**      | F10        | Persistent Urgent Task Indicator Bubble         | `t1-urgent-bubble.test.mjs`      | T1, T2, T3, T4 |
| **R3**      | F11        | Urgent Bubble Display Formatting                | `t1-urgent-bubble.test.mjs`      | T1, T2, T3, T4 |
| **R3**      | F12        | Win32 Hit-Test Rect Expansion                   | `t1-urgent-bubble.test.mjs`      | T1, T2, T3, T4 |
| **R4**      | F13        | Scope Preservation & Zero Non-Composited Reflow | `t1-scope-preservation.test.mjs` | T1, T2, T4     |
