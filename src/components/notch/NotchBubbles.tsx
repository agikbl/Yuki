import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Inbox, Music } from "lucide-react";
import { batteryTooltip, type BatteryDetails } from "../../batteryTooltip";
import { BatteryIcon } from "./icons";
import type { UrgentTaskItem } from "../../utils/urgentTasks";
import type { MediaInfo, NotchPanel, ShelfItem } from "./types";

// The bubbles that hang off either side of the collapsed pill: shelf count,
// battery, standalone music, and the urgent-task indicator.
//
// They live outside App.tsx because they are pure presentation over a handful of
// booleans and refs — keeping them here lets the shell stay readable, and the
// refs stay owned by App so its overlap measurements are unaffected.
interface NotchBubblesProps {
	showShelfBubble: boolean;
	shelfBubbleRef: React.RefObject<HTMLButtonElement | null>;
	shelfItems: ShelfItem[];
	shelfMarginRight: number;
	showBatteryBubble: boolean;
	batteryBubbleRef: React.RefObject<HTMLButtonElement | null>;
	batterySide: "left" | "right";
	batteryDetails: BatteryDetails | null;
	batteryLevel: number;
	isCharging: boolean;
	batterySaverEnabled: boolean;
	lowBatteryThreshold: number;
	batteryMargin: number;
	isBatteryExpanded: boolean;
	showMusicBubble: boolean;
	musicBubbleRef: React.RefObject<HTMLButtonElement | null>;
	mediaInfo: MediaInfo;
	albumArtUrl: string | null;
	settingsAlbumArtEnabled: boolean;
	dynamicNotchHalf: number;
	showUrgentBubble: boolean;
	urgentBubbleRef: React.RefObject<HTMLButtonElement | null>;
	urgentTasks: UrgentTaskItem[];
	urgentMarginLeft: number;
	isHovered: boolean;
	setIsHovered: (hovered: boolean) => void;
	openNotch: (view: NotchPanel | "music" | "shelf" | "lyrics") => void;
	reportNotchRect: React.RefObject<() => void>;
	refreshBatteryDetails: () => void;
	openBatterySaverSettings: () => void;
}

