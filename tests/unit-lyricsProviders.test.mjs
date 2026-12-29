// Lyric provider matching tests.
//   bun test tests/unit-lyricsProviders.test.mjs
// Live network checks (LRCLIB + NetEase) can be skipped with
//   YUKI_SKIP_LIVE_TESTS=1 bun test ...
import { describe, expect, test } from "bun:test";

const mod = await import("../src/lyrics/resolve.ts");
const text = await import("../src/lyrics/text.ts");
const providers = await import("../src/lyrics/providers.ts");

const { resolveLyrics } = mod;
const {
	buildQueries,
	titleSimilarity,
	scoreCandidate,
	isAcceptableMatch,
	cleanSongTitle,
	cleanArtistName
} = text;

const lrc = (label, seconds = 3) =>
	Array.from(
		{ length: 6 },
		(_, i) => `[00:${String(i * seconds).padStart(2, "0")}.00]${label} ${i + 1}`
	).join("\n");

/** Fake provider HTTP layer so scoring can be tested without the network. */
const fakeHttp = (routes) => ({
	async text(url) {
		for (const [fragment, value] of Object.entries(routes)) {
			if (url.includes(fragment)) {
				return typeof value === "function" ? value(url) : JSON.stringify(value);
			}
		}
		throw new Error(`no route for ${url}`);
	},
	async json(url) {
		return JSON.parse(await this.text(url));
	}
});

describe("metadata cleaning", () => {
	test("strips upload fluff but keeps the real title", () => {
		expect(cleanSongTitle("Lemon - Kenshi Yonezu (Official Music Video)")).toBe(
			"Lemon - Kenshi Yonezu"
		);
		expect(cleanSongTitle("【MV】残酷な天使のテーゼ / 高橋洋子")).toBe(
			"残酷な天使のテーゼ / 高橋洋子"
		);
		expect(cleanSongTitle("Somebody's Pleasure (Lyrics)")).toBe("Somebody's Pleasure");
		expect(cleanSongTitle("Garam & Madu (feat. Jemsii)")).toBe("Garam & Madu");
	});

	test("strips artist-side channel fluff", () => {
		expect(cleanArtistName("Angelbert Rap - Topic")).toBe("Angelbert Rap");
		expect(cleanArtistName("AzizHedraaVEVO")).toBe("AzizHedraa");
		expect(cleanArtistName("Official髭男dism")).toBe("Official髭男dism");
		expect(cleanArtistName("Tenxi, Naykilla & Jemsii")).toBe("Tenxi");
	});

	test("builds both readings of an ambiguous dash title", () => {
		const variants = buildQueries("Tenxi, Naykilla & Jemsii - Garam & Madu", "antinrml");
		const pairs = variants.map((v) => `${v.artist}::${v.title}`);
		expect(pairs).toContain("antinrml::Tenxi, Naykilla & Jemsii - Garam & Madu");
		// the "Artist - Title" reading, which is how the YouTube metadata reads
		expect(pairs).toContain("antinrml::Garam & Madu");
		expect(pairs).toContain("antinrml::Tenxi, Naykilla & Jemsii");
	});
});

describe("match scoring", () => {
	const variants = [{ title: "Lemon", artist: "Kenshi Yonezu", duration: 0 }];

	test("similar names are rejected, not shown as the wrong song", () => {
		expect(titleSimilarity("Lemon", "Lemonade")).toBeLessThan(0.45);
		const bad = scoreCandidate(
			{ title: "Lemonade", artist: "Internet Money", duration: 200 },
			variants,
			256
		);
		expect(isAcceptableMatch(bad.score, titleSimilarity("Lemon", "Lemonade"))).toBe(false);
	});

	test("same title, wrong artist loses to the right one", () => {
		const wrong = scoreCandidate(
			{ title: "Lemon", artist: "Karaoke Hits", duration: 256 },
			variants,
			256
		);
		const right = scoreCandidate(
			{ title: "Lemon", artist: "Kenshi Yonezu", duration: 256 },
			variants,
			256
		);
		expect(right.score).toBeGreaterThan(wrong.score);
		expect(isAcceptableMatch(right.score, 1)).toBe(true);
	});

	test("duration mismatch lowers the score", () => {
		const near = scoreCandidate(
			{ title: "Lemon", artist: "Kenshi Yonezu", duration: 255 },
			variants,
			256
		);
		const far = scoreCandidate(
			{ title: "Lemon", artist: "Kenshi Yonezu", duration: 620 },
			variants,
			256
		);
		expect(near.score).toBeGreaterThan(far.score);
	});
});

