export interface LyricLine {
	id: number;
	time: number;
	text: string;
}

/** The song we are looking for, as reported by the Windows media session. */
export interface SongQuery {
	title: string;
	artist: string;
	duration: number;
}

export type ProviderId = "lrclib" | "netease" | "megalobiz" | "lyricsovh";

/** One provider hit before we decide whether it is really the same song. */
export interface LyricsCandidate {
	provider: ProviderId;
	title: string;
	artist: string;
	album?: string;
	duration?: number;
	/** LRC with timestamps (may be absent for plain-text providers) */
	synced?: string;
	/** Synced romanised LRC (NetEase `romalrc`, mostly Japanese songs) */
	romajiSynced?: string;
	/** Newline separated, untimed */
	plain?: string;
	instrumental?: boolean;
	/** Provider detail endpoint to call once the song is ranked (Megalobiz) */
	lyricUrl?: string;
	/** Filled in by the matcher */
	score?: number;
	matchedTitle?: string;
}

export interface ResolvedLyrics {
	lines: LyricLine[];
	provider: ProviderId;
	/** matched song titles, for the status line / debugging */
	title: string;
	artist: string;
	synced: boolean;
	romaji: boolean;
	instrumental: boolean;
}
