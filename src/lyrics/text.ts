import type { LyricsCandidate, SongQuery } from "./types";

/** Words that only appear in upload fluff, never in a real song title. */
const NOISE_BRACKET =
	/official|offizielles|officiel|music\s*video|\bmv\b|\bpv\b|visuali[sz]er|lyric|lyrics|audio|remaster|remastered|radio\s*edit|extended|full\s*ver|short\s*ver|\bhd\b|\bhq\b|\b4k\b|\b8k\b|eng\s*sub|sub\s*indonesia|terjemahan|color\s*coded|colou?r coded|\bdirector'?s?\s*(cut|edit)|performance\s*video|live\s*(at|from|ver|version)|from\s+the\s+.*(ost|soundtrack)|prod(?:uced)?\s*by/i;

const NOISE_SUFFIX =
	/\s*[-–—|｜/]\s*(official\s*(music\s*)?(video|audio|lyric[s]?)?|music\s*video|lyric[s]?\s*video|audio|mv|pv|visuali[sz]er|hd|hq|4k|8k|full\s*ver(sion)?|short\s*ver(sion)?|live|remaster(ed)?|radio\s*edit)\s*$/i;

/** Artist-side fluff: "X - Topic", "XVEVO", "X Official Channel", "X 公式". */
const ARTIST_NOISE =
	/\s*[-–—]\s*topic$|\s*vevo$|\s*official(\s*(channel|music|youtube|artist))?$|\s*(channel|music|records?|entertainment)$|\s*公式$|\s*オフィシャル$/i;

const CREDIT_PREFIX =
	/^(作词|作詞|作曲|编曲|編曲|制作人|製作人|プロデュース|lyrics?\s*(by|:)|composed\s*by|arranged\s*by|producer|music\s*by|written\s*by|mixed\s*by|master(ing|ed)\s*by|recorded\s*by|vocals?|guitar|bass|drums|piano|strings|programming|additional\s*\w+|synthesizer|chorus|出版|发行人|监制|監製)/i;

/** Full-width → ASCII so ＹＵＫＩ and YUKI compare equal. */
const toHalfWidth = (raw: string): string =>
	raw
		.replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
		.replace(/\u3000/g, " ")
		.replace(/[\u2018\u2019]/g, "'")
		.replace(/[\u201C\u201D]/g, '"');

const stripBracketedNoise = (raw: string): string =>
	raw
		.replace(/[（(\[【][^）)\]】]*[）)\]】]/g, (group) => (NOISE_BRACKET.test(group) ? " " : group))
		.trim();

/** Removes "(feat. X)" style guests — they never appear in lyric DBs. */
const stripFeatured = (raw: string): string =>
	raw
		.replace(/\s*[([]\s*(?:feat|ft|featuring|with)\b[^)\]]*[)\]]/gi, " ")
		.replace(/\s+(?:feat|ft|featuring)\.?\s+.*$/i, " ")
		.trim();

export const cleanSongTitle = (raw: string): string => {
	let out = toHalfWidth(raw || "")
		.replace(/^\(\d+\+?\)\s*/, "") // "(1) " YouTube tab counter
		.replace(/【[^】]*】/g, (group) => (NOISE_BRACKET.test(group) ? " " : group));
	out = stripBracketedNoise(stripFeatured(out));
	out = out.replace(NOISE_SUFFIX, "").trim();
	out = out.replace(/\s{2,}/g, " ").replace(/^[-–—|｜/:\s]+|[-–—|｜/:\s]+$/g, "");
	return out.trim();
};

export const cleanArtistName = (raw: string): string => {
	let out = toHalfWidth(raw || "");
	out = out.replace(ARTIST_NOISE, "").trim();
	out = stripBracketedNoise(out);
	// "A, B & C" → "A" : lyric DBs index the primary artist only.
	out = out.split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bx\b|\/|;)\s*/i)[0];
	return out.replace(/\s{2,}/g, " ").trim();
};

/** Comparison form: no punctuation, no case, no accents, `&` == `and`. */
export const normalizeForMatch = (raw: string): string =>
	toHalfWidth(raw || "")
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/&/g, " and ")
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim()
		.replace(/\s{2,}/g, " ");

export const tokenize = (raw: string): Set<string> => {
	const norm = normalizeForMatch(raw);
	if (!norm) return new Set();
	const words = norm.split(" ").filter((w) => w.length > 0);
	// Single latin characters are noise ("m", "v" from "MV"); keep CJK glyphs.
	return new Set(words.filter((w) => w.length > 1 || /[^\x00-\x7F]/.test(w)));
};

export const dice = (a: Set<string>, b: Set<string>): number => {
	if (a.size === 0 || b.size === 0) return 0;
	let shared = 0;
	for (const token of a) if (b.has(token)) shared++;
	return (2 * shared) / (a.size + b.size);
};

/**
 * Containment that respects word boundaries. Plain `startsWith` would rate
 * "Lemonade" as a near-perfect match for "Lemon", which is how a wrong song
 * ends up on screen.
 */
const wordPrefix = (long: string, short: string): boolean =>
	long.startsWith(short) && (long.length === short.length || long[short.length] === " ");

const wordContains = (long: string, short: string): boolean =>
	long === short ||
	long.startsWith(`${short} `) ||
	long.endsWith(` ${short}`) ||
	long.includes(` ${short} `);

/**
 * Title similarity 0..1. Exact normalized equality wins, a word-boundary
 * containment ("Lemon" vs "Lemon Remastered") scores high, otherwise token
 * overlap decides.
 */
