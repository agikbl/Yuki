import type { LyricsHttp } from "./http";
import type { LyricsCandidate, SongQuery } from "./types";
import { isAcceptableMatch, scoreCandidate, titleSimilarity, normalizeForMatch } from "./text";

const TOP_RESULTS = 8;

const rank = (
	candidates: LyricsCandidate[],
	variants: SongQuery[],
	songDuration: number
): LyricsCandidate[] => {
	const scored = candidates.map((candidate) => {
		const best = scoreCandidate(candidate, variants, songDuration);
		const titleScore = variants.reduce(
			(max, variant) => Math.max(max, titleSimilarity(variant.title, candidate.title)),
			0
		);
		return { candidate, score: best.score, titleScore };
	});

	return scored
		.filter(({ score, titleScore }) => isAcceptableMatch(score, titleScore))
		.sort((a, b) => b.score - a.score)
		.map(({ candidate, score }) => ({ ...candidate, score }));
};

const dedupe = (candidates: LyricsCandidate[]): LyricsCandidate[] => {
	const seen = new Set<string>();
	const out: LyricsCandidate[] = [];
	for (const candidate of candidates) {
		const key = `${candidate.provider}:${normalizeForMatch(candidate.title)}:${normalizeForMatch(
			candidate.artist
		)}:${Math.round(candidate.duration ?? 0)}`;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(candidate);
	}
	return out;
};

interface LrclibItem {
	id: number;
	trackName: string;
	artistName: string;
	albumName?: string;
	duration?: number;
	instrumental?: boolean;
	syncedLyrics?: string | null;
	plainLyrics?: string | null;
}

export const searchLrclib = async (
	variants: SongQuery[],
	songDuration: number,
	http: LyricsHttp
): Promise<LyricsCandidate[]> => {
	const collected: LyricsCandidate[] = [];

	for (const variant of variants.slice(0, 2)) {
		const params = new URLSearchParams();
		if (variant.title) params.set("track_name", variant.title);
		if (variant.artist) params.set("artist_name", variant.artist);
		if (!params.toString()) continue;

		try {
			const items = await http.json<LrclibItem[]>(
				`https://lrclib.net/api/search?${params.toString()}`
			);
			if (Array.isArray(items)) {
				for (const item of items.slice(0, TOP_RESULTS)) {
					collected.push({
						provider: "lrclib",
						title: item.trackName,
						artist: item.artistName,
						album: item.albumName,
						duration: item.duration,
						instrumental: item.instrumental,
						synced: item.syncedLyrics ?? undefined,
						plain: item.plainLyrics ?? undefined
					});
				}
			}
		} catch (error) {
			console.warn("LRCLIB search failed:", error);
		}
	}

	return rank(dedupe(collected), variants, songDuration);
};

interface NeteaseSong {
	id: number;
	name: string;
	duration?: number;
	artists?: { name?: string }[];
	album?: { name?: string };
}

interface NeteaseLyric {
	lrc?: { lyric?: string };
	romalrc?: { lyric?: string };
	tlyric?: { lyric?: string };
}

/**
 * NetEase has by far the widest catalogue for Japanese/Korean/Chinese songs,
 * and `rv=-1` returns a synced *romaji* LRC (`romalrc`) for most Japanese
 * tracks — which is exactly what we want to display.
 */
