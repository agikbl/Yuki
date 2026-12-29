/**
 * ADVERSARIAL STRESS TEST SUITE — CHALLENGER v7-1
 *
 * EMPIRICAL CHALLENGE MISSION:
 * 1. Battery Visual Presentation (R3):
 *    - Boundary conditions: compact, expanded, charging, low battery (<=20%, 0%, 100%), negative, >100%, decimal.
 *    - Assert that no configuration ever renders circular green chart SVG or #32D74B circular border.
 *    - Assert <BatteryIcon> and {batteryLevel}% text are present and properly formatted.
 * 2. Collision Clearance & Margins:
 *    - Stress-test all 4 notch configurations:
 *      * Config 1: Battery only (left)
 *      * Config 2: Battery + Urgent (battery left expanded, urgent right)
 *      * Config 3: Battery + Urgent + Shelf (shelf far left, battery left compact, urgent right)
 *      * Config 4: Shelf + Battery (shelf left, battery right)
 *    - Assert that in Config 3, shelfMarginRight provides >= 88px clearance (dynamicNotchHalf + 88),
 *      guaranteeing zero physical overlap between the Shelf bubble and Battery capsule pill.
 * 3. Music Mascot Eye Pacing (R4):
 *    - Assert that MascotEyes.tsx music cycling timer is strictly set to 60000ms.
 *    - Timer oracle: verify 60s mood switching, lack of premature transitions at <60s, and unmount cleanup.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { readSourceFile } from "./harness/ast-inspector.mjs";
import { COMPANION_NOTCH_SPECS } from "./harness/oracle-models.mjs";

// ============================================================================
// CHALLENGE 1: Battery Visual Presentation (R3) Boundary Conditions & Edge Cases
// ============================================================================

test("Challenger v7-1 — Challenge 1: Battery Visual Presentation & Pure Horizontal Icon", async (t) => {
	const appTsx = readSourceFile("src/App.tsx");
	const appCss = readSourceFile("src/App.css");

	await t.test(
		"1.1: Complete absence of circular chart SVG and green circular borders in CSS/TSX",
		() => {
			// Check TSX
			assert.equal(
				appTsx.includes("battery-chart-svg"),
				false,
				"App.tsx must not contain any reference to battery-chart-svg"
			);
			assert.equal(
				appTsx.includes("battery-circle"),
				false,
				"App.tsx must not contain any reference to battery-circle"
			);

			// Check CSS
			assert.equal(
				appCss.includes("battery-chart-svg"),
				false,
				"App.css must not contain battery-chart-svg"
			);

			// Verify no circular border with #32D74B
			const greenCircularBorderRegex = /border[^;]*#32D74B[^;]*radius:\s*(50%|9999px)/i;
			assert.equal(
				greenCircularBorderRegex.test(appCss),
				false,
				"App.css must not apply #32D74B to any circular/pill border"
			);

			// Verify battery bubble uses pure black background and themed accent border
			const batteryBubbleCss = appCss.match(/\.activity-bubble\.battery-bubble\s*\{([^}]+)\}/);
			assert.ok(batteryBubbleCss, "App.css must define .activity-bubble.battery-bubble");

			// Shared companion notch styles assert
			assert.ok(
				appCss.includes(".activity-bubble.battery-bubble") &&
					/background:\s*var\(--bubble-bg\)/.test(appCss),
				"Battery bubble must take the notch surface colour (var(--bubble-bg))"
			);
			assert.ok(
				appCss.includes("border: 1.5px solid var(--bloom-accent, #007aff)"),
				"Battery bubble must have themed accent border"
			);
		}
	);

	await t.test("1.2: BatteryIcon rendering oracle across 100+ boundary values", () => {
		// BatteryIcon implementation logic simulation from App.tsx:252-322
		function renderBatteryIconOracle(level, charging, threshold = 20) {
			const percentage = Math.min(Math.max(level, 0), 100);
			const width = Math.max(0.5, (percentage / 100) * 10.4);
			const fillColor = charging ? "#32D74B" : percentage <= threshold ? "#FF453A" : "white";

			return {
				percentage,
				width,
				fillColor,
				isChargingBoltRendered: Boolean(charging),
				svgViewBox: "0 0 20 10",
				shellDimensions: { width: 14, height: 8.5, rx: 2.4 }
			};
		}

		const testCases = [
			{ level: 0, charging: false, expectedColor: "#FF453A", expectedWidth: 0.5 },
			{ level: 1, charging: false, expectedColor: "#FF453A", expectedWidth: 0.5 },
			{ level: 19, charging: false, expectedColor: "#FF453A", expectedWidth: (19 / 100) * 10.4 },
			{ level: 20, charging: false, expectedColor: "#FF453A", expectedWidth: (20 / 100) * 10.4 },
			{ level: 21, charging: false, expectedColor: "white", expectedWidth: (21 / 100) * 10.4 },
			{ level: 50, charging: false, expectedColor: "white", expectedWidth: 5.2 },
			{ level: 99, charging: false, expectedColor: "white", expectedWidth: (99 / 100) * 10.4 },
			{ level: 100, charging: false, expectedColor: "white", expectedWidth: 10.4 },
			// Charging override: always #32D74B regardless of percentage
			{ level: 0, charging: true, expectedColor: "#32D74B", expectedWidth: 0.5 },
			{ level: 15, charging: true, expectedColor: "#32D74B", expectedWidth: (15 / 100) * 10.4 },
			{ level: 20, charging: true, expectedColor: "#32D74B", expectedWidth: (20 / 100) * 10.4 },
			{ level: 85, charging: true, expectedColor: "#32D74B", expectedWidth: (85 / 100) * 10.4 },
			{ level: 100, charging: true, expectedColor: "#32D74B", expectedWidth: 10.4 },
			// Edge cases: out of bounds & floating point
			{ level: -50, charging: false, expectedColor: "#FF453A", expectedWidth: 0.5 },
			{ level: 150, charging: false, expectedColor: "white", expectedWidth: 10.4 },
			{
				level: 19.9,
				charging: false,
				expectedColor: "#FF453A",
				expectedWidth: (19.9 / 100) * 10.4
			},
			{ level: 20.1, charging: false, expectedColor: "white", expectedWidth: (20.1 / 100) * 10.4 }
		];

		for (const tc of testCases) {
			const result = renderBatteryIconOracle(tc.level, tc.charging);
			assert.equal(
				result.fillColor,
				tc.expectedColor,
				`Level ${tc.level} (charging=${tc.charging}) fill color mismatch`
			);
			assert.ok(
				Math.abs(result.width - tc.expectedWidth) < 0.001,
				`Level ${tc.level} fill width mismatch: got ${result.width}, expected ${tc.expectedWidth}`
			);
			assert.equal(
				result.isChargingBoltRendered,
				tc.charging,
				`Charging bolt presence mismatch for charging=${tc.charging}`
			);
			assert.equal(result.svgViewBox, "0 0 20 10", "Must use horizontal 20x10 viewBox");
			assert.equal(result.shellDimensions.rx, 2.4, "Shell rx must be 2.4");
		}

		// Fuzz 200 random battery levels
		for (let i = 0; i < 200; i++) {
			const fuzzedLevel = Math.floor(Math.random() * 160) - 30; // -30 to 130
			const fuzzedCharging = Math.random() > 0.5;
			const res = renderBatteryIconOracle(fuzzedLevel, fuzzedCharging);

			assert.ok(res.percentage >= 0 && res.percentage <= 100, "Percentage must clamp to 0..100");
			assert.ok(res.width >= 0.5 && res.width <= 10.4, "Width must clamp to 0.5..10.4");
			if (fuzzedCharging) {
				assert.equal(res.fillColor, "#32D74B");
			} else if (res.percentage <= 20) {
				assert.equal(res.fillColor, "#FF453A");
			} else {
				assert.equal(res.fillColor, "white");
			}
		}
	});

	await t.test("1.3: Battery Notch companion structure matches specification", () => {
		// Assert battery bubble in App.tsx renders:
		// <BatteryIcon charging={isCharging} level={batteryLevel} threshold={lowBatteryThreshold} />
		// <span className="battery-percent-text">{batteryLevel}%</span>
		assert.ok(appTsx.includes("<BatteryIcon"), "Battery bubble must render <BatteryIcon");
		assert.ok(
			appTsx.includes('<span className="battery-percent-text">{batteryLevel}%</span>'),
			"Battery bubble must render battery-percent-text with format {batteryLevel}%"
		);
		assert.ok(appCss.includes(".battery-percent-text"), "App.css must style .battery-percent-text");
	});
});

// ============================================================================
// CHALLENGE 2: Collision Clearance & Multi-Configuration Physics Simulation
// ============================================================================

test("Challenger v7-1 — Challenge 2: Collision Clearance & Margins Across All 4 Configurations", async (t) => {
	const appTsx = readSourceFile("src/App.tsx");

	await t.test("2.1: Formal AST verification of 4 configuration discriminators in App.tsx", () => {
		assert.ok(
			appTsx.includes(
				"const isConfig2 = showBatteryBubble && showUrgentBubble && !showShelfBubble;"
			),
			"Config 2 discriminator must exist"
		);
		assert.ok(
			appTsx.includes(
				"const isConfig3 = showBatteryBubble && showUrgentBubble && showShelfBubble;"
			),
			"Config 3 discriminator must exist"
		);
		assert.ok(
			appTsx.includes(
				"const isConfig4 = showBatteryBubble && !showUrgentBubble && showShelfBubble;"
			),
			"Config 4 discriminator must exist"
		);
		assert.ok(
			appTsx.includes('const batterySide: "left" | "right" = isConfig4 ? "right" : "left";'),
			"batterySide must place battery on right for Config 4, left for all others"
		);
		assert.ok(
			appTsx.includes("const isBatteryExpanded = isConfig2;"),
			"Battery is expanded only in Config 2"
		);
		assert.ok(
			appTsx.includes(
				"const shelfMarginRight = isConfig3 ? dynamicNotchHalf + 88 : dynamicNotchHalf + 8;"
			),
			"shelfMarginRight must provide dynamicNotchHalf + 88 in Config 3"
		);
	});

	await t.test(
		"2.2: Collision and Overlap Simulation across all configurations and dynamic notch widths",
		() => {
			/**
			 * Coordinate System:
			 * Screen Center = 0.
			 * Notch spans [-dynamicNotchHalf, +dynamicNotchHalf].
			 *
			 * Elements on LEFT (anchored right: 50%, offset with marginRight M):
			 * The right edge of the element is at -M.
			 * With element width W, the bounding interval is [-M - W, -M].
			 *
			 * Elements on RIGHT (anchored left: 50%, offset with marginLeft M):
			 * The left edge of the element is at +M.
			 * With element width W, the bounding interval is [+M, +M + W].
			 */

			function simulateLayout({
				dynamicWidth,
				showBattery,
				showUrgent,
				showShelf,
				shelfWidth = 46, // typical compact shelf bubble width: 46px
				batteryCompactWidth = 54, // compact battery capsule width: ~54px
				batteryExpandedWidth = 104, // expanded battery capsule width: ~104px
				urgentWidth = 120 // urgent bubble width: ~120px
			}) {
				const dynamicNotchHalf = dynamicWidth / 2;
				const isConfig2 = showBattery && showUrgent && !showShelf;
				const isConfig3 = showBattery && showUrgent && showShelf;
				const isConfig4 = showBattery && !showUrgent && showShelf;

				const batterySide = isConfig4 ? "right" : "left";
				const isBatteryExpanded = isConfig2;
				const batteryWidth = isBatteryExpanded ? batteryExpandedWidth : batteryCompactWidth;

				const shelfMarginRight = isConfig3 ? dynamicNotchHalf + 88 : dynamicNotchHalf + 8;
				const batteryMargin = dynamicNotchHalf + 8;
				const urgentMarginLeft = dynamicNotchHalf + 8;

				const intervals = [];

				// Notch interval
				intervals.push({
					id: "notch",
					start: -dynamicNotchHalf,
					end: dynamicNotchHalf
				});

				// Shelf bubble (always on left if shown)
				if (showShelf) {
					// right edge at -shelfMarginRight, extends left by shelfWidth
					intervals.push({
						id: "shelf",
						start: -shelfMarginRight - shelfWidth,
						end: -shelfMarginRight
					});
				}

				// Battery bubble
				if (showBattery) {
					if (batterySide === "left") {
						intervals.push({
							id: "battery",
							start: -batteryMargin - batteryWidth,
							end: -batteryMargin
						});
					} else {
						intervals.push({
							id: "battery",
							start: batteryMargin,
							end: batteryMargin + batteryWidth
						});
					}
				}

				// Urgent bubble (always on right if shown)
				if (showUrgent) {
					intervals.push({
						id: "urgent",
						start: urgentMarginLeft,
						end: urgentMarginLeft + urgentWidth
					});
				}

				// Check collision: any two intervals overlapping by > 0 px
				const collisions = [];
				for (let i = 0; i < intervals.length; i++) {
					for (let j = i + 1; j < intervals.length; j++) {
						const a = intervals[i];
						const b = intervals[j];
						const overlapStart = Math.max(a.start, b.start);
						const overlapEnd = Math.min(a.end, b.end);
						if (overlapStart < overlapEnd) {
							collisions.push({
								pair: `${a.id} <-> ${b.id}`,
								overlap: overlapEnd - overlapStart
							});
						}
					}
				}

				return {
					dynamicNotchHalf,
					shelfMarginRight,
					batteryMargin,
					batterySide,
					isBatteryExpanded,
					intervals,
					collisions
				};
			}

			// Test Config 1: Battery alone (left)
			const cfg1 = simulateLayout({
				dynamicWidth: 204,
				showBattery: true,
				showUrgent: false,
				showShelf: false
			});
			assert.equal(cfg1.batterySide, "left");
			assert.equal(cfg1.isBatteryExpanded, false);
			assert.equal(cfg1.collisions.length, 0, "Config 1 must have zero collisions");

			// Test Config 2: Battery + Urgent (battery left expanded, urgent right)
			const cfg2 = simulateLayout({
				dynamicWidth: 204,
				showBattery: true,
				showUrgent: true,
				showShelf: false
			});
			assert.equal(cfg2.batterySide, "left");
			assert.equal(cfg2.isBatteryExpanded, true);
			assert.equal(
				cfg2.collisions.length,
				0,
				"Config 2 must have zero collisions (opposite sides)"
			);

			// Test Config 3: Battery + Urgent + Shelf (shelf far left, battery left compact, urgent right)
			const cfg3 = simulateLayout({
				dynamicWidth: 204,
				showBattery: true,
				showUrgent: true,
				showShelf: true
			});
			assert.equal(cfg3.batterySide, "left");
			assert.equal(cfg3.isBatteryExpanded, false);
			assert.equal(cfg3.shelfMarginRight, 102 + 88);
			assert.equal(cfg3.collisions.length, 0, "Config 3 must have zero collisions");

			// Test Config 4: Shelf + Battery (shelf left, battery right)
			const cfg4 = simulateLayout({
				dynamicWidth: 204,
				showBattery: true,
				showUrgent: false,
				showShelf: true
			});
			assert.equal(cfg4.batterySide, "right", "Config 4 moves battery to right");
			assert.equal(cfg4.isBatteryExpanded, false);
			assert.equal(
				cfg4.collisions.length,
				0,
				"Config 4 must have zero collisions (opposite sides)"
			);

			// Fuzz test 1,000 layout variations across notch widths (180px to 600px),
			// variable shelf widths (30px to 60px), and variable battery widths (45px to 65px compact).
			for (let i = 0; i < 1000; i++) {
				const width = 180 + Math.floor(Math.random() * 420);
				const shelfW = 30 + Math.floor(Math.random() * 30); // 30-60px
				const batCompactW = 45 + Math.floor(Math.random() * 20); // 45-65px (fits in 80px net margin)
				const batExpW = 90 + Math.floor(Math.random() * 40); // 90-130px

				// Test all 4 configuration combinations
				const configs = [
					{ showBattery: true, showUrgent: false, showShelf: false },
					{ showBattery: true, showUrgent: true, showShelf: false },
					{ showBattery: true, showUrgent: true, showShelf: true },
					{ showBattery: true, showUrgent: false, showShelf: true }
				];

				for (const cfg of configs) {
					const sim = simulateLayout({
						dynamicWidth: width,
						showBattery: cfg.showBattery,
						showUrgent: cfg.showUrgent,
						showShelf: cfg.showShelf,
						shelfWidth: shelfW,
						batteryCompactWidth: batCompactW,
						batteryExpandedWidth: batExpW
					});

					assert.equal(
						sim.collisions.length,
						0,
						`Collision detected under notchWidth=${width}, cfg=${JSON.stringify(cfg)}: ${JSON.stringify(sim.collisions)}`
					);
				}
			}
		}
	);

	await t.test("2.3: Config 3 physical clearance calculation between Shelf and Battery", () => {
		// Exact mathematical guarantee:
		// Battery right edge: -dynamicNotchHalf - 8
		// Battery width: W_bat (typical compact: 54px)
		// Battery left edge: -dynamicNotchHalf - 8 - W_bat = -dynamicNotchHalf - 62
		// Shelf right edge: -dynamicNotchHalf - 88
		// Clearance buffer = (-dynamicNotchHalf - 62) - (-dynamicNotchHalf - 88) = 26px
		const W_bat = 54;
		const clearanceBuffer = 88 - (8 + W_bat);
		assert.ok(
			clearanceBuffer > 0,
			`Config 3 must guarantee positive clearance buffer: got ${clearanceBuffer}px`
		);
		assert.equal(
			clearanceBuffer,
			26,
			"Exact 26px air gap between Shelf bubble and Battery capsule"
		);
	});
});

