import { createHttp, type LyricsHttp } from "./http";
import { distributePlainLyrics, hasTimestamps, parseLrc } from "./lrc";
import { fetchLyricsOvh, searchLrclib, searchMegalobiz, searchNetease } from "./providers";
import { buildQueries, hasJapanese, hasKana, isRomajiText } from "./text";
import type { LyricsCandidate, ResolvedLyrics, SongQuery } from "./types";

export interface ResolveOptions {
	/** Show Japanese lyrics romanised when the provider offers it. */
	preferRomaji?: boolean;
	http?: LyricsHttp;
}

interface LyricText {
	lines: ReturnType<typeof parseLrc>;
	synced: boolean;
	romaji: boolean;
}

/** Picks the best text a candidate can offer (romaji → synced → plain). */
const extractText = (
	candidate: LyricsCandidate,
	duration: number,
	preferRomaji: boolean
): LyricText | null => {
	// Only romanise real Japanese lyrics: NetEase also fills `romalrc` with
	// pinyin for Chinese songs, which would be gibberish on screen.
	const romajiUsable =
		preferRomaji && !!candidate.romajiSynced && (!candidate.synced || hasKana(candidate.synced));
	if (romajiUsable) {
		const lines = parseLrc(candidate.romajiSynced!);
		if (lines.length > 0) return { lines, synced: true, romaji: true };
	}

	const syncedSource = candidate.synced;
	if (syncedSource) {
		if (hasTimestamps(syncedSource)) {
			const lines = parseLrc(syncedSource);
			if (lines.length > 0) {
				return { lines, synced: true, romaji: isRomajiText(syncedSource) };
			}
		}
		// Untimed LRC (NetEase "unsynced" entries) — treat as plain text.
		const lines = distributePlainLyrics(syncedSource, duration);
		if (lines.length > 0) {
			return { lines, synced: false, romaji: isRomajiText(syncedSource) };
		}
	}

	if (candidate.plain) {
		const lines = distributePlainLyrics(candidate.plain, duration);
		if (lines.length > 0) {
			return { lines, synced: false, romaji: isRomajiText(candidate.plain) };
		}
	}

	return null;
};

const romajiBonus = (candidate: LyricsCandidate): number => {
	if (
		candidate.romajiSynced &&
		(!candidate.synced || hasKana(candidate.synced)) &&
		parseLrc(candidate.romajiSynced).length > 0
	) {
		return 0.12;
	}
	if (candidate.synced && isRomajiText(candidate.synced) && hasJapanese(candidate.synced)) {
		return 0.08;
	}
	return 0;
};

/**
 * Resolves lyrics for a media session song.
 *
 * Providers are queried in parallel and every hit is scored against the title
 * (plus artist and duration), so a same-named song by another artist, a karaoke
 * track, or a "Lemonade" for "Lemon" can no longer win just by being first.
 * Japanese songs get their synced romaji LRC from NetEase when available.
 */
export const resolveLyrics = async (
	query: SongQuery,
	options: ResolveOptions = {}
): Promise<ResolvedLyrics | null> => {
	const http = options.http ?? createHttp();
	const preferRomaji = options.preferRomaji !== false;
	const variants = buildQueries(query.title, query.artist);
	if (variants.length === 0) return null;

	const [lrclibCandidates, neteaseCandidates] = await Promise.all([
		searchLrclib(variants, query.duration, http).catch(() => []),
		searchNetease(variants, query.duration, http).catch(() => [])
	]);

	let pool: LyricsCandidate[] = [...neteaseCandidates, ...lrclibCandidates];

	const usable = pool.filter((candidate) => {
		if (candidate.instrumental) return false;
		return Boolean(candidate.synced || candidate.plain || candidate.romajiSynced);
	});

	const instrumentalHit = pool.some((candidate) => candidate.instrumental);

	if (usable.length === 0) {
		const megalobiz = await searchMegalobiz(variants, query.duration, http).catch(() => []);
		pool = [...pool, ...megalobiz];
		usable.push(...megalobiz);
	}

	if (usable.length === 0) {
		const ovh = await fetchLyricsOvh(variants, http).catch(() => []);
		pool = [...pool, ...ovh];
		usable.push(...ovh);
	}

	if (usable.length === 0) {
		if (instrumentalHit) {
			return {
				lines: [],
				provider: "lrclib",
				title: query.title,
				artist: query.artist,
				synced: false,
				romaji: false,
				instrumental: true
			};
		}
		return null;
	}

	const scored = usable
		.map((candidate) => ({
			candidate,
			adjusted: (candidate.score ?? 0) + (preferRomaji ? romajiBonus(candidate) : 0)
		}))
		.sort((a, b) => b.adjusted - a.adjusted);

	let chosen: { candidate: LyricsCandidate; text: LyricText } | null = null;
	for (const { candidate } of scored) {
		const text = extractText(candidate, query.duration, preferRomaji);
		if (text) {
			chosen = { candidate, text };
			break;
		}
	}
	if (!chosen) return null;

	const { candidate, text } = chosen;
	return {
		lines: text.lines,
		provider: candidate.provider,
		title: candidate.title,
		artist: candidate.artist,
		synced: text.synced,
		romaji: text.romaji,
		instrumental: false
	};
};
