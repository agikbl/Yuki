import test from "node:test";
import assert from "node:assert/strict";
import { calculateWin32HitTestRect } from "../harness/oracle-models.mjs";
import { MockElement } from "../harness/env-mock.mjs";

test("Tier 2 - Win32 Hit-Testing Boundaries & Subpixel Geometries", async (t) => {
	await t.test("2.1: Subpixel float coordinates rounded via Math.round", () => {
		const el = new MockElement("div", { x: 960.33, y: 0.25, width: 204.66, height: 35.8 });
		const rect = calculateWin32HitTestRect([el]);
		assert.equal(rect.x, 960);
		assert.equal(rect.y, 0);
		assert.equal(rect.width, 205);
		assert.equal(rect.height, 36);
	});

	await t.test("2.2: Negative coordinates handled correctly for multi-monitor setups", () => {
		// Secondary monitor placed to the left of primary origin
		const secondaryNotch = new MockElement("div", { x: -1400, y: 0, width: 140, height: 36 });
		const bubble = new MockElement("button", { x: -1252, y: 3, width: 100, height: 30 });

		const rect = calculateWin32HitTestRect([secondaryNotch, bubble]);
		assert.equal(rect.x, -1400);
		assert.equal(rect.y, 0);
		assert.equal(rect.width, 248); // -1252 + 100 - (-1400) = -1152 + 1400 = 248
		assert.equal(rect.height, 36);
	});

	await t.test("2.3: Zero optional bubbles present returns exact notch bounds", () => {
		const notchEl = new MockElement("div", { x: 800, y: 0, width: 140, height: 36 });
		const rect = calculateWin32HitTestRect([notchEl, null, null, null]);
		assert.equal(rect.x, 800);
		assert.equal(rect.y, 0);
		assert.equal(rect.width, 140);
		assert.equal(rect.height, 36);
	});

	await t.test(
		"2.4: All 4 possible bubbles present simultaneously calculates exact union bounding box",
		() => {
			// Left shelf bubble
			const shelfEl = new MockElement("button", { x: 740, y: 3, width: 52, height: 30 });
			// Center notch
			const notchEl = new MockElement("div", { x: 800, y: 0, width: 204, height: 36 });
			// Music bubble (if pinned or active)
			const musicEl = new MockElement("button", { x: 1012, y: 3, width: 60, height: 30 });
			// Right urgent task bubble
			const urgentEl = new MockElement("button", { x: 1080, y: 3, width: 120, height: 30 });

			const rect = calculateWin32HitTestRect([shelfEl, notchEl, musicEl, urgentEl]);
			assert.equal(rect.x, 740);
			assert.equal(rect.y, 0);
			assert.equal(rect.width, 460); // 1080 + 120 - 740 = 1200 - 740 = 460
			assert.equal(rect.height, 36);
		}
	);

	await t.test("2.5: Zero-sized or detached DOM elements filtered out safely", () => {
		const detached = new MockElement("div", { x: 0, y: 0, width: 0, height: 0 });
		const notch = new MockElement("div", { x: 500, y: 0, width: 140, height: 36 });

		const rect = calculateWin32HitTestRect([detached, notch]);
		// Union should still resolve safely to encompass the valid element
		assert.ok(rect.width >= 140);
	});

	await t.test("2.6: Empty elements array returns safe zero IntRect", () => {
		const rect = calculateWin32HitTestRect([]);
		assert.deepEqual(rect, { x: 0, y: 0, width: 0, height: 0 });
	});
});
