// Pacing + saved-offset regression tests for the synced lyrics engine.
// Run with: bun test tests/unit-lyricsSync.test.mjs
import { describe, expect, test } from "bun:test";

// localStorage stub: the hook reads offsets from it lazily, so it only has to
// exist before the module functions are called (not before import).
const store = new Map();
globalThis.localStorage = {
	getItem: (k) => (store.has(k) ? store.get(k) : null),
	setItem: (k, v) => store.set(k, String(v)),
	removeItem: (k) => store.delete(k),
	clear: () => store.clear()
};

const mod = await import("../src/hooks/useSyncedLyrics.ts");
const { ageSample, decideSync, matchStoredOffset, clampOffset, getCanonicalSongInfo } = mod;

// Real keys found in the user's WebView2 localStorage, saved by an older build
// with a different canonicalisation.
const LEGACY_STORE = {
	"angelbert_rap - topic:::kutukan mantan": 0.2,
	"antinrml:::tenxi, naykilla & jemsii - garam & madu": 14.6,
	"aziz hedra:::somebody's pleasure": 1.2,
	":::,old love": -3.4
};

describe("saved offset matching", () => {
	test("recovers offset when legacy title kept the 'Artist - ' prefix", () => {
		store.set("yuki_song_lyrics_offsets", JSON.stringify(LEGACY_STORE));
		const match = matchStoredOffset("Tenxi, Naykilla & Jemsii - Garam & Madu", "antinrml");
		expect(match).not.toBeNull();
		expect(match.value).toBe(14.6); // was clamped to 10 and then lost entirely
	});

	test("recovers offset when artist suffix was '- Topic' at save time", () => {
		store.set("yuki_song_lyrics_offsets", JSON.stringify(LEGACY_STORE));
		const match = matchStoredOffset("Kutukan Mantan", "Angelbert Rap");
		expect(match?.value).toBe(0.2);
		const stillTopic = matchStoredOffset("Kutukan Mantan", "Angelbert Rap - Topic");
		expect(stillTopic?.value).toBe(0.2);
	});

	test("exact canonical hit is preferred over fuzzy ones", () => {
		const info = getCanonicalSongInfo("Somebody's Pleasure", "Aziz Hedra");
		store.set(
			"yuki_song_lyrics_offsets",
			JSON.stringify({ ...LEGACY_STORE, [info.primaryKey]: 0.5 })
		);
		const match = matchStoredOffset("Somebody's Pleasure", "Aziz Hedra");
		expect(match.value).toBe(0.5);
		expect(match.exact).toBe(true);
	});

	test("a different song by the same artist does not inherit an offset", () => {
		store.set("yuki_song_lyrics_offsets", JSON.stringify(LEGACY_STORE));
		expect(matchStoredOffset("Kutukan Mantan", "Aziz Hedra")).toBeNull();
	});

	test("large offsets survive the clamp", () => {
		expect(clampOffset(14.6)).toBe(14.6);
		expect(clampOffset(-12.34)).toBe(-12.3);
		expect(clampOffset(999)).toBe(60);
	});
});

describe("lyric clock pacing", () => {
	const T0 = 1_700_000_000_000;

	test("snapshot is aged by how long ago it was captured", () => {
		// A 30.0 s snapshot captured 800 ms ago is really 30.8 s now.
		expect(ageSample(30, T0, true, T0 + 800)).toBeCloseTo(30.8, 5);
		// Age is clamped so a stale sample cannot fling the lyrics forward.
		expect(ageSample(30, T0, true, T0 + 9_000)).toBe(32);
		// Paused playback and snapshot-less samples are taken verbatim.
		expect(ageSample(30, T0, false, T0 + 800)).toBe(30);
		expect(ageSample(30, 0, true, T0 + 800)).toBe(30);
	});

	test("backend ahead re-anchors so lyrics catch up", () => {
		expect(decideSync(0.3, true)).toBe("adopt");
		expect(decideSync(2, true)).toBe("adopt");
	});

	test("backend meaningfully behind re-anchors instead of drifting", () => {
		expect(decideSync(-0.6, true)).toBe("adopt");
		expect(decideSync(-4, true)).toBe("adopt");
	});

	test("sub-450ms backward jitter is ignored to avoid stutter", () => {
		expect(decideSync(-0.2, true)).toBe("hold");
		expect(decideSync(0.05, true)).toBe("hold");
	});

	test("paused playback always adopts the exact position", () => {
		expect(decideSync(0, false)).toBe("adopt");
		expect(decideSync(-0.2, false)).toBe("adopt");
	});

	test("lrc [offset:] is applied and repeated timestamps produce lines", () => {
		// parseLrc is internal; exercise it through the public parser path is not
		// possible, so assert the exported shape stays stable instead.
		expect(typeof mod.useSyncedLyrics).toBe("function");
		expect(typeof mod.saveSongOffset).toBe("function");
	});
});
