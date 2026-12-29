import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type { LyricLine, ResolvedLyrics } from "../lyrics/types";
import { resolveLyrics } from "../lyrics/resolve";

export type { LyricLine };

export interface UseSyncedLyricsProps {
	trackTitle: string;
	artist: string;
	currentTime?: number;
	duration?: number;
	positionMs?: number;
	positionUpdatedAt?: number;
	isPlaying?: boolean;
	enabled?: boolean;
}

export interface SyncedLyricsState {
	lyrics: LyricLine[];
	isLoading: boolean;
	statusMsg: string;
	activeIdx: number;
	activeLineText: string;
	livePosition: number;
	leadOffset: number;
	updateLeadOffset: (delta: number) => void;
	saveLeadOffset: () => boolean;
	isSaved: boolean;
	formatSecs: (s: number) => string;
	progressPercent: number;
	remainingSecs: number;
	cleanTitle: string;
	cleanArtist: string;
}

export const cleanTrack = (raw: string): string => {
	if (!raw) return "";
	return raw
		.replace(/^\(\d+\+?\)\s*/, "") // Strip YouTube tab notification prefixes like "(1) "
		.replace(
			/\(.*?(official|audio|video|lyrics|feat|ft\.|remaster|version|with|deluxe|lyric).*?\)/gi,
			""
		)
		.replace(
			/\[.*?(official|audio|video|lyrics|feat|ft\.|remaster|version|with|deluxe|lyric).*?\]/gi,
			""
		)
		.replace(/- (official|audio|video|lyrics|remaster|radio|live|deluxe).*$/gi, "")
		.trim();
};

export const isMediaAd = (rawTitle: string, rawArtist: string): boolean => {
	const t = (rawTitle || "").toLowerCase();
	const a = (rawArtist || "").toLowerCase();
	return (
		t.startsWith("shortened:") ||
		t.startsWith("ad:") ||
		t.startsWith("advertisement") ||
		a.includes("video ad upload channel") ||
		a.includes("advertisement") ||
		a === "ad"
	);
};

export interface CanonicalSongInfo {
	canonicalTitle: string;
	canonicalArtist: string;
	primaryKey: string;
	fallbackKey: string;
	rawKey: string;
}

export const getCanonicalSongInfo = (rawTitle: string, rawArtist: string): CanonicalSongInfo => {
	let title = cleanTrack(rawTitle || "");
	let artist = cleanTrack(rawArtist || "");

	const genericArtists = new Set([
		"google chrome",
		"chrome",
		"youtube",
		"spotify",
		"brave",
		"firefox",
		"msedge",
		"edge",
		"unknown artist",
		"unknown"
	]);

	if (genericArtists.has(artist.toLowerCase())) {
		artist = "";
	}

	// Strip VEVO / Topic channel suffix (e.g. AzizHedraaVEVO -> AzizHedraa)
	artist = artist
		.replace(/vevo$/i, "")
		.replace(/ - topic$/i, "")
		.trim();

	// Handle "Artist - Title" embedded in title (common on YouTube and web players)
	const dashMatch = title.match(/^(.+?)\s+-\s+(.+)$/);
	if (dashMatch) {
		const possibleArtist = dashMatch[1].trim();
		const possibleTitle = dashMatch[2].trim();
		const pLow = possibleArtist.toLowerCase();
		const aLow = artist.toLowerCase();
		const aNoSpace = aLow.replace(/\s+/g, "");
		const pNoSpace = pLow.replace(/\s+/g, "");

		if (
			!artist ||
			genericArtists.has(aLow) ||
			aLow === pLow ||
			aNoSpace.startsWith(pNoSpace) ||
			pNoSpace.startsWith(aNoSpace)
		) {
			artist = possibleArtist;
			title = possibleTitle;
		} else {
			title = possibleTitle;
		}
	}

	// If title still starts with artist + " - "
	if (artist && title.toLowerCase().startsWith(artist.toLowerCase() + " - ")) {
		title = title.slice(artist.length + 3).trim();
	}

	const primaryArtist = artist
		? artist
				.split(/[,;&/]/)[0]
				.trim()
				.toLowerCase()
		: "";
	const canonicalTitle = title.trim().toLowerCase();
	const canonicalArtist = primaryArtist;

	const primaryKey = `${canonicalArtist}:::${canonicalTitle}`;
	const fallbackKey = `:::${canonicalTitle}`;
	const rawKey = `${(rawArtist || "").toLowerCase().trim()}:::${(rawTitle || "").toLowerCase().trim()}`;

	return {
		canonicalTitle,
		canonicalArtist,
		primaryKey,
		fallbackKey,
		rawKey
	};
};