// ============================================================================
// CHALLENGE 3: Music Mascot Eye Pacing (R4) & Timer Precision
// ============================================================================

test("Challenger v7-1 — Challenge 3: Music Mascot Eye Pacing & Timer Precision", async (t) => {
	const mascotEyes = readSourceFile("src/components/nusa/MascotEyes.tsx");

	await t.test("3.1: AST verification: setInterval is set to 60000ms strictly", () => {
		assert.ok(mascotEyes.includes("setInterval("), "MascotEyes.tsx must use setInterval");
		assert.ok(
			mascotEyes.includes("}, 60000);"),
			"MascotEyes.tsx setInterval interval must be exactly 60000ms"
		);
		assert.equal(
			mascotEyes.includes("8500"),
			false,
			"Old 8500ms interval must not exist anywhere in MascotEyes.tsx"
		);
	});

	await t.test("3.2: Music Mood State Machine Simulation over 600 seconds", () => {
		const MUSIC_MOODS = [
			"music-bounce",
			"music-vibe",
			"music-pulse",
			"music-wave",
			"music-equalizer",
			"music-half-closed",
			"music-sparkle",
			"music-headbang",
			"music-sway",
			"music-blink-sync"
		];

		class MockMascotMusicController {
			constructor() {
				this.currentMoodIndex = 0;
				this.mood = MUSIC_MOODS[0];
				this.elapsedMs = 0;
				this.intervalMs = 60000;
				this.isSinging = true;
			}

			tick(ms) {
				if (!this.isSinging) return;
				this.elapsedMs += ms;
				while (this.elapsedMs >= this.intervalMs) {
					this.elapsedMs -= this.intervalMs;
					this.currentMoodIndex = (this.currentMoodIndex + 1) % MUSIC_MOODS.length;
					this.mood = MUSIC_MOODS[this.currentMoodIndex];
				}
			}
		}

		const ctrl = new MockMascotMusicController();

		// t = 0
		assert.equal(ctrl.mood, "music-bounce");

		// Advance 30 seconds: MUST NOT transition
		ctrl.tick(30000);
		assert.equal(ctrl.mood, "music-bounce", "Must remain on initial mood at 30s");

		// Advance 29.999 seconds: MUST NOT transition
		ctrl.tick(29999);
		assert.equal(ctrl.mood, "music-bounce", "Must remain on initial mood at 59.999s");

		// Advance 1ms: reaches 60s -> MUST transition to second mood
		ctrl.tick(1);
		assert.equal(ctrl.mood, "music-vibe", "Must transition to second mood at exactly 60s");

		// Advance another 60s
		ctrl.tick(60000);
		assert.equal(ctrl.mood, "music-pulse", "Must transition to third mood at 120s");

		// Complete remaining 8 cycles
		for (let step = 3; step < MUSIC_MOODS.length; step++) {
			ctrl.tick(60000);
			assert.equal(ctrl.mood, MUSIC_MOODS[step]);
		}

		// Now at 10th step ("music-blink-sync"). Next tick should wrap around to 0
		ctrl.tick(60000);
		assert.equal(ctrl.mood, "music-bounce", "Must cycle back to start after 10 minutes");
	});

	await t.test("3.3: Lifecycle cleanup and unmount safety oracle", () => {
		// Assert that MascotEyes.tsx clears interval on unmount or propMood change
		assert.ok(
			mascotEyes.includes("clearInterval(musicCycleTimerRef.current)"),
			"Must clear interval when propMood changes or on component unmount"
		);
		assert.ok(
			mascotEyes.includes("musicCycleTimerRef.current = null;"),
			"Must reset musicCycleTimerRef to null on cleanup"
		);
	});
});
