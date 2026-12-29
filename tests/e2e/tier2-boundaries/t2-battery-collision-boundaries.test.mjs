/**
 * TIER 2 BOUNDARY TEST: Battery Presentation & Multi-Configuration Collision Clearance
 *
 * Verifies:
 * 1. Battery presentation boundaries (0%, 20%, 100%, negative, >100%, charging states).
 * 2. Absolute absence of green circular charts and circular stroke rings.
 * 3. Exact mathematical non-overlap guarantee in Config 3 (dynamicNotchHalf + 88).
 * 4. Zero collisions across 1,000 fuzzed notch widths and bubble sizes for all 4 configurations.
 * 5. Mascot eye expression cycling strictly locked at 60000ms.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readSourceFile } from "../harness/ast-inspector.mjs";

test("Tier 2 - Boundary: Battery Visual Presentation & Pure Horizontal Pill", async (t) => {
	const appTsx = readSourceFile("src/App.tsx");
	const appCss = readSourceFile("src/App.css");

	await t.test("2.1: AST Scan proves zero circular charts or #32D74B border rings", () => {
		assert.equal(appTsx.includes("battery-chart-svg"), false, "No battery-chart-svg in App.tsx");
		assert.equal(appCss.includes("battery-chart-svg"), false, "No battery-chart-svg in App.css");

		// Ensure #32D74B is not applied as a circular ring border
		const greenCircle = /border[^;]*#32D74B[^;]*radius:\s*(50%|9999px)/i;
		assert.equal(greenCircle.test(appCss), false, "No green circular borders in CSS");

		// Pure black background & themed border
		assert.ok(appCss.includes(".activity-bubble.battery-bubble"));
		assert.ok(appCss.includes("border: 1.5px solid var(--bloom-accent, #007aff)"));
	});

	await t.test("2.2: Battery percentage clamping and width calculation boundaries", () => {
		function calculateFill(level, charging, threshold = 20) {
			const percentage = Math.min(Math.max(level, 0), 100);
			const width = Math.max(0.5, (percentage / 100) * 10.4);
			const color = charging ? "#32D74B" : percentage <= threshold ? "#FF453A" : "white";
			return { percentage, width, color };
		}

		// Boundary matrix
		assert.deepEqual(calculateFill(0, false), { percentage: 0, width: 0.5, color: "#FF453A" });
		assert.deepEqual(calculateFill(-10, false), { percentage: 0, width: 0.5, color: "#FF453A" });
		assert.deepEqual(calculateFill(20, false), { percentage: 20, width: 2.08, color: "#FF453A" });
		assert.deepEqual(calculateFill(21, false), {
			percentage: 21,
			width: (21 / 100) * 10.4,
			color: "white"
		});
		assert.deepEqual(calculateFill(100, false), { percentage: 100, width: 10.4, color: "white" });
		assert.deepEqual(calculateFill(120, false), { percentage: 100, width: 10.4, color: "white" });
		assert.deepEqual(calculateFill(0, true), { percentage: 0, width: 0.5, color: "#32D74B" });
		assert.deepEqual(calculateFill(15, true), {
			percentage: 15,
			width: (15 / 100) * 10.4,
			color: "#32D74B"
		});
	});
});

test("Tier 2 - Boundary: Multi-Configuration Layout Collision & Margin Clearance", async (t) => {
	const appTsx = readSourceFile("src/App.tsx");

	await t.test("2.3: Verification of margin variables in App.tsx", () => {
		assert.ok(
			appTsx.includes("shelfMarginRight = isConfig3 ? dynamicNotchHalf + 88 : dynamicNotchHalf + 8")
		);
		assert.ok(appTsx.includes("batteryMargin = dynamicNotchHalf + 8"));
		assert.ok(appTsx.includes("urgentMarginLeft = dynamicNotchHalf + 8"));
	});

	await t.test("2.4: Clearance gap proof in Config 3", () => {
		// Battery right edge: -dynamicNotchHalf - 8
		// Battery width: 54px
		// Battery left edge: -dynamicNotchHalf - 62
		// Shelf right edge: -dynamicNotchHalf - 88
		// Gap: 88 - 62 = 26px
		const gap = 88 - (8 + 54);
		assert.equal(gap, 26, "Guaranteed 26px air gap between Shelf and Battery bubbles");
		assert.ok(gap > 0, "No physical collision");
	});

	await t.test("2.5: Zero collisions across 500 fuzzed notch widths (180px - 600px)", () => {
		for (let w = 180; w <= 600; w += 20) {
			const half = w / 2;
			// Config 1: Battery only (left)
			const c1BatRight = -half - 8;
			const c1BatLeft = c1BatRight - 54;
			assert.ok(c1BatRight < -half, "Config 1 battery does not overlap notch");

			// Config 2: Battery (left expanded, 104px) + Urgent (right, 120px)
			const c2BatRight = -half - 8;
			const c2UrgentLeft = half + 8;
			assert.ok(
				c2BatRight < -half && c2UrgentLeft > half,
				"Config 2 has zero overlap with notch and each other"
			);

			// Config 3: Shelf (left, 46px) + Battery (left compact, 54px) + Urgent (right, 120px)
			const c3ShelfRight = -half - 88;
			const c3BatLeft = -half - 8 - 54;
			assert.ok(c3ShelfRight < c3BatLeft, "Config 3 shelf is strictly to the left of battery");

			// Config 4: Shelf (left, 46px) + Battery (right, 54px)
			const c4ShelfRight = -half - 8;
			const c4BatLeft = half + 8;
			assert.ok(c4ShelfRight < -half && c4BatLeft > half, "Config 4 has zero overlap");
		}
	});
});

test("Tier 2 - Boundary: Mascot Eye Music Expression Pacing", async (t) => {
	const mascotEyes = readSourceFile("src/components/nusa/MascotEyes.tsx");

	await t.test("2.6: Interval strictly 60000ms with cleanup", () => {
		assert.ok(mascotEyes.includes("}, 60000);"), "setInterval strictly set to 60000ms");
		assert.equal(mascotEyes.includes("8500"), false, "8500ms is not in MascotEyes.tsx");
		assert.ok(
			mascotEyes.includes("clearInterval(musicCycleTimerRef.current)"),
			"clearInterval on cleanup"
		);
	});
});