export function NotchBubbles({
	showShelfBubble,
	shelfBubbleRef,
	shelfItems,
	shelfMarginRight,
	showBatteryBubble,
	batteryBubbleRef,
	batterySide,
	batteryDetails,
	batteryLevel,
	isCharging,
	batterySaverEnabled,
	lowBatteryThreshold,
	batteryMargin,
	isBatteryExpanded,
	showMusicBubble,
	musicBubbleRef,
	mediaInfo,
	albumArtUrl,
	settingsAlbumArtEnabled,
	dynamicNotchHalf,
	showUrgentBubble,
	urgentBubbleRef,
	urgentTasks,
	urgentMarginLeft,
	isHovered,
	setIsHovered,
	openNotch,
	reportNotchRect,
	refreshBatteryDetails,
	openBatterySaverSettings
}: NotchBubblesProps) {
	return (
		<>
			{/* The shelf's items, as a bubble on the left of the collapsed pill */}
			<AnimatePresence onExitComplete={() => reportNotchRect.current()}>
				{showShelfBubble && (
					<motion.button
						key="shelf-bubble"
						ref={shelfBubbleRef}
						type="button"
						className={`activity-bubble shelf-bubble ${isHovered ? "expanded" : ""}`}
						aria-label={`Open shelf: ${shelfItems.length} item${shelfItems.length === 1 ? "" : "s"}`}
						// Anchored at the pill's centre, offset past its left edge.
						style={{ right: "50%" }}
						initial={{ opacity: 0, scale: 0.4, x: 28, marginRight: shelfMarginRight }}
						animate={{ opacity: 1, scale: 1, x: 0, marginRight: shelfMarginRight }}
						exit={{ opacity: 0, scale: 0.4, x: 28 }}
						transition={{
							type: "spring",
							stiffness: 400,
							damping: 31,
							opacity: { duration: 0.15 }
						}}
						onAnimationComplete={() => reportNotchRect.current()}
						onClick={(e) => {
							e.stopPropagation();
							setIsHovered(true);
							openNotch("shelf");
						}}
					>
						<Inbox size={12} strokeWidth={2.4} className="shelf-icon" />
						<span>{shelfItems.length}</span>
					</motion.button>
				)}
			</AnimatePresence>

			{/* Dynamic Battery Bubble beside the YUKI Notch (4 Configurations) */}
			<AnimatePresence onExitComplete={() => reportNotchRect.current()}>
				{showBatteryBubble && (
					<motion.button
						key={batterySide === "left" ? "battery-bubble-left" : "battery-bubble-right"}
						ref={batteryBubbleRef}
						type="button"
						layout
						className={`activity-bubble battery-bubble ${isBatteryExpanded ? "expanded-notch" : "compact"} ${isHovered ? "expanded" : ""}`}
						aria-label={
							isCharging ? `Baterai mengisi: ${batteryLevel}%` : `Baterai: ${batteryLevel}%`
						}
						title={batteryTooltip(
							batteryDetails,
							{ level: batteryLevel, charging: isCharging },
							batterySaverEnabled
						)}
						style={batterySide === "left" ? { right: "50%" } : { left: "50%" }}
						initial={
							batterySide === "left"
								? { opacity: 0, scale: 0.4, x: 28, marginRight: batteryMargin }
								: { opacity: 0, scale: 0.4, x: -28, marginLeft: batteryMargin }
						}
						animate={
							batterySide === "left"
								? { opacity: 1, scale: 1, x: 0, marginRight: batteryMargin }
								: { opacity: 1, scale: 1, x: 0, marginLeft: batteryMargin }
						}
						exit={
							batterySide === "left"
								? { opacity: 0, scale: 0.4, x: 28 }
								: { opacity: 0, scale: 0.4, x: -28 }
						}
						transition={{
							type: "spring",
							stiffness: 400,
							damping: 31,
							opacity: { duration: 0.15 }
						}}
						onAnimationComplete={() => reportNotchRect.current()}
						onClick={(e) => {
							e.stopPropagation();
							refreshBatteryDetails();
							openBatterySaverSettings();
						}}
						onMouseEnter={() => {
							refreshBatteryDetails();
						}}
					>
						<BatteryIcon
							charging={isCharging}
							level={batteryLevel}
							threshold={lowBatteryThreshold}
						/>
						<span className="battery-percent-text">{batteryLevel}%</span>
					</motion.button>
				)}
			</AnimatePresence>

			{/* Music in its own bubble while a timer holds the collapsed pill */}
			<AnimatePresence onExitComplete={() => reportNotchRect.current()}>
				{showMusicBubble && (
					<motion.button
						key="music-bubble"
						ref={musicBubbleRef}
						type="button"
						className={`activity-bubble ${isHovered ? "expanded" : ""}`}
						aria-label={mediaInfo.title ? `Open music: ${mediaInfo.title}` : "Open music"}
						// Anchored at the pill's centre, offset past its right edge.
						style={{ left: "50%" }}
						initial={{ opacity: 0, scale: 0.4, x: -28, marginLeft: dynamicNotchHalf + 8 }}
						animate={{ opacity: 1, scale: 1, x: 0, marginLeft: dynamicNotchHalf + 8 }}
						exit={{ opacity: 0, scale: 0.4, x: -28 }}
						transition={{
							type: "spring",
							stiffness: 400,
							damping: 31,
							opacity: { duration: 0.15 }
						}}
						onAnimationComplete={() => reportNotchRect.current()}
						onClick={(e) => {
							e.stopPropagation();
							setIsHovered(true);
							openNotch("music");
						}}
					>
						{settingsAlbumArtEnabled && albumArtUrl ? (
							<img src={albumArtUrl} alt="" draggable={false} />
						) : (
							<Music size={14} strokeWidth={2.2} />
						)}
					</motion.button>
				)}
			</AnimatePresence>

			{/* Persistent Urgent Task Indicator Bubble on Notch (mirrors shelf on the right) */}
			<AnimatePresence onExitComplete={() => reportNotchRect.current()}>
				{showUrgentBubble && (
					<motion.button
						key="urgent-task-bubble"
						ref={urgentBubbleRef}
						type="button"
						className={`activity-bubble urgent-task-bubble ${isHovered ? "expanded" : ""}`}
						aria-label={
							urgentTasks.length === 1
								? `🔴 ${urgentTasks[0].title}`
								: `🔴 ${urgentTasks.length} tugas`
						}
						style={{ left: "50%" }}
						initial={{ opacity: 0, scale: 0.4, x: -28, marginLeft: urgentMarginLeft }}
						animate={{ opacity: 1, scale: 1, x: 0, marginLeft: urgentMarginLeft }}
						exit={{ opacity: 0, scale: 0.4, x: -28 }}
						transition={{
							type: "spring",
							stiffness: 400,
							damping: 31,
							opacity: { duration: 0.15 }
						}}
						onAnimationComplete={() => reportNotchRect.current()}
						onClick={(e) => {
							e.stopPropagation();
							setIsHovered(true);
							openNotch("tracker");
						}}
					>
						<span className="urgent-task-dot" aria-hidden="true" />
						<span className="urgent-task-text">
							{urgentTasks.length === 1 ? urgentTasks[0].title : `${urgentTasks.length} tugas`}
						</span>
					</motion.button>
				)}
			</AnimatePresence>
		</>
	);
}
