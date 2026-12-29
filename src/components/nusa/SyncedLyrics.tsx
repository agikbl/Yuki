import React from "react";
import { type SyncedLyricsState, useSyncedLyrics } from "../../hooks/useSyncedLyrics";

export interface SyncedLyricsProps {
	trackTitle: string;
	artist: string;
	currentTime?: number;
	duration?: number;
	positionMs?: number;
	positionUpdatedAt?: number;
	isPlaying?: boolean;
	onClose: () => void;
	lyricsState?: SyncedLyricsState;
}

const SyncedLyricsView: React.FC<SyncedLyricsProps & { state: SyncedLyricsState }> = ({
	onClose,
	state
}) => {
	const {
		lyrics,
		isLoading,
		statusMsg,
		activeIdx,
		livePosition,
		leadOffset,
		updateLeadOffset,
		saveLeadOffset,
		isSaved,
		formatSecs,
		progressPercent,
		remainingSecs,
		cleanTitle,
		cleanArtist
	} = state;

	const getDynamicFontSize = (text: string): string => {
		if (!text) return "15px";
		const len = text.length;
		if (len <= 24) return "15.5px";
		if (len <= 36) return "13.5px";
		if (len <= 48) return "12px";
		if (len <= 62) return "11px";
		return "10px";
	};

	const targetY = (activeIdx - 1) * 40;

	return (
		<div className="nusa-lyrics-wrapper">
			{/* Left side: Track Info & Return control */}
			<div className="nusa-lyrics-left">
				<div className="nusa-track-title" title={cleanTitle || "Track"}>
					{cleanTitle || "Not Playing"}
				</div>
				<div className="nusa-track-artist" title={cleanArtist || ""}>
					{cleanArtist || "Unknown Artist"}
				</div>

				<div className="nusa-lyrics-time-row">
					<span>{formatSecs(livePosition)}</span>
					<div className="nusa-mini-bar">
						<div className="nusa-mini-fill" style={{ width: `${progressPercent}%` }} />
					</div>
					<span>-{formatSecs(remainingSecs)}</span>
				</div>

				<div className="nusa-lyrics-btn-row">
					<button
						type="button"
						className="nusa-back-btn"
						onPointerDown={(e) => e.stopPropagation()}
						onMouseDown={(e) => e.stopPropagation()}
						onClick={(e) => {
							e.stopPropagation();
							onClose();
						}}
						title="Return to standard player"
					>
						<svg viewBox="0 0 18 16" width="13" height="12" fill="#ffffff">
							<path d="M4 .8h10a3.2 3.2 0 0 1 3.2 3.2v4.6a3.2 3.2 0 0 1-3.2 3.2H8.4L4.6 15l.5-3.2H4A3.2 3.2 0 0 1 .8 8.6V4A3.2 3.2 0 0 1 4 .8z" />
							<circle cx="6.3" cy="5.4" r="1.3" fill="#000" />
							<circle cx="11.3" cy="5.4" r="1.3" fill="#000" />
						</svg>
						<span>Player</span>
					</button>

					<div
						className="nusa-sync-pills"
						title="Penyesuaian sinkronisasi lirik (Tersimpan otomatis)"
					>
						<button
							type="button"
							className="nusa-sync-pill"
							onPointerDown={(e) => e.stopPropagation()}
							onMouseDown={(e) => e.stopPropagation()}
							onClick={(e) => {
								e.stopPropagation();
								updateLeadOffset(-0.2);
							}}
							title="Perlambat lirik -0.2s"
						>
							-
						</button>
						<span className="nusa-sync-val">
							{leadOffset >= 0 ? `+${leadOffset.toFixed(1)}s` : `${leadOffset.toFixed(1)}s`}
						</span>
						<button
							type="button"
							className="nusa-sync-pill"
							onPointerDown={(e) => e.stopPropagation()}
							onMouseDown={(e) => e.stopPropagation()}
							onClick={(e) => {
								e.stopPropagation();
								updateLeadOffset(0.2);
							}}
							title="Percepat lirik +0.2s"
						>
							+
						</button>
					</div>
				</div>

				{/* Action: Save Offset per Song */}
				<div className="nusa-lyrics-action-section">
					<span className="nusa-lyrics-action-label">Action</span>
					<button
						type="button"
						className={`nusa-lyrics-save-btn ${isSaved ? "saved" : ""}`}
						onPointerDown={(e) => e.stopPropagation()}
						onMouseDown={(e) => e.stopPropagation()}
						onClick={(e) => {
							e.stopPropagation();
							saveLeadOffset();
						}}
						title="Simpan kecepatan sinkronisasi lirik untuk lagu ini"
					>
						{isSaved ? "Saved ✓" : "Save"}
					</button>
				</div>
			</div>

			<div className="nusa-lyrics-divider" />

			{/* Right side: 3-lines smooth rolling lyrics (Display-only) */}
			<div className="nusa-lyrics-right">
				{isLoading ? (
					<div className="nusa-lyrics-empty">
						<div className="nusa-spinner" />
						<span>Mencari lirik...</span>
					</div>
				) : lyrics.length > 0 ? (
					<div className="nusa-roller-viewport">
						<div
							className="nusa-roller-track"
							style={{
								transform: `translateY(-${targetY}px)`
							}}
						>
							{lyrics.map((item, idx) => {
								const isActive = idx === activeIdx;
								return (
									<div
										key={`lyric-${item.id}-${item.time}`}
										className={`nusa-roller-item ${isActive ? "active" : ""}`}
										style={{
											fontSize: isActive ? getDynamicFontSize(item.text) : "11.5px"
										}}
									>
										<span className="nusa-roller-text">{item.text}</span>
									</div>
								);
							})}
						</div>
					</div>
				) : (
					<div className="nusa-lyrics-empty">
						<span>{statusMsg || "Lirik tidak tersedia"}</span>
					</div>
				)}
			</div>
		</div>
	);
};

const SyncedLyricsWithLocalHook: React.FC<SyncedLyricsProps> = (props) => {
	const localState = useSyncedLyrics({
		trackTitle: props.trackTitle,
		artist: props.artist,
		currentTime: props.currentTime,
		duration: props.duration,
		positionMs: props.positionMs,
		positionUpdatedAt: props.positionUpdatedAt,
		isPlaying: props.isPlaying,
		enabled: true
	});
	return <SyncedLyricsView {...props} state={localState} />;
};

export const SyncedLyrics: React.FC<SyncedLyricsProps> = (props) => {
	if (props.lyricsState) {
		return <SyncedLyricsView {...props} state={props.lyricsState} />;
	}
	return <SyncedLyricsWithLocalHook {...props} />;
};