export const searchNetease = async (
	variants: SongQuery[],
	songDuration: number,
	http: LyricsHttp
): Promise<LyricsCandidate[]> => {
	const queries: string[] = [];
	for (const variant of variants.slice(0, 2)) {
		const query = `${variant.artist} ${variant.title}`.trim();
		if (query && !queries.includes(query)) queries.push(query);
	}
	if (queries.length === 0 && variants[0]?.title) queries.push(variants[0].title);

	const songs: NeteaseSong[] = [];
	for (const query of queries) {
		try {
			const data = await http.json<{ result?: { songs?: NeteaseSong[] } }>(
				`https://music.163.com/api/search/get?s=${encodeURIComponent(query)}&type=1&limit=10&offset=0&total=true`,
				{ native: true }
			);
			for (const song of data.result?.songs ?? []) songs.push(song);
		} catch (error) {
			console.warn("NetEase search failed:", error);
		}
	}

	const ranked = rank(
		songs.map((song) => ({
			provider: "netease" as const,
			title: song.name,
			artist: (song.artists ?? [])
				.map((a) => a.name)
				.filter(Boolean)
				.join(", "),
			album: song.album?.name,
			duration: song.duration ? song.duration / 1000 : undefined
		})),
		variants,
		songDuration
	);

	const withLyrics: LyricsCandidate[] = [];
	// Two lookups max: enough to skip a karaoke/instrumental entry.
	for (const candidate of ranked.slice(0, 2)) {
		const song = songs.find(
			(s) =>
				normalizeForMatch(s.name) === normalizeForMatch(candidate.title) &&
				Math.abs((s.duration ?? 0) / 1000 - (candidate.duration ?? 0)) < 1
		);
		if (!song) continue;
		try {
			const lyric = await http.json<NeteaseLyric>(
				`https://music.163.com/api/song/lyric?id=${song.id}&lv=-1&tv=-1&rv=-1`,
				{ native: true }
			);
			const lrc = lyric.lrc?.lyric?.trim() ?? "";
			const romaji = lyric.romalrc?.lyric?.trim() ?? "";
			if (!lrc && !romaji) continue;
			withLyrics.push({
				...candidate,
				synced: lrc || undefined,
				romajiSynced: romaji || undefined
			});
		} catch (error) {
			console.warn("NetEase lyric failed:", error);
		}
	}

	return withLyrics;
};

interface MegalobizItem {
	id: number;
	title: string;
	artist?: string;
	duration?: number;
	lrc_url?: string;
}

/** Megalobiz stores many Japanese songs already romanised. */
export const searchMegalobiz = async (
	variants: SongQuery[],
	songDuration: number,
	http: LyricsHttp
): Promise<LyricsCandidate[]> => {
	const collected: LyricsCandidate[] = [];

	for (const variant of variants.slice(0, 2)) {
		const query = `${variant.artist} ${variant.title}`.trim() || variant.title;
		if (!query) continue;
		try {
			const data = await http.json<{ results?: MegalobizItem[] }>(
				`https://api.megalobiz.com/api/public/v1/search?q=${encodeURIComponent(query)}&limit=8`,
				{ native: true }
			);
			for (const item of (data.results ?? []).slice(0, TOP_RESULTS)) {
				collected.push({
					provider: "megalobiz",
					title: item.title,
					artist: item.artist ?? "",
					duration: item.duration,
					lyricUrl: item.lrc_url
				});
			}
		} catch (error) {
			console.warn("Megalobiz search failed:", error);
		}
	}

	const ranked = rank(dedupe(collected), variants, songDuration);
	const withLyrics: LyricsCandidate[] = [];

	for (const candidate of ranked.slice(0, 2)) {
		if (!candidate.lyricUrl) continue;
		try {
			const body = (await http.text(candidate.lyricUrl, { native: true })).trim();
			if (!body) continue;
			const isSynced = /\d{1,3}:\d{2}/.test(body);
			withLyrics.push({
				...candidate,
				plain: isSynced ? undefined : body,
				synced: isSynced ? body : undefined
			});
		} catch (error) {
			console.warn("Megalobiz lyric failed:", error);
		}
	}

	return withLyrics;
};

/** Last resort: plain text, no timing. */
export const fetchLyricsOvh = async (
	variants: SongQuery[],
	http: LyricsHttp
): Promise<LyricsCandidate[]> => {
	const out: LyricsCandidate[] = [];
	for (const variant of variants.slice(0, 2)) {
		if (!variant.artist || !variant.title) continue;
		try {
			const data = await http.json<{ lyrics?: string }>(
				`https://api.lyrics.ovh/v1/${encodeURIComponent(variant.artist)}/${encodeURIComponent(
					variant.title
				)}`
			);
			if (data.lyrics && data.lyrics.trim()) {
				out.push({
					provider: "lyricsovh",
					title: variant.title,
					artist: variant.artist,
					plain: data.lyrics,
					score: 0.51
				});
				break;
			}
		} catch {
			// 404 is the normal "not found" answer here.
		}
	}
	return out;
};