export const titleSimilarity = (a: string, b: string): number => {
	const na = normalizeForMatch(a);
	const nb = normalizeForMatch(b);
	if (!na || !nb) return 0;
	if (na === nb) return 1;
	if (wordPrefix(na, nb) || wordPrefix(nb, na)) return 0.92;
	if (wordContains(na, nb) || wordContains(nb, na)) return 0.82;
	return dice(tokenize(na), tokenize(nb));
};

export const artistSimilarity = (a: string, b: string): number => {
	const na = normalizeForMatch(cleanArtistName(a));
	const nb = normalizeForMatch(cleanArtistName(b));
	if (!na || !nb) return 0.5; // unknown artist: neutral, not disqualifying
	if (na === nb) return 1;
	if (wordContains(na, nb) || wordContains(nb, na)) return 0.85;
	return dice(tokenize(na), tokenize(nb));
};

/** How far apart two durations may be before we stop trusting the match. */
const durationScore = (a?: number, b?: number): number => {
	if (!a || !b || !Number.isFinite(a) || !Number.isFinite(b)) return 0.6;
	const diff = Math.abs(a - b);
	if (diff <= 2) return 1;
	if (diff <= 5) return 0.85;
	if (diff <= 10) return 0.65;
	if (diff <= 20) return 0.4;
	return 0.1;
};

/**
 * Query variants for a Windows media title. YouTube hands us "Artist - Title"
 * just as often as "Title - Artist", and the SMTC artist is sometimes the
 * uploader, so every plausible reading is scored instead of picking one.
 */
export const buildQueries = (title: string, artist: string): SongQuery[] => {
	const cleanTitle = cleanSongTitle(title);
	const cleanArtist = cleanArtistName(artist);
	const variants: SongQuery[] = [];

	const push = (t: string, a: string) => {
		const trimmedTitle = cleanSongTitle(t);
		const trimmedArtist = cleanArtistName(a);
		if (!trimmedTitle) return;
		if (
			variants.some(
				(v) =>
					normalizeForMatch(v.title) === normalizeForMatch(trimmedTitle) &&
					normalizeForMatch(v.artist) === normalizeForMatch(trimmedArtist)
			)
		) {
			return;
		}
		variants.push({ title: trimmedTitle, artist: trimmedArtist, duration: 0 });
	};

	const dash = cleanTitle.match(/^(.+?)\s*[-–—|｜]\s*(.+)$/);
	push(cleanTitle, cleanArtist);
	if (dash) {
		push(dash[2], cleanArtist || dash[1]); // "Artist - Title"
		push(dash[1], cleanArtist || dash[2]); // "Title - Artist"
	}
	return variants;
};

export interface ScoredQuery {
	query: SongQuery;
	score: number;
}

/** Scores one provider hit against every query variant, keeping the best. */
export const scoreCandidate = (
	candidate: Pick<LyricsCandidate, "title" | "artist" | "duration">,
	variants: SongQuery[],
	songDuration: number
): { score: number; title: string; artist: string } => {
	const candDuration =
		candidate.duration && candidate.duration > 1000
			? candidate.duration / 1000 // providers that report ms
			: candidate.duration;

	let best = { score: 0, title: candidate.title, artist: candidate.artist };

	for (const variant of variants) {
		const titleScore = titleSimilarity(variant.title, candidate.title);
		const artistScore = artistSimilarity(variant.artist || candidate.artist, candidate.artist);
		const durScore = durationScore(songDuration || variant.duration, candDuration);

		// Title dominates: a wrong song with the right artist must still lose.
		const score = titleScore * 0.58 + artistScore * 0.27 + durScore * 0.15;
		if (score > best.score) {
			best = { score, title: variant.title, artist: variant.artist };
		}
	}
	return best;
};

export const isAcceptableMatch = (score: number, titleScore: number): boolean =>
	titleScore >= 0.45 && score >= 0.5;

export const looksLikeCreditLine = (text: string): boolean => {
	const trimmed = text.replace(/^[\s\-–—:]+/, "").trim();
	if (!trimmed) return true;
	// "Lyrics by: X", "作词 : Ayase", "Produced by X"
	const match = trimmed.match(/^([^:：]{2,28})\s*[:：]\s*\S/);
	if (match && CREDIT_PREFIX.test(match[1])) return true;
	return CREDIT_PREFIX.test(trimmed) && trimmed.length < 60;
};

const KANA = /[\u3040-\u30ff]/;
const CJK = /[\u3400-\u9fff]/;
const LATIN = /[A-Za-z]/;

/** True when the lyric text is mostly romanised/English rather than Japanese. */
export const isRomajiText = (text: string): boolean => {
	const body = text.replace(/\[\d+:\d+(?:[.:]\d+)?\]/g, "").replace(/\[[a-z]+:[^\]]*\]/gi, "");
	let latin = 0;
	let kana = 0;
	let cjk = 0;
	for (const ch of body) {
		if (LATIN.test(ch)) latin++;
		else if (KANA.test(ch)) kana++;
		else if (CJK.test(ch)) cjk++;
	}
	const total = latin + kana + cjk;
	if (total === 0) return false;
	return latin / total > 0.85 && kana + cjk > 0;
};

export const hasJapanese = (text: string): boolean => KANA.test(text) || CJK.test(text);

/**
 * Kana (not just kanji) means the line is genuinely Japanese. Chinese lyrics
 * also contain kanji, and NetEase ships pinyin in the same `romalrc` field —
 * romanising a Chinese song would be nonsense, so kana is the gate.
 */
export const hasKana = (text: string): boolean => KANA.test(text);
