import React from "react";
import { invoke } from "@tauri-apps/api/core";
import { prayerAudio } from "../../services/prayerService";
import { AnimatePresence, motion } from "framer-motion";
import { BellRing, VolumeX, X } from "lucide-react";
import { MusicNoteIcon } from "../../icons";
import { MascotEyes, type MascotMood } from "../nusa/MascotEyes";
import { Visualizer } from "../Visualizer";
import { BatteryIcon, GreenDownArrowIcon } from "./icons";
import type { SyncedLyricsState } from "../../hooks/useSyncedLyrics";
import type { ActiveFocusSession } from "../../services/focusEngine";
import type { PrayerSchedule } from "../../services/prayerService";
import type { WidgetConfig } from "../StatusWidgetConfig";
import type { MediaInfo, NotchPanel, YukiMode } from "./types";

// The notch's standard (collapsed) view: status widgets on the left, the clock
// in the middle, album art / mascot on the right, plus the activity pulses.
//
// Extracted from App.tsx as one self-contained element. Prop names match the
// values they replace one-for-one, so the markup is unchanged and the compiler
// reports anything that was left behind.
interface StandardNotchViewProps {
	activeFocusSession: ActiveFocusSession | null;
	activePrayerReminder: { prayerName: string } | null;
	albumArtKey: number;
	albumArtUrl: string | null;
	batteryLevel: number;
	formatTimerTime: (totalSeconds: number) => string;
	handleClockClick: (e: React.MouseEvent) => void;
	handleDismissMascot: () => void;
	isCharging: boolean;
	isHovered: boolean;
	isMascotActiveInNotch: boolean;
	isOpen: boolean;
	isPlaying: boolean;
	isTimerFinished: boolean;
	leftWidgetsRef: React.RefObject<HTMLDivElement | null>;
	lowBatteryThreshold: number;
	lyricsState: SyncedLyricsState;
	mascotMood: MascotMood;
	mediaInfo: MediaInfo;
	openNotch: (view: NotchPanel | "music" | "shelf" | "lyrics") => void;
	prayerPreReminderText: string | null;
	prayerSchedule: PrayerSchedule | null;
	renderStatusWidget: (id: string) => React.ReactNode;
	rightWidgetsRef: React.RefObject<HTMLDivElement | null>;
	setActivePrayerReminder: React.Dispatch<React.SetStateAction<{ prayerName: string } | null>>;
	setIsLyricsPinned: (pinned: boolean) => void;
	setShowWaterReminderPulse: (value: boolean) => void;
	setYukiMode: (mode: YukiMode) => void;
	settingsAlbumArtEnabled: boolean;
	settingsCompactGlowEnabled: boolean;
	settingsVisualizerEnabled: boolean;
	showCompactMusicIcons: boolean;
	showLowBatteryPulse: boolean;
	showMusicOnStatusHover: boolean;
	showPowerPulse: boolean;
	showUpdatePulse: boolean;
	showWaterReminderPulse: boolean;
	skipPrevious: () => void;
	statusWidgets: WidgetConfig;
	time: string;
	timeCenterRef: React.RefObject<HTMLDivElement | null>;
	timerSeconds: number;
	updateAvailable: boolean;
	yukiMode: YukiMode;
}