describe("resolver", () => {
	test("prefers the romaji LRC for Japanese songs", async () => {
		const http = fakeHttp({
			"lrclib.net/api/search": [
				{
					id: 1,
					trackName: "Yoru ni Kakeru",
					artistName: "YOASOBI",
					duration: 259,
					syncedLyrics: lrc("沈むように"),
					plainLyrics: "沈むように"
				}
			],
			"music.163.com/api/search/get": {
				result: {
					songs: [
						{
							id: 1409311773,
							name: "Yoru ni Kakeru",
							duration: 261013,
							artists: [{ name: "YOASOBI" }]
						}
					]
				}
			},
			"music.163.com/api/song/lyric": {
				lrc: { lyric: lrc("沈むように") },
				romalrc: { lyric: lrc("shi zu mu yo u ni") }
			}
		});

		const result = await resolveLyrics(
			{ title: "Yoru ni Kakeru", artist: "YOASOBI", duration: 259 },
			{ preferRomaji: true, http }
		);
		expect(result.provider).toBe("netease");
		expect(result.romaji).toBe(true);
		expect(result.synced).toBe(true);
		expect(result.lines[0].text).toContain("shi zu mu");
	});

	test("falls back to the original script when romaji is off", async () => {
		const http = fakeHttp({
			"lrclib.net/api/search": [],
			"music.163.com/api/search/get": {
				result: {
					songs: [
						{ id: 1, name: "Yoru ni Kakeru", duration: 259000, artists: [{ name: "YOASOBI" }] }
					]
				}
			},
			"music.163.com/api/song/lyric": {
				lrc: { lyric: lrc("沈むように") },
				romalrc: { lyric: lrc("shi zu mu yo u ni") }
			}
		});

		const result = await resolveLyrics(
			{ title: "Yoru ni Kakeru", artist: "YOASOBI", duration: 259 },
			{ preferRomaji: false, http }
		);
		expect(result.romaji).toBe(false);
		expect(result.lines[0].text).toContain("沈むように");
	});

	test("drops the credit block NetEase prepends", async () => {
		const body = [
			"[00:00.000] 作词 : Ayase",
			"[00:00.500] 作曲 : Ayase",
			"[00:01.000] 無敵の笑顔で荒らすメディア",
			"[00:04.000] 知りたいその秘密ミステリアス"
		].join("\n");
		const http = fakeHttp({
			"lrclib.net/api/search": [],
			"music.163.com/api/search/get": {
				result: {
					songs: [{ id: 2, name: "Idol", duration: 213000, artists: [{ name: "YOASOBI" }] }]
				}
			},
			"music.163.com/api/song/lyric": { lrc: { lyric: body } }
		});

		const result = await resolveLyrics(
			{ title: "Idol", artist: "YOASOBI", duration: 213 },
			{ http }
		);
		expect(result.lines.map((l) => l.text)).toEqual([
			"無敵の笑顔で荒らすメディア",
			"知りたいその秘密ミステリアス"
		]);
	});

	test("returns null instead of a wrong song", async () => {
		const http = fakeHttp({
			"lrclib.net/api/search": [
				{
					id: 9,
					trackName: "Lemonade",
					artistName: "Internet Money",
					duration: 200,
					syncedLyrics: lrc("nope")
				}
			],
			"music.163.com/api/search/get": { result: { songs: [] } },
			"api.megalobiz.com/api/public/v1/search": { results: [] },
			"api.lyrics.ovh": { error: "No lyrics found" }
		});
		const result = await resolveLyrics(
			{ title: "Lemon", artist: "Kenshi Yonezu", duration: 256 },
			{ http }
		);
		expect(result).toBeNull();
	});

	test("megalobiz is only reached when the main providers miss", async () => {
		let megalobizCalled = false;
		const http = {
			async text(url) {
				if (url.includes("megalobiz.com/api/public/v1/search")) {
					megalobizCalled = true;
					return JSON.stringify({
						results: [
							{
								id: 5,
								title: "Lemon",
								artist: "",
								duration: 256,
								lrc_url: "https://api.megalobiz.com/api/public/v1/lrc/5?format=lrc"
							}
						]
					});
				}
				if (url.includes("api.megalobiz.com/api/public/v1/lrc")) return lrc("Yume naraba");
				if (url.includes("lrclib.net")) return JSON.stringify([]);
				if (url.includes("music.163.com/api/search/get"))
					return JSON.stringify({ result: { songs: [] } });
				throw new Error("unexpected " + url);
			},
			async json(url) {
				return JSON.parse(await this.text(url));
			}
		};

		const result = await resolveLyrics(
			{ title: "Lemon", artist: "Kenshi Yonezu", duration: 256 },
			{ http }
		);
		expect(megalobizCalled).toBe(true);
		expect(result.provider).toBe("megalobiz");
		expect(result.lines.length).toBeGreaterThan(0);
	});
});