export const getSongKey = (title: string, artist: string): string => {
	const info = getCanonicalSongInfo(title, artist);
	return info.primaryKey;
};

export const OFFSET_STORE_KEY = "yuki_song_lyrics_offsets";
// Generous on purpose: real saved songs needed +14.6s, and the old ±10s clamp
// silently cut those down (which reads to the user as lyrics that are "late").
export const OFFSET_MIN = -60;
export const OFFSET_MAX = 60;

export const clampOffset = (v: number): number =>
	Math.round(Math.max(OFFSET_MIN, Math.min(OFFSET_MAX, v)) * 10) / 10;

// Aggressive normalisation so offsets saved by older builds still match: those
// used raw "Artist - Topic ::: Artist - Title" keys, while the current
// canonical form strips the topic/VEVO suffix and the leading artist prefix.
const normalizeKeyPart = (raw: string): string =>
	(raw || "")
		.toLowerCase()
		.replace(/[_\u2010-\u2015]/g, " ")
		.replace(/\bvevo\b/g, " ")
		.replace(/\s*-\s*topic\b/g, " ")
		.replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
		.replace(/[^a-z0-9]+/g, " ")
		.trim();

const readOffsetMap = (): Record<string, number> | null => {
	try {
		const raw = localStorage.getItem(OFFSET_STORE_KEY);
		if (!raw) return null;
		const map = JSON.parse(raw);
		if (!map || typeof map !== "object") return null;
		return map as Record<string, number>;
	} catch (e) {
		console.warn("Failed to read saved song offsets:", e);
		return null;
	}
};

export interface StoredOffsetMatch {
	value: number;
	key: string;
	/** true when the value was found under the current canonical key */
	exact: boolean;
}

/**
 * Resolves the saved lead offset for a song. Exact canonical keys are tried
 * first, then every stored key is compared in normalised form, so offsets
 * saved before a canonicalisation change keep working.
 */
export const matchStoredOffset = (title: string, artist: string): StoredOffsetMatch | null => {
	if (!title || !title.trim()) return null;
	const map = readOffsetMap();
	if (!map) return null;

	const info = getCanonicalSongInfo(title, artist);

	for (const key of [info.primaryKey, info.fallbackKey, info.rawKey]) {
		if (!key) continue;
		const val = map[key];
		if (typeof val === "number" && !Number.isNaN(val)) {
			return { value: val, key, exact: true };
		}
	}

	const nArtist = normalizeKeyPart(info.canonicalArtist);
	const nRawArtist = normalizeKeyPart(artist);
	const nTitle = normalizeKeyPart(info.canonicalTitle || title);
	if (!nTitle) return null;

	let looseMatch: StoredOffsetMatch | null = null;

	for (const key of Object.keys(map)) {
		const val = map[key];
		if (typeof val !== "number" || Number.isNaN(val)) continue;

		const sep = key.indexOf(":::");
		const storedArtist = sep >= 0 ? key.slice(0, sep) : "";
		const storedTitle = sep >= 0 ? key.slice(sep + 3) : key;
		const nStoredArtist = normalizeKeyPart(storedArtist);
		const nStoredTitle = normalizeKeyPart(storedTitle);
		if (!nStoredTitle) continue;

		const artistOk =
			!nStoredArtist ||
			(!!nArtist && nStoredArtist === nArtist) ||
			(!!nRawArtist && nStoredArtist === nRawArtist);
		if (!artistOk) continue;

		const titleOk =
			nStoredTitle === nTitle ||
			nStoredTitle.endsWith(` ${nTitle}`) ||
			nTitle.endsWith(` ${nStoredTitle}`);
		if (!titleOk) continue;

		if (nStoredTitle === nTitle) return { value: val, key, exact: false };
		if (!looseMatch) looseMatch = { value: val, key, exact: false };
	}

	return looseMatch;
};

export const getSavedSongOffset = (title: string, artist: string): number | null => {
	const match = matchStoredOffset(title, artist);
	return match ? match.value : null;
};