export function StandardNotchView({
	activeFocusSession,
	activePrayerReminder,
	albumArtKey,
	albumArtUrl,
	batteryLevel,
	formatTimerTime,
	handleClockClick,
	handleDismissMascot,
	isCharging,
	isHovered,
	isMascotActiveInNotch,
	isOpen,
	isPlaying,
	isTimerFinished,
	leftWidgetsRef,
	lowBatteryThreshold,
	lyricsState,
	mascotMood,
	mediaInfo,
	openNotch,
	prayerPreReminderText,
	prayerSchedule,
	renderStatusWidget,
	rightWidgetsRef,
	setActivePrayerReminder,
	setIsLyricsPinned,
	setShowWaterReminderPulse,
	setYukiMode,
	settingsAlbumArtEnabled,
	settingsCompactGlowEnabled,
	settingsVisualizerEnabled,
	showCompactMusicIcons,
	showLowBatteryPulse,
	showMusicOnStatusHover,
	showPowerPulse,
	showUpdatePulse,
	showWaterReminderPulse,
	skipPrevious,
	statusWidgets,
	time,
	timeCenterRef,
	timerSeconds,
	updateAvailable,
	yukiMode
}: StandardNotchViewProps) {
	return (
		<motion.div
			key="standard-view-group"
			initial={{ opacity: 0, y: -5 }}
			animate={{ opacity: 1, y: 0 }}
			exit={{ opacity: 0, y: 5, transition: { duration: 0.1 } }}
			transition={{ duration: 0.2 }}
			style={{ width: "100%" }}
		>
			<div className="main-row">
				<AnimatePresence mode="wait">
					{activePrayerReminder && !isOpen ? (
						<motion.div
							key="prayer-reminder-pulse-view"
							initial={{ opacity: 0, scale: 0.95, filter: "blur(4px)" }}
							animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
							exit={{ opacity: 0, scale: 1.05, filter: "blur(4px)" }}
							className="power-pulse-content"
							onClick={(e) => {
								e.stopPropagation();
								setActivePrayerReminder(null);
								openNotch("prayer");
							}}
							style={{ cursor: "pointer", gap: "8px" }}
							title={`Waktu ${activePrayerReminder.prayerName} masuk! Klik untuk buka jadwal`}
						>
							<span style={{ fontSize: "13px", lineHeight: 1 }}>🕌</span>
							<span
								className="label"
								style={{ color: "#fbbf24", fontWeight: 700, fontSize: "12px" }}
							>
								Waktu {activePrayerReminder.prayerName}
							</span>
							<button
								type="button"
								onClick={(e) => {
									e.stopPropagation();
									setActivePrayerReminder(null);
									invoke("stop_adhan").catch(() => {});
									prayerAudio.stop();
								}}
								title="Matikan Adzan"
								style={{
									background: "rgba(220, 38, 38, 0.4)",
									border: "1px solid rgba(220, 38, 38, 0.65)",
									borderRadius: "8px",
									padding: "2px 7px",
									display: "flex",
									alignItems: "center",
									gap: "3px",
									cursor: "pointer",
									color: "#ffffff",
									fontSize: "10.5px",
									fontWeight: 700,
									marginLeft: "2px",
									transition: "background-color 0.15s ease"
								}}
							>
								<VolumeX size={10} strokeWidth={2.5} /> Matikan Adzan
							</button>
							<button
								type="button"
								onClick={(e) => {
									e.stopPropagation();
									setActivePrayerReminder(null);
									invoke("stop_adhan").catch(() => {});
									prayerAudio.stop();
								}}
								title="Tutup pengingat"
								style={{
									background: "rgba(255,255,255,0.18)",
									border: "none",
									borderRadius: "50%",
									width: "16px",
									height: "16px",
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
									cursor: "pointer",
									color: "#ffffff",
									padding: 0,
									marginLeft: "2px"
								}}
							>
								<X size={10} strokeWidth={2.5} />
							</button>
						</motion.div>
					) : (showPowerPulse ||
							showLowBatteryPulse ||
							showUpdatePulse ||
							showWaterReminderPulse) &&
					  !isHovered ? (
						showWaterReminderPulse ? (
							<motion.div
								key="water-pulse-view"
								initial={{ opacity: 0, scale: 0.95, filter: "blur(4px)" }}
								animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
								exit={{ opacity: 0, scale: 1.05, filter: "blur(4px)" }}
								className="power-pulse-content"
								onClick={(e) => {
									e.stopPropagation();
									setShowWaterReminderPulse(false);
									openNotch("water");
								}}
								style={{ cursor: "pointer", gap: "8px" }}
								title="Waktunya minum air! Klik untuk buka catatan"
							>
								<svg
									viewBox="0 0 24 24"
									width="15"
									height="15"
									fill="#38bdf8"
									style={{ filter: "drop-shadow(0 0 4px rgba(56, 189, 248, 0.8))" }}
								>
									<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
								</svg>
								<span className="label" style={{ color: "#38bdf8", fontWeight: 600 }}>
									Waktunya Minum Air! 💧
								</span>
								<button
									type="button"
									onClick={(e) => {
										e.stopPropagation();
										setShowWaterReminderPulse(false);
									}}
									title="Tutup pengingat"
									style={{
										background: "rgba(255,255,255,0.18)",
										border: "none",
										borderRadius: "50%",
										width: "16px",
										height: "16px",
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
										cursor: "pointer",
										color: "#ffffff",
										padding: 0,
										marginLeft: "3px"
									}}
								>
									<X size={10} strokeWidth={2.5} />
								</button>
							</motion.div>
						) : showUpdatePulse ? (
							<motion.div
								key="update-pulse-view"
								initial={{ opacity: 0, scale: 0.95, filter: "blur(4px)" }}
								animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
								exit={{ opacity: 0, scale: 1.05, filter: "blur(4px)" }}
								className="power-pulse-content"
							>
								<GreenDownArrowIcon />
								<span className="label" style={{ color: "#32D74B" }}>
									Update Available
								</span>
							</motion.div>
						) : (
							<motion.div
								key="pulse-view"
								initial={{ opacity: 0, scale: 0.95, filter: "blur(4px)" }}
								animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
								exit={{ opacity: 0, scale: 1.05, filter: "blur(4px)" }}
								className="power-pulse-content"
							>
								{updateAvailable && <GreenDownArrowIcon />}
								<BatteryIcon
									charging={isCharging}
									level={batteryLevel}
									threshold={lowBatteryThreshold}
								/>
								<span
									className="label"
									style={{ color: showLowBatteryPulse ? "#FF453A" : "inherit" }}
								>
									{showLowBatteryPulse ? "Low Battery" : isCharging ? "Charging" : "On Battery"} •{" "}
									{batteryLevel}%
								</span>
							</motion.div>
						)
					) : isMascotActiveInNotch ? (
						<motion.div
							key="mascot-combo-view"
							className="main-row-inner has-mascot-combo"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0 }}
						>
							<div className="mascot-clock-combo">
								<MascotEyes mood={mascotMood} onDoubleClick={handleDismissMascot} />
								<div className="time-center" ref={timeCenterRef}>
									<div className="time-flip-container" onClick={handleClockClick}>
										<AnimatePresence initial={false}>
											{timerSeconds > 0 || isTimerFinished ? (
												<motion.span
													key="timer"
													className={`time compact-timer ${isTimerFinished ? "timer-finished" : ""}`}
													initial={{ rotateX: -90, opacity: 0 }}
													animate={{ rotateX: 0, opacity: 1 }}
													exit={{ rotateX: 90, opacity: 0 }}
													transition={{ type: "spring", stiffness: 600, damping: 30 }}
												>
													{isTimerFinished && (
														<BellRing size={13} strokeWidth={2.5} className="timer-bell" />
													)}
													{formatTimerTime(timerSeconds)}
												</motion.span>
											) : (
												<motion.span
													key="clock"
													className="time"
													initial={{ opacity: 1 }}
													animate={{ opacity: 1 }}
													exit={{ opacity: 0 }}
													transition={{ duration: 0.15 }}
												>
													{time}
												</motion.span>
											)}
										</AnimatePresence>
									</div>
								</div>
							</div>
						</motion.div>
					) : yukiMode === "lyrics" && !isOpen ? (
						<motion.div
							key="compact-lyrics-view"
							className="compact-lyrics-row"
							initial={{ opacity: 0, scale: 0.96 }}
							animate={{ opacity: 1, scale: 1 }}
							exit={{ opacity: 0, scale: 0.96 }}
							transition={{ duration: 0.2 }}
							title="Klik kiri: buka lirik penuh | Klik kanan: kembali ke player"
							onContextMenu={(e) => {
								e.preventDefault();
								e.stopPropagation();
								setIsLyricsPinned(false);
								setYukiMode("music");
							}}
						>
							<AnimatePresence mode="wait">
								<motion.span
									key={
										lyricsState.activeLineText ||
										(lyricsState.isLoading ? "loading" : lyricsState.statusMsg || "track")
									}
									className="compact-lyrics-text"
									initial={{ opacity: 0, y: 4, filter: "blur(2px)" }}
									animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
									exit={{ opacity: 0, y: -4, filter: "blur(2px)" }}
									transition={{ duration: 0.22, ease: "easeOut" }}
								>
									{"🎵 " +
										(lyricsState.activeLineText ||
											(lyricsState.isLoading
												? "Mencari lirik..."
												: lyricsState.statusMsg || mediaInfo.title || "Lirik Musik"))}
								</motion.span>
							</AnimatePresence>
						</motion.div>
					) : (
						<motion.div
							key="standard-view"
							className="main-row-inner"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0 }}
						>
							{/* Left: music on hover while a paused session remains, otherwise status widgets */}
							<div className="side-content left">
								{showCompactMusicIcons && settingsVisualizerEnabled ? (
									<AnimatePresence>
										{settingsVisualizerEnabled && (
											<motion.div
												key="visualizer"
												initial={{ scale: 0.8, opacity: 0 }}
												animate={{ scale: 1, opacity: 1 }}
												exit={{ scale: 0.8, opacity: 0 }}
											>
												<Visualizer isPlaying={isPlaying} />
											</motion.div>
										)}
									</AnimatePresence>
								) : !showCompactMusicIcons && isHovered && statusWidgets.left.length > 0 ? (
									<motion.div
										key="left-widgets"
										ref={leftWidgetsRef}
										className="passive-features-group"
										initial={{ opacity: 0 }}
										animate={{ opacity: 1 }}
										exit={{ opacity: 0 }}
										transition={{ duration: 0.2 }}
									>
										{statusWidgets.left.map(renderStatusWidget)}
									</motion.div>
								) : null}
							</div>

							{/* Center - Time (always visible) */}
							<div className="time-center" ref={timeCenterRef}>
								<div
									className={`time-flip-container ${isOpen && yukiMode !== "command-center" ? "back-nav-active" : ""}`}
									onClick={handleClockClick}
									title={
										isOpen && yukiMode !== "command-center" ? "Kembali ke Menu Utama" : undefined
									}
								>
									<AnimatePresence initial={false}>
										{prayerPreReminderText && !isHovered ? (
											<motion.span
												key="prayer-reminder"
												className="prayer-notch-pill-reminder"
												initial={{ opacity: 0, y: 3 }}
												animate={{ opacity: 1, y: 0 }}
												exit={{ opacity: 0, y: -3 }}
												transition={{ duration: 0.2 }}
											>
												{prayerPreReminderText}
											</motion.span>
										) : activeFocusSession?.isRunning ? (
											<motion.div
												key="focus-pill"
												className="focus-notch-pill"
												initial={{ opacity: 0, scale: 0.95 }}
												animate={{ opacity: 1, scale: 1 }}
												exit={{ opacity: 0, scale: 0.95 }}
												transition={{ duration: 0.2 }}
												style={{
													display: "flex",
													alignItems: "center",
													gap: "6px",
													fontSize: "11px",
													fontWeight: 600,
													color: activeFocusSession.isBreak ? "#34d399" : "#38bdf8",
													cursor: "pointer",
													maxWidth: "200px"
												}}
												onClick={(e) => {
													e.stopPropagation();
													openNotch("tracker");
												}}
												title={`${activeFocusSession.taskTitle} (${activeFocusSession.isBreak ? "Break" : "Fokus"}) - Klik untuk buka Tracker`}
											>
												<span
													style={{
														width: "6px",
														height: "6px",
														borderRadius: "50%",
														backgroundColor: activeFocusSession.isBreak ? "#34d399" : "#38bdf8",
														flexShrink: 0
													}}
												/>
												<span
													style={{
														overflow: "hidden",
														textOverflow: "ellipsis",
														whiteSpace: "nowrap",
														maxWidth: "110px"
													}}
												>
													{activeFocusSession.isBreak ? "Break" : activeFocusSession.taskTitle}
												</span>
												<span style={{ opacity: 0.8, fontFamily: "monospace", flexShrink: 0 }}>
													{Math.floor(activeFocusSession.remainingSeconds / 60)}:
													{String(activeFocusSession.remainingSeconds % 60).padStart(2, "0")}
												</span>
											</motion.div>
										) : timerSeconds > 0 || isTimerFinished ? (
											<motion.span
												key="timer"
												className={`time compact-timer ${isTimerFinished ? "timer-finished" : ""}`}
												initial={{ rotateX: -90, opacity: 0 }}
												animate={{ rotateX: 0, opacity: 1 }}
												exit={{ rotateX: 90, opacity: 0 }}
												transition={{ type: "spring", stiffness: 600, damping: 30 }}
											>
												{isTimerFinished && (
													<BellRing size={13} strokeWidth={2.5} className="timer-bell" />
												)}
												{formatTimerTime(timerSeconds)}
											</motion.span>
										) : (
											<motion.div
												key="clock-wrap"
												style={{ display: "flex", alignItems: "center" }}
											>
												<motion.span
													key="clock"
													className="time"
													initial={{ opacity: 1 }}
													animate={{ opacity: 1 }}
													exit={{ opacity: 0 }}
													transition={{ duration: 0.15 }}
												>
													{time}
												</motion.span>
												{!isOpen &&
													!isHovered &&
													prayerSchedule?.nextPrayer &&
													prayerSchedule.nextPrayer.minutesRemaining <= 30 && (
														<motion.span
															className="prayer-micro-indicator"
															initial={{ opacity: 0, scale: 0.9 }}
															animate={{ opacity: 1, scale: 1 }}
															exit={{ opacity: 0, scale: 0.9 }}
															transition={{ duration: 0.15 }}
															title={`Shalat ${prayerSchedule.nextPrayer.name} dalam ${prayerSchedule.nextPrayer.minutesRemaining} menit`}
															onClick={(e) => {
																e.stopPropagation();
																openNotch("prayer");
															}}
														>
															{prayerSchedule.nextPrayer.name} -
															{prayerSchedule.nextPrayer.minutesRemaining}m
														</motion.span>
													)}
											</motion.div>
										)}
									</AnimatePresence>
								</div>
							</div>

							{/* Right: album art on a retained music session, otherwise status widgets */}
							<div className="side-content right">
								{showCompactMusicIcons && (settingsAlbumArtEnabled || showMusicOnStatusHover) ? (
									<AnimatePresence mode="wait">
										<motion.div
											key="album-art"
											className="album-art-glow-wrapper"
											initial={{ opacity: 0, scale: 0.8 }}
											animate={{ opacity: 1, scale: 1 }}
											exit={{ opacity: 0, y: -20, scale: 0.8, filter: "blur(8px)" }}
											transition={{ duration: 0.12 }}
										>
											{settingsAlbumArtEnabled && albumArtUrl && settingsCompactGlowEnabled && (
												<img
													src={albumArtUrl}
													alt=""
													className="album-art-glow-bg"
													draggable={false}
												/>
											)}
											<button
												className={`album-art album-art-activity${!isPlaying ? " paused" : ""}`}
												aria-label="Open music"
												onClick={(e) => {
													e.stopPropagation();
													openNotch("music");
												}}
												onContextMenu={(e) => {
													e.preventDefault();
													e.stopPropagation();
													skipPrevious();
												}}
											>
												<div className="album-art-inner">
													<AnimatePresence mode="wait" initial={false}>
														{settingsAlbumArtEnabled && albumArtUrl ? (
															<motion.img
																key={`compact-art-${albumArtKey}`}
																src={albumArtUrl}
																alt="Art"
																draggable={false}
																initial={{ rotateY: 90, opacity: 0 }}
																animate={{ rotateY: 0, opacity: 1 }}
																exit={{ rotateY: -90, opacity: 0 }}
																transition={{ duration: 0.25, ease: "easeInOut" }}
																style={{
																	width: "100%",
																	height: "100%",
																	objectFit: "cover"
																}}
															/>
														) : (
															<motion.div
																key="compact-placeholder"
																className="album-art-placeholder"
																initial={{ rotateY: 90, opacity: 0 }}
																animate={{ rotateY: 0, opacity: 1 }}
																exit={{ rotateY: -90, opacity: 0 }}
																transition={{ duration: 0.25, ease: "easeInOut" }}
															>
																<MusicNoteIcon className="music-placeholder-svg-small" />
															</motion.div>
														)}
													</AnimatePresence>
												</div>
											</button>
										</motion.div>
									</AnimatePresence>
								) : !showCompactMusicIcons && isHovered && statusWidgets.right.length > 0 ? (
									<motion.div
										key="right-widgets"
										ref={rightWidgetsRef}
										className="passive-features-group"
										initial={{ opacity: 0 }}
										animate={{ opacity: 1 }}
										exit={{ opacity: 0 }}
										transition={{ duration: 0.2 }}
									>
										{statusWidgets.right.map(renderStatusWidget)}
									</motion.div>
								) : null}
							</div>
						</motion.div>
					)}
				</AnimatePresence>
			</div>
		</motion.div>
	);
}