const skipLive = process.env.YUKI_SKIP_LIVE_TESTS === "1";
describe.skipIf(skipLive)("live providers (network)", () => {
	const liveHttp = {
		async text(url) {
			const res = await fetch(url, {
				headers: {
					"LrcLib-Client": "YukiNotch/1.0.0 (https://github.com/Agiksopan)",
					"User-Agent": "YukiNotch/1.0.0",
					Referer: "https://music.163.com/"
				}
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return res.text();
		},
		async json(url) {
			return JSON.parse(await this.text(url));
		}
	};

	test("Japanese song resolves to synced romaji", async () => {
		const result = await resolveLyrics(
			{ title: "夜に駆ける", artist: "YOASOBI", duration: 259 },
			{ preferRomaji: true, http: liveHttp }
		);
		expect(result).not.toBeNull();
		expect(result.lines.length).toBeGreaterThan(5);
		expect(result.romaji).toBe(true);
		expect(result.provider).toBe("netease");
	}, 30000);

	test("Indonesian song still resolves", async () => {
		const result = await resolveLyrics(
			{ title: "Untungnya, Hidup Harus Tetap Berjalan", artist: "Bernadya", duration: 183 },
			{ preferRomaji: true, http: liveHttp }
		);
		expect(result).not.toBeNull();
		expect(result.lines.length).toBeGreaterThan(5);
	}, 30000);

	test("netease search surfaces the romaji field for a Japanese classic", async () => {
		const songs = await liveHttp.json(
			"https://music.163.com/api/search/get?s=" +
				encodeURIComponent("残酷な天使のテーゼ 高橋洋子") +
				"&type=1&limit=3"
		);
		const id = songs.result.songs[0].id;
		const lyric = await liveHttp.json(
			`https://music.163.com/api/song/lyric?id=${id}&lv=-1&tv=-1&rv=-1`
		);
		expect(typeof lyric.romalrc?.lyric).toBe("string");
		expect(lyric.romalrc.lyric.length).toBeGreaterThan(50);
	}, 30000);
});

describe("romaji gating", () => {
	test("pinyin is not shown for a Chinese song", async () => {
		const body = ["[00:01.000] 这一路上走走停停", "[00:05.000] 顺着少年漂流的痕迹"].join("\n");
		const http = fakeHttp({
			"lrclib.net/api/search": [],
			"music.163.com/api/search/get": {
				result: {
					songs: [{ id: 7, name: "起风了", duration: 325000, artists: [{ name: "买辣椒也用券" }] }]
				}
			},
			"music.163.com/api/song/lyric": {
				lrc: { lyric: body },
				romalrc: { lyric: "[00:01.000] zhe yi lu shang zou zou ting ting" }
			}
		});

		const result = await resolveLyrics(
			{ title: "起风了", artist: "买辣椒也用券", duration: 325 },
			{ http }
		);
		expect(result.romaji).toBe(false);
		expect(result.lines[0].text).toContain("这一路上");
	});
});
