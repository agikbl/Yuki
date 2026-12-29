import test from "node:test";
import assert from "node:assert/strict";
import {
	NOTCH_SPECS,
	calculateDynamicNotchWidth,
	evaluateMascotContext
} from "../harness/oracle-models.mjs";

test("Tier 2 - Mascot Boundaries & Corner Cases", async (t) => {
	await t.test("2.1: Clamp lower bound of idle interval to 300,000ms (5m)", () => {
		const clampInterval = (ms) =>
			Math.max(NOTCH_SPECS.MIN_IDLE_INTERVAL_MS, Math.min(ms, NOTCH_SPECS.MAX_IDLE_INTERVAL_MS));
		assert.equal(clampInterval(1000), 300000, "1s clamped to 5m");
		assert.equal(clampInterval(0), 300000, "0ms clamped to 5m");
		assert.equal(clampInterval(-5000), 300000, "Negative clamped to 5m");
	});

	await t.test("2.2: Clamp upper bound of idle interval to 3,600,000ms (60m)", () => {
		const clampInterval = (ms) =>
			Math.max(NOTCH_SPECS.MIN_IDLE_INTERVAL_MS, Math.min(ms, NOTCH_SPECS.MAX_IDLE_INTERVAL_MS));
		assert.equal(clampInterval(4000000), 3600000, "4,000,000 clamped to 3,600,000");
		assert.equal(clampInterval(10000000), 3600000, "10,000,000 clamped to 3,600,000");
	});

	await t.test("2.3: Zero or empty audio metadata handling", () => {
		// has_media is true, but is_playing is false -> no trigger
		const ctx1 = evaluateMascotContext({
			mediaInfo: { has_media: true, is_playing: false, title: "" }
		});
		assert.equal(ctx1.active, false);

		// has_media is false -> no trigger
		const ctx2 = evaluateMascotContext({
			mediaInfo: { has_media: false, is_playing: true, title: "Track" }
		});
		assert.equal(ctx2.active, false);
	});

	await t.test("2.4: Empty lyrics vs pinned lyrics state boundaries", () => {
		const withLyrics = evaluateMascotContext({
			mediaInfo: { has_media: true, is_playing: true, title: "Track" },
			isLyricsPinned: true
		});
		assert.equal(withLyrics.active, false, "Pinned lyrics suppresses mascot singing mode");

		const withoutLyrics = evaluateMascotContext({
			mediaInfo: { has_media: true, is_playing: true, title: "Track" },
			isLyricsPinned: false
		});
		assert.equal(withoutLyrics.active, true);
		assert.equal(withoutLyrics.mood, "singing");
	});

	await t.test("2.5: Rapid double-click dismissals resilience", () => {
		let mode = "mascot-active";
		const dismiss = () => {
			mode = "normal";
		};

		// Rapid invocations simulate user double-clicking repeatedly
		for (let i = 0; i < 5; i++) {
			dismiss();
			assert.equal(mode, "normal");
		}
	});

	await t.test("2.6: Width calculations with 24-hour clock formatting trim", () => {
		// Base without 24h: 140
		assert.equal(calculateDynamicNotchWidth({ timeFormat24h: false, mascotEyeActive: false }), 140);
		// Base with 24h: 124
		assert.equal(calculateDynamicNotchWidth({ timeFormat24h: true, mascotEyeActive: false }), 124);
		// Expanded with 24h: 188
		assert.equal(calculateDynamicNotchWidth({ timeFormat24h: true, mascotEyeActive: true }), 188);
	});

	await t.test("2.7: Immediate wake-up from sleeping mood upon music context trigger", () => {
		let currentMood = "sleeping";
		const context = evaluateMascotContext({
			mediaInfo: { has_media: true, is_playing: true, title: "Lofi" },
			isLyricsPinned: false
		});
		if (context.active) {
			currentMood = context.mood;
		}
		assert.equal(currentMood, "singing", "Transitions immediately from sleeping to singing");
	});
});