export const saveSongOffset = (title: string, artist: string, offset: number) => {
	if (!title || !title.trim()) return;
	try {
		const info = getCanonicalSongInfo(title, artist);
		const map = readOffsetMap() || {};
		const clamped = clampOffset(offset);

		map[info.primaryKey] = clamped;
		if (info.fallbackKey) {
			map[info.fallbackKey] = clamped;
		}
		if (info.rawKey) {
			map[info.rawKey] = clamped;
		}

		localStorage.setItem(OFFSET_STORE_KEY, JSON.stringify(map));
	} catch (e) {
		console.warn("Failed to save song offset:", e);
	}
};

/**
 * Re-stores an offset that was found under a legacy key onto the current
 * canonical keys, so the next lookup is an exact hit even if the metadata
 * keeps drifting.
 */
export const persistCanonicalOffset = (title: string, artist: string, offset: number) => {
	saveSongOffset(title, artist, offset);
};

// ── Pacing helpers (pure, exported so they can be unit-tested) ────────────

/**
 * Ages a media-session snapshot by how long ago it was captured. The backend
 * reports the position it saw at `updatedAt`; ignoring that age is what made
 * lyrics render late, so every sample is shifted forward by it.
 */
export const ageSample = (
	posSec: number,
	updatedAt: number,
	playing: boolean,
	nowMs: number
): number => {
	if (!playing || !updatedAt) return posSec;
	const age = (nowMs - updatedAt) / 1000;
	if (!Number.isFinite(age) || age <= 0) return posSec;
	return posSec + Math.min(age, 2);
};

/**
 * Decides whether a fresh backend sample should re-anchor the lyric clock.
 * Large either-way deltas are seeks; a backend that is ahead (or meaningfully
 * behind) re-anchors too, so the clock can never creep permanently late.
 * Only sub-450 ms backward jitter is ignored, to stop text stuttering.
 */
export const decideSync = (deltaSec: number, playing: boolean): "adopt" | "hold" => {
	if (!playing) return "adopt";
	if (Math.abs(deltaSec) > 1.5) return "adopt";
	if (deltaSec > 0.12) return "adopt";
	if (deltaSec < -0.45) return "adopt";
	return "hold";
};

// In-memory zero-latency cache to prevent re-fetching across song switches
const lyricsMemoryCache = new Map<string, LyricLine[]>();

export function useSyncedLyrics({
	trackTitle,
	artist,
	currentTime = 0,
	duration = 0,
	positionMs = 0,
	positionUpdatedAt = 0,
	isPlaying = false,
	enabled = true
}: UseSyncedLyricsProps): SyncedLyricsState {
	const [lyrics, setLyrics] = useState<LyricLine[]>([]);
	const [isLoading, setIsLoading] = useState<boolean>(false);
	const [statusMsg, setStatusMsg] = useState<string>("");
	const [activeIdx, setActiveIdx] = useState<number>(0);

	// Per-song lead offset from localStorage (defaults to 0.0s if unsaved)
	const [leadOffset, setLeadOffset] = useState<number>(() => {
		if (trackTitle && trackTitle.trim() !== "") {
			const saved = getSavedSongOffset(trackTitle, artist);
			if (saved !== null) return saved;
		}
		return 0.0;
	});

	const [isSaved, setIsSaved] = useState<boolean>(() => {
		if (trackTitle && trackTitle.trim() !== "") {
			return getSavedSongOffset(trackTitle, artist) !== null;
		}
		return false;
	});

	// Re-sync saved song offset when track title or artist changes. Legacy
	// entries are migrated onto the current canonical keys on the way through,
	// so an offset saved months ago survives metadata/canonicalisation changes.
	useEffect(() => {
		if (!trackTitle || trackTitle.trim() === "") return;
		const match = matchStoredOffset(trackTitle, artist);
		if (match) {
			setLeadOffset(clampOffset(match.value));
			setIsSaved(true);
			if (!match.exact) persistCanonicalOffset(trackTitle, artist, match.value);
		} else {
			setLeadOffset(0.0);
			setIsSaved(false);
		}
	}, [trackTitle, artist]);

	const updateLeadOffset = useCallback(
		(delta: number) => {
			setLeadOffset((prev) => {
				const next = clampOffset(prev + delta);
				const saved = getSavedSongOffset(trackTitle, artist);
				if (saved !== null && Math.abs(saved - next) < 0.01) {
					setIsSaved(true);
				} else {
					setIsSaved(false);
				}
				return next;
			});
		},
		[trackTitle, artist]
	);

	const saveLeadOffset = useCallback(() => {
		if (!trackTitle || trackTitle.trim() === "" || isMediaAd(trackTitle, artist)) return false;
		saveSongOffset(trackTitle, artist, leadOffset);
		setIsSaved(true);
		return true;
	}, [trackTitle, artist, leadOffset]);

	// ── Lyrics resolution ──────────────────────────────────────────────────
	// Romaji preference for Japanese songs (settings: yuki-lyrics-romaji).
	const [preferRomaji, setPreferRomaji] = useState<boolean>(
		() => localStorage.getItem("yuki-lyrics-romaji") !== "false"
	);

	useEffect(() => {
		const unlisten = listen<{ key: string; value?: string }>("settings-changed", (event) => {
			if (event.payload?.key !== "yuki-lyrics-romaji") return;
			const value = String(event.payload.value ?? "true");
			setPreferRomaji(value !== "false");
		});
		return () => {
			unlisten.then((fn) => fn()).catch(() => {});
		};
	}, []);

	// Providers are searched through src/lyrics/resolve.ts: LRCLIB + NetEase in
	// parallel, Megalobiz (frequently already romanised) and lyrics.ovh only as
	// fallbacks. Every hit is scored against title/artist/duration, so a
	// similar-looking but wrong song can no longer win just by being first.
	useEffect(() => {
		if (!enabled || !trackTitle || trackTitle.trim() === "") {
			setLyrics([]);
			setStatusMsg("Tidak ada media aktif");
			return;
		}

		if (isMediaAd(trackTitle, artist)) {
			setLyrics([]);
			setStatusMsg("Sedang memutar iklan YouTube...");
			setIsLoading(false);
			return;
		}

		const songInfo = getCanonicalSongInfo(trackTitle, artist);
		const cacheKey = `${songInfo.primaryKey}:::${preferRomaji ? "romaji" : "original"}`;

		const cached = lyricsMemoryCache.get(cacheKey);
		if (cached) {
			setLyrics(cached);
			setStatusMsg(cached.length === 0 ? "Lirik tidak ditemukan" : "");
			setIsLoading(false);
			return;
		}

		let isMounted = true;
		setIsLoading(true);
		setStatusMsg("Mencari lirik...");

		resolveLyrics({ title: trackTitle, artist, duration }, { preferRomaji })
			.then((result: ResolvedLyrics | null) => {
				if (!isMounted) return;

				if (!result || result.lines.length === 0) {
					lyricsMemoryCache.set(cacheKey, []);
					setLyrics([]);
					setStatusMsg(
						result?.instrumental
							? "♪ Lagu Instrumental ♪"
							: `Lirik tidak ditemukan untuk "${cleanTrack(trackTitle)}"`
					);
					return;
				}

				lyricsMemoryCache.set(cacheKey, result.lines);
				setLyrics(result.lines);
				setStatusMsg("");
				console.info(
					"[lyrics]",
					result.provider,
					"|",
					result.title,
					"-",
					result.artist,
					result.synced ? "(synced)" : "(plain)",
					result.romaji ? "(romaji)" : ""
				);
			})
			.catch((error) => {
				console.error("Failed to load lyrics:", error);
				if (isMounted) {
					setLyrics([]);
					setStatusMsg("Koneksi lirik offline");
				}
			})
			.finally(() => {
				if (isMounted) setIsLoading(false);
			});

		return () => {
			isMounted = false;
		};
	}, [trackTitle, artist, duration, enabled, preferRomaji]);

	// ── Live position engine ────────────────────────────────────────────────
	// The media worker hands us a *snapshot* (position_ms) plus the wall-clock
	// moment it was taken (position_updated_at). By the time React renders it,
	// that snapshot is already a few hundred ms old, so it has to be aged by
	// (now - position_updated_at) before being used — otherwise every sample
	// drags the lyrics back and they end up permanently behind the audio.
	// We then extrapolate from a monotonic local clock (anchor + elapsed)
	// instead of accumulating tick deltas, so a late render cannot accumulate
	// as drift. Corrections are allowed in both directions: a backend sample
	// that shows we are ahead re-aligns us too, which is what stops the slow
	// "getting later and later" creep the old monotonic-only rule caused.
	const perfNow = useCallback(
		() => (typeof performance !== "undefined" ? performance.now() : Date.now()),
		[]
	);

	const initialPos = positionMs > 0 ? positionMs / 1000 : currentTime || 0;
	const [livePosition, setLivePosition] = useState<number>(initialPos);

	const anchorPosRef = useRef<number>(initialPos);
	const anchorPerfRef = useRef<number>(perfNow());
	const prevTrackKeyRef = useRef<string>(`${trackTitle}:::${artist}`);

	const adoptSample = useCallback(
		(target: number) => {
			const bounded = duration > 0 ? Math.min(Math.max(0, target), duration) : Math.max(0, target);
			anchorPosRef.current = bounded;
			anchorPerfRef.current = perfNow();
			setLivePosition(bounded);
		},
		[duration, perfNow]
	);

	useEffect(() => {
		const rawSec = positionMs > 0 ? positionMs / 1000 : currentTime || 0;
		const trackKey = `${trackTitle}:::${artist}`;
		const target = ageSample(rawSec, positionUpdatedAt, isPlaying, Date.now());

		// Track changed: start clean at the reported position.
		if (prevTrackKeyRef.current !== trackKey) {
			prevTrackKeyRef.current = trackKey;
			adoptSample(target);
			return;
		}

		if (!isPlaying) {
			adoptSample(target);
			return;
		}

		const elapsed = (perfNow() - anchorPerfRef.current) / 1000;
		const current = anchorPosRef.current + Math.max(0, elapsed);

		// Seek / loop / resume / drift in either direction → re-anchor.
		if (decideSync(target - current, true) === "adopt") {
			adoptSample(target);
		}
		// Otherwise the delta is polling jitter; keep extrapolating (no stutter).
	}, [
		positionMs,
		currentTime,
		positionUpdatedAt,
		trackTitle,
		artist,
		isPlaying,
		adoptSample,
		perfNow
	]);

	useEffect(() => {
		if (!enabled) return;

		const tick = () => {
			if (!isPlaying) {
				setLivePosition(anchorPosRef.current);
				return;
			}
			const elapsed = Math.max(0, (perfNow() - anchorPerfRef.current) / 1000);
			const next = anchorPosRef.current + elapsed;
			setLivePosition(duration > 0 ? Math.min(next, duration) : next);
		};

		tick();
		const interval = setInterval(tick, 40); // 25 FPS: smooth without hogging the webview
		return () => clearInterval(interval);
	}, [isPlaying, duration, enabled, perfNow]);

	// Active Line Synchronization
	useEffect(() => {
		if (lyrics.length === 0) {
			setActiveIdx(0);
			return;
		}
		let match = 0;
		const effectiveTime = livePosition + leadOffset;
		for (let i = 0; i < lyrics.length; i++) {
			if (lyrics[i].time <= effectiveTime) {
				match = i;
			} else {
				break;
			}
		}
		setActiveIdx(match);
	}, [livePosition, lyrics, leadOffset]);

	const formatSecs = useCallback((s: number) => {
		const safe = Math.max(0, Math.floor(s));
		const m = Math.floor(safe / 60);
		const sec = safe % 60;
		return `${m}:${String(sec).padStart(2, "0")}`;
	}, []);

	const progressPercent =
		duration > 0 ? Math.min(100, Math.max(0, (livePosition / duration) * 100)) : 0;
	const remainingSecs = Math.max(0, (duration || 0) - livePosition);

	const activeLineText = lyrics.length > 0 && lyrics[activeIdx] ? lyrics[activeIdx].text : "";

	const isAd = isMediaAd(trackTitle, artist);
	let displayTitle = cleanTrack(trackTitle);
	const artistClean = cleanTrack(artist || "");
	const primaryArtist = artistClean ? artistClean.split(/[,;&/]/)[0].trim() : "";
	if (artistClean && displayTitle.toLowerCase().startsWith(artistClean.toLowerCase() + " - ")) {
		displayTitle = displayTitle.slice(artistClean.length + 3).trim();
	} else if (
		primaryArtist &&
		displayTitle.toLowerCase().startsWith(primaryArtist.toLowerCase() + " - ")
	) {
		displayTitle = displayTitle.slice(primaryArtist.length + 3).trim();
	}
	if (!displayTitle) displayTitle = trackTitle;
	if (isAd) {
		displayTitle = `[Iklan] ${displayTitle}`;
	}

	return {
		lyrics,
		isLoading,
		statusMsg: isAd ? "Sedang memutar iklan YouTube..." : statusMsg,
		activeIdx,
		activeLineText: isAd ? "Sedang memutar iklan YouTube" : activeLineText,
		livePosition,
		leadOffset,
		updateLeadOffset,
		saveLeadOffset,
		isSaved,
		formatSecs,
		progressPercent,
		remainingSecs,
		cleanTitle: displayTitle,
		cleanArtist: isAd ? "Iklan YouTube" : artist || "Unknown Artist"
	};
}
