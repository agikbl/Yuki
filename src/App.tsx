import { motion, AnimatePresence, useAnimation } from "framer-motion";
import { useEffect, useLayoutEffect, useState, useCallback, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { getVersion } from "@tauri-apps/api/app";
import type { UpdateCheckResult } from "./updater";
import { batteryTooltip, type BatteryDetails } from "./batteryTooltip";
import "./App.css";
import { initTheme } from "./theme";
import {
	PlayIcon,
	PauseIcon,
	SkipBackIcon,
	SkipForwardIcon,
	VolumeLowIcon,
	VolumeHighIcon,
	MusicNoteIcon,
	HeadphonesIcon
} from "./icons";
import { CompactMediaPlayer } from "./CompactMediaPlayer";
import { useWeather } from "./hooks/useWeather";
import { useSettingsSync } from "./hooks/useSettingsSync";
import { useTrailingThrottle } from "./hooks/useTrailingThrottle";
import { useAnnouncement } from "./hooks/useAnnouncement";
import { reloadIfMirrorWasStale } from "./hooks/settingsMirror";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { WidgetConfig } from "./components/StatusWidgetConfig";
import { EdgeSurface } from "./components/EdgeSurface";
import { Visualizer } from "./components/Visualizer";
import { TitleMarquee } from "./components/notch/TitleMarquee";
import { BatteryIcon } from "./components/notch/icons";
import type {
	MediaInfo,
	NotchPanel,
	ShelfItem,
	WifiStatus,
	YukiMode
} from "./components/notch/types";
import { getIncompleteUrgentTasks, type UrgentTaskItem } from "./utils/urgentTasks";
import { formatTimerDigits, timerDigitsToSeconds, timerSecondsToDigits } from "./utils/timerFormat";
import { CommandCenterPanel } from "./components/notch/CommandCenterPanel";
import { NotchBubbles } from "./components/notch/NotchBubbles";
import { StandardNotchView } from "./components/notch/StandardNotchView";
import { CalendarTimerPanel } from "./components/notch/CalendarTimerPanel";
import { WifiPanel } from "./components/WifiPanel";
import { BluetoothPanel } from "./components/BluetoothPanel";
import { Cpu, MemoryStick, HardDrive, ArrowUpDown, Megaphone, X, Music } from "lucide-react";
import {
	SyncedLyrics,
	WaterReminder,
	WaterRingWidget,
	getWaterData,
	TodoChecklist,
	FileConverter,
	ShelfPanel,
	TaskTracker
} from "./components/nusa";
import { getActiveFocusSession, focusEngine, ActiveFocusSession } from "./services/focusEngine";
import { WaterBreakCard, checkWaterMidnightReset } from "./components/nusa/WaterReminder";
import { PrayerSkyBanner } from "./components/PrayerSkyBanner";
import {
	prayerWorker,
	calculatePrayerTimes,
	getPrayerConfigFromStorage,
	prayerAudio,
	PrayerSchedule
} from "./services/prayerService";
import { getDatesWithTasks, activateDueScheduledTasks } from "./utils/todoSchedule";
import type { MascotMood } from "./components/nusa/MascotEyes";
import { useSyncedLyrics } from "./hooks/useSyncedLyrics";

/**
 * The notch has two kinds of content:
 * - Panels are tools the user chooses. A click opens the last-used panel by
 *   default, or a selected fixed panel when panel memory is turned off.
 * - Live activities (music, a set timer, a filled shelf) show a compact form in
 *   the pill or a bubble beside it, and opening one shows its own view, which
 *   stands alone (no panel arrows) and is never remembered as the last panel.
 *   Dragging files onto the notch also opens the shelf. Wheel/swipe switches
 *   between tool panels, including when a live activity occupies the pill.
 */
const NOTCH_PANELS: readonly NotchPanel[] = [
	"calendar",
	"command-center",
	"water",
	"todo",
	"shelf",
	"converter",
	"tracker",
	"prayer"
];
const asNotchPanel = (value: unknown): NotchPanel | null =>
	NOTCH_PANELS.includes(value as NotchPanel) ? (value as NotchPanel) : null;

// Completion chime for the Pomodoro timer. Synthesized with the Web Audio API
// so no audio asset is needed; created on the Start click so the webview's
// autoplay policy lets it play when the timer ends.
let timerChimeCtx: AudioContext | null = null;

const getTimerChimeCtx = (): AudioContext | null => {
	try {
		if (!timerChimeCtx) timerChimeCtx = new AudioContext();
		if (timerChimeCtx.state === "suspended") timerChimeCtx.resume().catch(() => {});
		return timerChimeCtx;
	} catch {
		return null;
	}
};

const playTimerChime = () => {
	const ctx = getTimerChimeCtx();
	if (!ctx) return;
	const start = ctx.currentTime + 0.02;
	const master = ctx.createGain();
	master.gain.value = 0.45;
	master.connect(ctx.destination);

	// Soft rising bell arpeggio (A5–C#6–E6) with a quiet octave harmonic.
	const notes = [
		{ freq: 880.0, at: 0 },
		{ freq: 1108.73, at: 0.18 },
		{ freq: 1318.51, at: 0.36 }
	];
	notes.forEach(({ freq, at }) => {
		const osc = ctx.createOscillator();
		const harmonic = ctx.createOscillator();
		const gain = ctx.createGain();
		const harmonicGain = ctx.createGain();
		osc.type = "sine";
		osc.frequency.value = freq;
		harmonic.type = "sine";
		harmonic.frequency.value = freq * 2.01;
		harmonicGain.gain.value = 0.12;
		gain.gain.setValueAtTime(0.0001, start + at);
		gain.gain.exponentialRampToValueAtTime(0.32, start + at + 0.02);
		gain.gain.exponentialRampToValueAtTime(0.0001, start + at + 1.4);
		osc.connect(gain);
		harmonic.connect(harmonicGain);
		harmonicGain.connect(gain);
		gain.connect(master);
		osc.start(start + at);
		harmonic.start(start + at);
		osc.stop(start + at + 1.5);
		harmonic.stop(start + at + 1.5);
	});
};

// Number of week rows the current month occupies. Calendar mode sizes the
// notch to the month so five-row months stay compact and six-row months never
// clip the last row.
const calendarMonthRows = (() => {
	const now = new Date();
	const firstWeekday = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
	const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
	return Math.ceil((firstWeekday + daysInMonth) / 7);
})();

// A shelf file's preview from the backend: a picture when one can be made,
// else the opening text of a document or text file, and whether it's a folder
// (for the placeholder icon).
interface ShelfPreview {
	thumb: string | null;
	text: string | null;
	folder: boolean;
}

// The shelf is a short-lived stash: one row, newest first, oldest evicted.
const SHELF_MAX_ITEMS = 100;

function App() {
	useEffect(() => {
		return initTheme();
	}, []);

	const [time, setTime] = useState("");
	const [isHovered, setIsHovered] = useState(false);
	// Expanded into a panel by a click. Hover alone only peeks.
	const [isOpen, setIsOpen] = useState(false);
	const isOpenRef = useRef(false);
	isOpenRef.current = isOpen;
	const [isReady, setIsReady] = useState(true);
	const [scale, setScale] = useState(() => parseFloat(localStorage.getItem("yuki-scale") || "1.0"));
	const [timeFormat24h, setTimeFormat24h] = useState(
		() => localStorage.getItem("yuki-time-format-24h") === "true"
	);

	const [batteryLevel, setBatteryLevel] = useState(100);
	const [isCharging, setIsCharging] = useState(false);
	// Fetched when the pointer reaches the battery widget, for its tooltip.
	const [batteryDetails, setBatteryDetails] = useState<BatteryDetails | null>(null);
	// The status widget whose tooltip is open, the side of the pill it hangs
	// from, and the distance from the widget to just past that edge.
	const [statusTooltip, setStatusTooltip] = useState<{
		id: string;
		side: "below" | "left" | "right";
		offset: number;
	} | null>(null);
	const statusTooltipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	// Width the hovered status strip needs so neither side runs into the clock.
	const [statusFitWidth, setStatusFitWidth] = useState(0);
	const [showPowerPulse, setShowPowerPulse] = useState(false);
	const [showLowBatteryPulse, setShowLowBatteryPulse] = useState(false);
	const [lowBatteryThreshold, setLowBatteryThreshold] = useState(() =>
		parseInt(localStorage.getItem("yuki-low-battery-threshold") || "20")
	);
	const prevChargingRef = useRef<boolean | null>(null);
	const powerPulseTimeoutRef = useRef<any>(null);
	const lowBatteryPulseShownRef = useRef<boolean>(false);

	const [eventPeek, setEventPeek] = useState(false);
	const eventPeekTimeoutRef = useRef<any>(null);
	const updatePulseTimerRef = useRef<any>(null);
	const triggerEventPeek = useCallback((duration = 3000) => {
		setEventPeek(true);
		if (eventPeekTimeoutRef.current) clearTimeout(eventPeekTimeoutRef.current);
		eventPeekTimeoutRef.current = setTimeout(() => setEventPeek(false), duration);
	}, []);

	const [notchMode, setNotchMode] = useState(() => {
		const raw = localStorage.getItem("yuki-notch-mode") || "fixed";
		if (raw === "auto-hide") return "smart";
		return raw;
	});

	useEffect(() => {
		if (isReady && prevChargingRef.current !== null && prevChargingRef.current !== isCharging) {
			setShowPowerPulse(true);
			if (notchMode === "peek") triggerEventPeek(4000);
			if (powerPulseTimeoutRef.current) clearTimeout(powerPulseTimeoutRef.current);
			powerPulseTimeoutRef.current = setTimeout(() => {
				setShowPowerPulse(false);
			}, 4000);
		}
		prevChargingRef.current = isCharging;
	}, [isCharging, isReady, notchMode, triggerEventPeek]);

	useEffect(() => {
		// Trigger pulse when dropping below threshold while discharging
		if (
			isReady &&
			batteryLevel <= lowBatteryThreshold &&
			!isCharging &&
			!lowBatteryPulseShownRef.current
		) {
			setShowLowBatteryPulse(true);
			if (notchMode === "peek") triggerEventPeek(5000);
			lowBatteryPulseShownRef.current = true;
			setTimeout(() => setShowLowBatteryPulse(false), 5000);
		}

		// Reset the "shown" state if battery is charged or threshold is lowered
		if (isCharging || batteryLevel > lowBatteryThreshold) {
			lowBatteryPulseShownRef.current = false;
		}
	}, [batteryLevel, isCharging, lowBatteryThreshold, isReady, notchMode, triggerEventPeek]);

	// Water Reminder Web Audio Synthesizer (Crystal droplet chime)
	const playWaterChime = useCallback(() => {
		try {
			const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
			if (!AudioCtx) return;
			const ctx = new AudioCtx();
			if (ctx.state === "suspended") {
				ctx.resume();
			}
			const now = ctx.currentTime;

			// Droplet Pitch Glide: D5 (587Hz) up to A5 (880Hz)
			const osc1 = ctx.createOscillator();
			const gain1 = ctx.createGain();
			osc1.type = "sine";
			osc1.frequency.setValueAtTime(587.33, now);
			osc1.frequency.exponentialRampToValueAtTime(880, now + 0.12);
			gain1.gain.setValueAtTime(0, now);
			gain1.gain.linearRampToValueAtTime(0.28, now + 0.02);
			gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
			osc1.connect(gain1);
			gain1.connect(ctx.destination);
			osc1.start(now);
			osc1.stop(now + 0.52);

			// Bell harmonic shimmer: D6 (1174.66Hz)
			const osc2 = ctx.createOscillator();
			const gain2 = ctx.createGain();
			osc2.type = "sine";
			osc2.frequency.setValueAtTime(1174.66, now + 0.08);
			osc2.frequency.exponentialRampToValueAtTime(1318.51, now + 0.18);
			gain2.gain.setValueAtTime(0, now + 0.08);
			gain2.gain.linearRampToValueAtTime(0.2, now + 0.11);
			gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
			osc2.connect(gain2);
			gain2.connect(ctx.destination);
			osc2.start(now + 0.08);
			osc2.stop(now + 0.68);
			window.setTimeout(() => {
				ctx.close().catch(() => {});
			}, 850);
		} catch (e) {
			console.warn("Water chime audio error:", e);
		}
	}, []);

	// Water Reminder background scheduler
	const [showWaterReminderPulse, setShowWaterReminderPulse] = useState(false);
	const waterPulseTimerRef = useRef<any>(null);

	useEffect(() => {
		const checkWaterReminder = () => {
			try {
				const info = getWaterData();
				if (!info.enabled) return;
				if (info.ml >= 2000) return; // Target already reached

				const intervalMin = info.interval || 60;
				const intervalMs = intervalMin * 60 * 1000;
				const now = Date.now();

				const rawLast =
					localStorage.getItem("yuki_water_last_remind") ||
					localStorage.getItem("nusa_water_last_remind");
				if (!rawLast) {
					localStorage.setItem("yuki_water_last_remind", String(now));
					return;
				}

				const lastTs = parseInt(rawLast, 10);
				if (isNaN(lastTs)) {
					localStorage.setItem("yuki_water_last_remind", String(now));
					return;
				}

				if (now - lastTs >= intervalMs) {
					localStorage.setItem("yuki_water_last_remind", String(now));
					setShowWaterReminderPulse(true);
					playWaterChime();
				}
			} catch (err) {
				console.error("Water reminder check failed:", err);
			}
		};

		// Check every 15 seconds
		const timer = setInterval(checkWaterReminder, 15000);
		const initialTimeout = setTimeout(checkWaterReminder, 2500);

		// Expose test trigger helper
		(window as any).__triggerWaterReminderTest = () => {
			setShowWaterReminderPulse(true);
			playWaterChime();
		};

		return () => {
			clearInterval(timer);
			clearTimeout(initialTimeout);
			if (waterPulseTimerRef.current) clearTimeout(waterPulseTimerRef.current);
		};
	}, [notchMode, triggerEventPeek, playWaterChime]);

	// Listen for water update or manual dismiss
	useEffect(() => {
		const onWaterUpdated = () => {
			setShowWaterReminderPulse(false);
			if (waterPulseTimerRef.current) clearTimeout(waterPulseTimerRef.current);
		};
		window.addEventListener("yuki-water-updated", onWaterUpdated);
		window.addEventListener("nusa-water-updated", onWaterUpdated);
		return () => {
			window.removeEventListener("yuki-water-updated", onWaterUpdated);
			window.removeEventListener("nusa-water-updated", onWaterUpdated);
		};
	}, []);

	// Weather state (managed by useWeather hook)

	// Media state
	const [isPlaying, setIsPlaying] = useState(false);
	const [mediaInfo, setMediaInfo] = useState<MediaInfo>({
		title: "",
		artist: "",
		is_playing: false,
		has_media: false
	});
	const [albumArtUrl, setAlbumArtUrl] = useState<string | null>(null);
	const [albumArtKey, setAlbumArtKey] = useState(0);
	const [volume, setVolume] = useState(0.5);
	const [isMuted, setIsMuted] = useState(false);
	// Sliders show 0 while muted, matching the overlay HUD.
	const displayVolume = isMuted ? 0 : volume;
	// Null until the first successful fetch so the pill can't flash a wrong
	// default on startup.
	const [wifiStatus, setWifiStatus] = useState<WifiStatus | null>(null);
	const wifiEnabled = wifiStatus?.enabled ?? false;
	const wifiConnected = wifiStatus?.connected ?? false;
	const [bluetoothEnabled, setBluetoothEnabled] = useState(true);
	// Names of connected Bluetooth devices, for the controls tile.
	const [btConnectedNames, setBtConnectedNames] = useState<string[]>([]);
	const [batterySaverEnabled, setBatterySaverEnabled] = useState(false);
	const [currentBrightness, setCurrentBrightness] = useState(50);

	// System metrics for status widgets
	const [cpuUsage, setCpuUsage] = useState(0);
	const [ramUsage, setRamUsage] = useState(0);
	const [diskSpace, setDiskSpace] = useState(0);
	const [netUpSpeed, setNetUpSpeed] = useState(0);
	const [netDownSpeed, setNetDownSpeed] = useState(0);
	const [statusWidgets, setStatusWidgets] = useState<WidgetConfig>({
		left: ["weather"],
		right: ["battery"]
	});

	const [windowLabel, setWindowLabel] = useState<string>("main");
	useEffect(() => {
		setWindowLabel(getCurrentWebviewWindow().label);
	}, []);

	// Prayer & Sky Real-Time State
	const [prayerSchedule, setPrayerSchedule] = useState<PrayerSchedule | null>(null);
	const [activePrayerReminder, setActivePrayerReminder] = useState<{ prayerName: string } | null>(
		null
	);
	const [prayerPreReminderText, setPrayerPreReminderText] = useState<string | null>(null);

	// Initialize prayer schedule and worker
	useEffect(() => {
		const updateSchedule = () => {
			const cfg = getPrayerConfigFromStorage();
			setPrayerSchedule(calculatePrayerTimes(new Date(), cfg));
		};

		updateSchedule();
		const interval = setInterval(updateSchedule, 30000);

		// Initialize background scheduler
		prayerWorker.init();

		const onPreReminder = (e: any) => {
			const { prayerName, message } = e.detail || {};
			setPrayerPreReminderText(
				message || `10 menit menuju waktu ${prayerName} — simpan pekerjaanmu`
			);
			if (typeof triggerEventPeek === "function") {
				triggerEventPeek(6000);
			}
			setTimeout(() => {
				setPrayerPreReminderText(null);
			}, 7000);
		};

		const onTimeEntered = (e: any) => {
			const { prayerName } = e.detail || {};
			if (prayerName) {
				setActivePrayerReminder({ prayerName });
				if (typeof triggerEventPeek === "function") {
					triggerEventPeek(10000);
				}
			}
		};

		const unlistenStoppedPromise = listen("prayer-audio-stopped", () => {
			setActivePrayerReminder(null);
			prayerAudio.stop();
		});

		window.addEventListener("prayer-pre-reminder", onPreReminder);
		window.addEventListener("prayer-time-entered", onTimeEntered);
		window.addEventListener("yuki-prayer-config-updated", updateSchedule);

		return () => {
			clearInterval(interval);
			unlistenStoppedPromise.then((unlisten) => unlisten()).catch(() => {});
			window.removeEventListener("prayer-pre-reminder", onPreReminder);
			window.removeEventListener("prayer-time-entered", onTimeEntered);
			window.removeEventListener("yuki-prayer-config-updated", updateSchedule);
		};
	}, [triggerEventPeek]);

	// Throttle prayer worker & notify backend when notch is closed (0% CPU footprint / battery saver)
	useEffect(() => {
		prayerWorker.setThrottled(!isOpen);
		invoke("set_notch_expanded", { expanded: isOpen }).catch(() => {});
	}, [isOpen]);

	// Deep Work Focus Session & Break-Synced Water State
	const [activeFocusSession, setActiveFocusSession] = useState<ActiveFocusSession | null>(
		getActiveFocusSession
	);
	const [showWaterBreakModal, setShowWaterBreakModal] = useState(false);

	useEffect(() => {
		focusEngine.init();

		const onFocusSessionUpdated = (e: any) => {
			setActiveFocusSession(e.detail || null);
		};

		const onFocusBreakStarted = () => {
			setShowWaterBreakModal(true);
			setIsExpanded(true);
			setIsOpen(true);
		};

		window.addEventListener("yuki-focus-session-updated", onFocusSessionUpdated);
		window.addEventListener("yuki-focus-break-started", onFocusBreakStarted);

		// Check 00:00 midnight reset periodically
		const midnightCheck = setInterval(() => {
			checkWaterMidnightReset();
		}, 60000);

		return () => {
			window.removeEventListener("yuki-focus-session-updated", onFocusSessionUpdated);
			window.removeEventListener("yuki-focus-break-started", onFocusBreakStarted);
			clearInterval(midnightCheck);
		};
	}, []);

	// Global Hotkey Alt+Shift+O for Screen Region OCR
	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.altKey && e.shiftKey && (e.code === "KeyO" || e.key === "O" || e.key === "o")) {
				e.preventDefault();
				invoke("show_ocr_overlay").catch(() => {});
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, []);

	// Update state
	const [updateAvailable, setUpdateAvailable] = useState(false);
	const [_showUpdateIndicator, setShowUpdateIndicator] = useState(
		() => localStorage.getItem("yuki-show-update-indicator") !== "false"
	);
	const [showUpdatePulse, setShowUpdatePulse] = useState(false);

	useEffect(() => {
		if (windowLabel !== "main") return;

		let unlisten: (() => void) | undefined;
		let disposed = false;

		listen<UpdateCheckResult>("update-available", (event) => {
			setUpdateAvailable(event.payload.available);
			if (!event.payload.available) {
				setShowUpdatePulse(false);
				if (updatePulseTimerRef.current) clearTimeout(updatePulseTimerRef.current);
				return;
			}
			setShowUpdatePulse(true);
			if (notchMode === "peek") triggerEventPeek(6000);
			if (updatePulseTimerRef.current) clearTimeout(updatePulseTimerRef.current);
			updatePulseTimerRef.current = setTimeout(() => {
				setShowUpdatePulse(false);
			}, 6000);
		}).then((fn) => {
			if (disposed) fn();
			else unlisten = fn;
		});

		invoke<UpdateCheckResult>("get_update_state")
			.then((state) => {
				// Only restore a badge; clearing is left to check results so a
				// late mount read cannot race an "update-available" event.
				if (state.available) setUpdateAvailable(true);
			})
			.catch((e) => console.error("Failed to read update state:", e));

		return () => {
			disposed = true;
			unlisten?.();
			if (updatePulseTimerRef.current) clearTimeout(updatePulseTimerRef.current);
		};
	}, [windowLabel, notchMode, triggerEventPeek]);

	// Remote announcement shown as a persistent notch card until dismissed.
	const {
		announcement,
		dismissed: announcementDismissed,
		dismiss: dismissAnnouncement
	} = useAnnouncement();
	const announcementShownRef = useRef<string | null>(null);
	const announcementOpen = !!announcement && !announcementDismissed;
	const announcementOpenRef = useRef(false);
	announcementOpenRef.current = announcementOpen;

	const [isVisible, setIsVisible] = useState(true);
	const [isImpacted, setIsImpacted] = useState(true);
	const [isExpanded, setIsExpanded] = useState(true);
	const [startupAnimating, setStartupAnimating] = useState(false);

	const [dockMode, setDockMode] = useState(() => {
		const raw = localStorage.getItem("yuki-dock-mode") || "smart";
		if (raw === "auto-hide") return "smart";
		return raw;
	});
	const [dockEnabled, setDockEnabled] = useState(
		() => localStorage.getItem("yuki-dock-enabled") !== "false"
	);
	const [isNotchHovered, setIsNotchHovered] = useState(false);
	// Bloom mode state: 'music', 'calendar', 'command-center', 'announcement', 'shelf', 'lyrics', or 'status'
	const [yukiMode, setYukiMode] = useState<YukiMode>("status");
	const [isLyricsPinned, setIsLyricsPinned] = useState(false);
	const isLyricsPinnedRef = useRef(false);
	isLyricsPinnedRef.current = isLyricsPinned;
	const [todoTasksCount, setTodoTasksCount] = useState<number>(() => {
		try {
			const saved =
				localStorage.getItem("yuki_todo_tasks") || localStorage.getItem("nusa_todo_tasks");
			return saved ? JSON.parse(saved).length : 2;
		} catch {
			return 2;
		}
	});
	const [todoIsAdding, setTodoIsAdding] = useState(false);
	const [urgentTasks, setUrgentTasks] = useState<UrgentTaskItem[]>(() =>
		getIncompleteUrgentTasks()
	);
	const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);
	const [calendarViewDate, setCalendarViewDate] = useState<Date>(() => new Date());
	const [datesWithTasks, setDatesWithTasks] = useState<Set<string>>(() => getDatesWithTasks());
	const [activeTimerTab, setActiveTimerTab] = useState<"timer" | "stopwatch">("timer");
	const [stopwatchSeconds, setStopwatchSeconds] = useState<number>(0);
	const [isStopwatchRunning, setIsStopwatchRunning] = useState<boolean>(false);

	const [isEdgeHovered, setIsEdgeHovered] = useState(false);
	const [isOverlapped, setIsOverlapped] = useState(false);
	const [interactionState, setInteractionState] = useState<"active" | "grace" | "none">("none");
	const yukiRef = useRef<HTMLDivElement>(null);
	// Measured to fit the hovered status strip; see statusFitWidth.
	const leftWidgetsRef = useRef<HTMLDivElement>(null);
	const rightWidgetsRef = useRef<HTMLDivElement>(null);
	const timeCenterRef = useRef<HTMLDivElement>(null);
	const musicBubbleRef = useRef<HTMLButtonElement>(null);
	const shelfBubbleRef = useRef<HTMLButtonElement>(null);
	const urgentBubbleRef = useRef<HTMLButtonElement>(null);
	const batteryBubbleRef = useRef<HTMLButtonElement>(null);
	const reportNotchRect = useRef<() => void>(() => {});
	const [systemSettingsReady, setSystemSettingsReady] = useState(false);
	const [waitForStartupSplash, setWaitForStartupSplash] = useState(false);
	const initialSystemSyncDone = useRef(false);
	const splashDone = useRef(false);
	const systemSyncQueue = useRef<Promise<void>>(Promise.resolve());
	const appliedDock = useRef<{ enabled: boolean; mode: string } | null>(null);
	const appliedNotchMode = useRef<string | null>(null);

	const isAnyInteraction = isHovered || isNotchHovered || isEdgeHovered;
	const isHidden =
		!startupAnimating &&
		!isLyricsPinned &&
		!showWaterReminderPulse &&
		yukiMode !== "lyrics" &&
		yukiMode !== "water" &&
		yukiMode !== "converter" &&
		((notchMode === "smart" && isOverlapped && interactionState === "none") ||
			(notchMode === "peek" && interactionState === "none" && !eventPeek));

	useEffect(() => {
		if (isAnyInteraction) {
			setInteractionState("active");
		} else if (interactionState !== "none") {
			setInteractionState("grace");
			const timer = setTimeout(() => setInteractionState("none"), 800);
			return () => clearTimeout(timer);
		}
	}, [isAnyInteraction]);

	useEffect(() => {
		if (windowLabel === "main") {
			invoke("set_notch_hovered", { hovered: isNotchHovered }).catch(() => {});
		}
	}, [isNotchHovered, windowLabel]);

	// Tell the backend whether the notch is actually on screen so a hidden
	// notch (smart/peek mode) stays click-through instead of swallowing clicks
	// in its footprint.
	useEffect(() => {
		if (windowLabel === "main") {
			invoke("set_notch_visible", { visible: isVisible && !isHidden }).catch(() => {});
		}
	}, [isVisible, isHidden, windowLabel]);

	useEffect(() => {
		const updateRect = () => {
			if (yukiRef.current && windowLabel === "main") {
				// Activity bubbles sit beside the pill and must stay clickable too.
				const rects = [
					yukiRef.current,
					musicBubbleRef.current,
					shelfBubbleRef.current,
					urgentBubbleRef.current,
					batteryBubbleRef.current
				]
					.filter((el): el is NonNullable<typeof el> => el !== null)
					.map((el) => el.getBoundingClientRect())
					.filter((r) => r.width > 0 || r.height > 0);
				if (rects.length === 0) return;
				const left = Math.min(...rects.map((r) => r.left));
				const top = Math.min(...rects.map((r) => r.top));
				const right = Math.max(...rects.map((r) => r.right));
				const bottom = Math.max(...rects.map((r) => r.bottom));
				invoke("update_notch_rect", {
					rect: {
						x: Math.round(left),
						y: Math.round(top),
						width: Math.round(right - left),
						height: Math.round(bottom - top)
					}
				}).catch(() => {});
			}
		};
		reportNotchRect.current = updateRect;

		updateRect();
		window.addEventListener("resize", updateRect);
		const observer = new ResizeObserver(updateRect);
		if (yukiRef.current) observer.observe(yukiRef.current);

		return () => {
			window.removeEventListener("resize", updateRect);
			observer.disconnect();
		};
	}, [isExpanded, isHidden, windowLabel, scale]);

	useEffect(() => {
		if (!windowLabel) return;

		// Only animate the main top-bar
		if (windowLabel !== "main") {
			setIsReady(true);
			setIsImpacted(true);
			setIsExpanded(true);
			return;
		}

		let started = false;
		let interval: any = null;

		const startNotch = () => {
			if (started) return;
			started = true;
			if (interval) {
				clearInterval(interval);
				interval = null;
			}
			setStartupAnimating(true);
			setIsReady(true);
			invoke("setup_shelf_drop").catch(() => {});
			setTimeout(() => {
				setIsImpacted(true);
				setIsExpanded(true);
			}, 240);
			setTimeout(() => setStartupAnimating(false), 1500);

			// Persist version & first-run locally
			localStorage.setItem("yuki-first-run", "done");
			getVersion()
				.then((v) => localStorage.setItem("yuki-app-version", v))
				.catch(() => {});
		};

		const checkVisibility = async (): Promise<boolean> => {
			try {
				const win = getCurrentWebviewWindow();
				const visible = await win.isVisible();
				if (visible) {
					startNotch();
					return true;
				}
			} catch (_) {}
			return false;
		};

		// Listen for splash-done if overlay splash was active
		const unlistenSplashPromise = listen("splash-done", () => {
			startNotch();
		});

		// Poll visibility immediately
		interval = setInterval(async () => {
			if (await checkVisibility()) {
				if (interval) clearInterval(interval);
			}
		}, 100);
		checkVisibility();

		// Resilient safety timeout: under no circumstance should the notch wait > 600ms to mount
		const safetyTimer = setTimeout(() => {
			startNotch();
		}, 600);

		return () => {
			if (interval) clearInterval(interval);
			clearTimeout(safetyTimer);
			unlistenSplashPromise.then((fn) => fn());
		};
	}, [windowLabel]);

	// Settings state
	const [settingsWeatherEnabled, setSettingsWeatherEnabled] = useState(
		() => localStorage.getItem("yuki-weather-enabled") !== "false"
	);
	const [settingsCalendarEnabled, setSettingsCalendarEnabled] = useState(
		() => localStorage.getItem("yuki-calendar-enabled") !== "false"
	);
	const [settingsTimerSoundEnabled, setSettingsTimerSoundEnabled] = useState(
		() => localStorage.getItem("yuki-timer-sound-enabled") !== "false"
	);
	const [settingsMusicModeEnabled, setSettingsMusicModeEnabled] = useState(
		() => localStorage.getItem("yuki-music-mode-enabled") !== "false"
	);
	const [rememberPanelEnabled, setRememberPanelEnabled] = useState(
		() =>
			(localStorage.getItem("yuki-notch-remember-panel") ??
				localStorage.getItem("yuki-notch-click-to-open")) !== "false"
	);
	const rememberPanelEnabledRef = useRef(rememberPanelEnabled);
	rememberPanelEnabledRef.current = rememberPanelEnabled;
	const [_defaultPanel, setDefaultPanel] = useState<NotchPanel>(
		() => asNotchPanel(localStorage.getItem("yuki-notch-default-panel")) ?? "calendar"
	);
	// The panel the open notch was last left on. Opening the notch returns to it,
	// across restarts too (bloom-notch-last-panel).
	const [lastPanel, setLastPanel] = useState<NotchPanel | null>(() =>
		asNotchPanel(localStorage.getItem("yuki-notch-last-panel"))
	);
	const [settingsMusicCompactNotch, setSettingsMusicCompactNotch] = useState(
		() => localStorage.getItem("yuki-music-compact-notch") !== "false"
	);
	const [shelfPersist, setShelfPersist] = useState(
		() => localStorage.getItem("yuki-shelf-persist") === "true"
	);
	const [settingsVisualizerEnabled, setSettingsVisualizerEnabled] = useState(
		() => localStorage.getItem("yuki-visualizer-enabled") !== "false"
	);
	const [settingsAlbumArtEnabled, setSettingsAlbumArtEnabled] = useState(
		() => localStorage.getItem("yuki-media-album-art-enabled") !== "false"
	);
	const [settingsAmbienceEnabled, setSettingsAmbienceEnabled] = useState(
		() => localStorage.getItem("yuki-media-ambience-enabled") !== "false"
	);
	const [settingsCompactGlowEnabled, setSettingsCompactGlowEnabled] = useState(
		() => localStorage.getItem("yuki-media-compact-glow-enabled") !== "false"
	);
	const [settingsCornersEnabled, setSettingsCornersEnabled] = useState(
		() => localStorage.getItem("yuki-corners-enabled") === "true"
	);
	const [mediaLayout, setMediaLayout] = useState<"classic" | "compact">(
		() => (localStorage.getItem("yuki-media-layout") as "classic" | "compact") || "classic"
	);
	const [compactVolumeExpanded, setCompactVolumeExpanded] = useState(false);

	// Weather hook
	const {
		temperature,
		weatherCondition,
		weatherIcon: WeatherIcon,
		cityName,
		tempUnit
	} = useWeather(settingsWeatherEnabled);

	useEffect(() => {
		if (!windowLabel) return;
		let cancelled = false;

		invoke("load_settings")
			.then(async (settings: any) => {
				if (await reloadIfMirrorWasStale(settings)) return;
				if (cancelled) return;
				const getVal = (key: string, fallback: string | null = null) => {
					const val = settings[key];
					if (val !== undefined && val !== null) return String(val);
					const local = localStorage.getItem(key);
					if (local !== null) return local;
					return fallback;
				};

				setSettingsWeatherEnabled(getVal("yuki-weather-enabled", "true") !== "false");
				setSettingsCalendarEnabled(getVal("yuki-calendar-enabled", "true") !== "false");
				setSettingsTimerSoundEnabled(getVal("yuki-timer-sound-enabled", "true") !== "false");
				setSettingsMusicModeEnabled(getVal("yuki-music-mode-enabled", "true") !== "false");
				setRememberPanelEnabled(
					(getVal("yuki-notch-remember-panel") ?? getVal("yuki-notch-click-to-open", "true")) !==
						"false"
				);
				setDefaultPanel(asNotchPanel(getVal("yuki-notch-default-panel")) ?? "calendar");
				setShelfPersist(getVal("yuki-shelf-persist", "false") === "true");
				setSettingsMusicCompactNotch(getVal("yuki-music-compact-notch", "true") !== "false");
				setLastPanel(asNotchPanel(getVal("yuki-notch-last-panel")));
				const viz =
					getVal("yuki-media-visualizer-enabled") ?? getVal("yuki-visualizer-enabled", "true");
				setSettingsVisualizerEnabled(viz !== "false");
				setSettingsAlbumArtEnabled(getVal("yuki-media-album-art-enabled", "true") !== "false");
				setSettingsAmbienceEnabled(getVal("yuki-media-ambience-enabled", "true") !== "false");
				setSettingsCompactGlowEnabled(
					getVal("yuki-media-compact-glow-enabled", "true") !== "false"
				);
				setSettingsCornersEnabled(getVal("yuki-corners-enabled", "false") === "true");
				setTimeFormat24h(getVal("yuki-time-format-24h") === "true");

				const thresholdStr = getVal("yuki-low-battery-threshold", "20");
				if (thresholdStr) setLowBatteryThreshold(parseInt(thresholdStr as string));

				const nMode = getVal("yuki-notch-mode", "fixed");
				if (nMode) {
					const mapped = nMode === "auto-hide" ? "smart" : nMode;
					setNotchMode(mapped);
				}

				if (windowLabel === "main") {
					const firstRun = localStorage.getItem("yuki-first-run") === null;
					if (firstRun) {
						import("@tauri-apps/plugin-autostart").then(({ enable, isEnabled }) => {
							isEnabled().then((enabled) => {
								if (!enabled) enable().catch(() => {});
							});
						});
						localStorage.setItem("yuki-first-run", "done");
					}
					const rawDockMode = getVal("yuki-dock-mode", "smart") as string;
					const dockMode = rawDockMode === "auto-hide" ? "smart" : rawDockMode;
					setDockMode(dockMode);
					setDockEnabled(getVal("yuki-dock-enabled", "true") === "true");
					const storedVersion = localStorage.getItem("yuki-app-version");
					let waitForSplash = firstRun || storedVersion === null;
					if (!waitForSplash) {
						try {
							waitForSplash = storedVersion !== (await getVersion());
						} catch {
							// Version lookup is optional; continue startup without a splash.
						}
					}
					if (cancelled) return;
					setWaitForStartupSplash(waitForSplash);
					setSystemSettingsReady(true);
				}

				const scaleVal = getVal("yuki-scale");
				if (scaleVal !== null) setScale(parseFloat(scaleVal));

				const widgetsVal = getVal("yuki-status-widgets");
				if (widgetsVal) {
					try {
						const parsed = JSON.parse(widgetsVal);
						if (parsed && Array.isArray(parsed.left) && Array.isArray(parsed.right)) {
							setStatusWidgets(parsed);
						}
					} catch {}
				}
			})
			.catch((error) => {
				console.error(error);
				if (!cancelled && windowLabel === "main") setSystemSettingsReady(true);
			});
		return () => {
			cancelled = true;
		};
	}, [windowLabel]); // eslint-disable-line react-hooks/exhaustive-deps

	useEffect(() => {
		// Disable context menu globally
		const preventContext = (e: MouseEvent) => e.preventDefault();
		document.addEventListener("contextmenu", preventContext);

		const unlistenVisibility = listen<boolean>("visibility-change", (event) => {
			setIsVisible(event.payload);
		});

		const unlistenNotchOverlap = listen<boolean>("notch-overlap", (event) => {
			setIsOverlapped(event.payload);
		});

		const unlistenNotchEdgeHover = listen<boolean>("notch-edge-hover", (event) => {
			setIsEdgeHovered(event.payload);
		});

		// The backend emits this when the window flips to click-through while
		// the webview still thinks the pointer is inside the notch (it cannot
		// receive the mouseleave once the window is click-through).
		const unlistenNotchPointerLeft = listen("notch-pointer-left", () => {
			releaseNotchHover();
		});

		return () => {
			unlistenVisibility.then((f) => f());
			unlistenNotchOverlap.then((f) => f());
			unlistenNotchEdgeHover.then((f) => f());
			unlistenNotchPointerLeft.then((f) => f());
			document.removeEventListener("contextmenu", preventContext);
		};
	}, [windowLabel]);

	// Settings sync — consolidated dispatch for all settings events
	useSettingsSync(
		{
			"yuki-weather-enabled": setSettingsWeatherEnabled,
			"yuki-calendar-enabled": setSettingsCalendarEnabled,
			"yuki-timer-sound-enabled": setSettingsTimerSoundEnabled,
			"yuki-music-mode-enabled": setSettingsMusicModeEnabled,
			"yuki-notch-remember-panel": setRememberPanelEnabled,
			"yuki-notch-default-panel": (v: unknown) => setDefaultPanel(asNotchPanel(v) ?? "calendar"),
			"yuki-shelf-persist": setShelfPersist,
			"yuki-music-compact-notch": setSettingsMusicCompactNotch,
			"yuki-notch-last-panel": (v: unknown) => setLastPanel(asNotchPanel(v)),
			"yuki-media-visualizer-enabled": setSettingsVisualizerEnabled,
			"yuki-visualizer-enabled": setSettingsVisualizerEnabled,
			"yuki-media-album-art-enabled": setSettingsAlbumArtEnabled,
			"yuki-media-ambience-enabled": setSettingsAmbienceEnabled,
			"yuki-media-compact-glow-enabled": setSettingsCompactGlowEnabled,
			"yuki-media-layout": setMediaLayout,
			"yuki-corners-enabled": setSettingsCornersEnabled,
			"yuki-scale": setScale,
			"yuki-low-battery-threshold": setLowBatteryThreshold,
			"yuki-dock-enabled": setDockEnabled,
			"yuki-dock-mode": setDockMode,
			"yuki-notch-mode": setNotchMode,
			"yuki-status-widgets": (value) => {
				try {
					const parsed = JSON.parse(value);
					if (parsed && Array.isArray(parsed.left) && Array.isArray(parsed.right)) {
						setStatusWidgets(parsed);
					}
				} catch {}
			},
			"yuki-show-update-indicator": (value) => setShowUpdateIndicator(String(value) === "true"),
			"yuki-time-format-24h": setTimeFormat24h
		},
		[windowLabel]
	);

	// One owner applies the latest window settings. Superseded splash timers and
	// retries are cancelled; an in-flight command finishes before the new state
	// is applied, so an old startup retry cannot overwrite a user change.
	useEffect(() => {
		if (windowLabel !== "main" || !systemSettingsReady) return;

		let cancelled = false;
		let started = false;
		let attempts = 0;
		let startTimer: number | undefined;
		let splashTimer: number | undefined;
		let retryTimer: number | undefined;
		let settleTimer: number | undefined;
		let unlistenSplash: (() => void) | undefined;

		const reconcile = () => {
			systemSyncQueue.current = systemSyncQueue.current
				.catch(() => {})
				.then(async () => {
					if (cancelled) return;
					try {
						if (dockEnabled) {
							if (!appliedDock.current?.enabled) {
								await invoke("init_dock", { mode: dockMode });
								appliedDock.current = { enabled: true, mode: dockMode };
							} else if (appliedDock.current.mode !== dockMode) {
								await invoke("change_dock_mode", { mode: dockMode });
								appliedDock.current = { enabled: true, mode: dockMode };
							}
						} else if (appliedDock.current?.enabled !== false) {
							await invoke("toggle_dock", { enable: false });
							appliedDock.current = { enabled: false, mode: dockMode };
						}
						if (cancelled) return;
						if (appliedNotchMode.current !== notchMode) {
							await invoke("change_notch_mode", { mode: notchMode });
							appliedNotchMode.current = notchMode;
						}
						if (cancelled) return;
						await invoke("sync_appbar");
						if (cancelled) return;
						const wasInitialSync = !initialSystemSyncDone.current;
						initialSystemSyncDone.current = true;
						if (wasInitialSync) {
							settleTimer = window.setTimeout(() => {
								if (!cancelled) {
									systemSyncQueue.current = systemSyncQueue.current
										.catch(() => {})
										.then(() => invoke<void>("sync_appbar"))
										.catch((error) => console.error("AppBar settle failed", error));
								}
							}, 1000);
						}
					} catch (error) {
						console.error("Window reconciliation failed", error);
						if (!cancelled && attempts++ < 1) {
							retryTimer = window.setTimeout(reconcile, 1000);
						}
					}
				});
		};

		const start = () => {
			if (cancelled || started) return;
			started = true;
			splashDone.current = true;
			if (splashTimer !== undefined) window.clearTimeout(splashTimer);
			unlistenSplash?.();
			startTimer = window.setTimeout(reconcile, initialSystemSyncDone.current ? 0 : 400);
		};

		if (waitForStartupSplash && !splashDone.current && !initialSystemSyncDone.current) {
			void listen("splash-done", start)
				.then((unlisten) => {
					if (cancelled || started) unlisten();
					else unlistenSplash = unlisten;
				})
				.catch(() => start());
			splashTimer = window.setTimeout(start, 6000);
		} else {
			start();
		}

		return () => {
			cancelled = true;
			for (const timer of [startTimer, splashTimer, retryTimer, settleTimer]) {
				if (timer !== undefined) window.clearTimeout(timer);
			}
			unlistenSplash?.();
		};
	}, [windowLabel, systemSettingsReady, waitForStartupSplash, dockEnabled, dockMode, notchMode]);

	const lyricsState = useSyncedLyrics({
		trackTitle: mediaInfo.title || "",
		artist: mediaInfo.artist || "",
		currentTime: (mediaInfo.position_ms ?? 0) / 1000,
		duration: (mediaInfo.duration_ms ?? 0) / 1000,
		positionMs: mediaInfo.position_ms ?? 0,
		positionUpdatedAt: mediaInfo.position_updated_at ?? 0,
		isPlaying,
		enabled: isLyricsPinned || yukiMode === "lyrics"
	});

	useEffect(() => {
		if (!mediaInfo.has_media || (!isPlaying && !mediaInfo.title)) {
			setIsLyricsPinned(false);
		}
	}, [mediaInfo.has_media, isPlaying, mediaInfo.title]);

	// Shelf: files and selected text stashed in the notch via drag-and-drop.
	// Files are stored as plain paths (references, never copies). Session-scoped
	// by default; the bloom-shelf-persist setting keeps items across restarts.
	const [converterSelectedFile, setConverterSelectedFile] = useState<string | null>(null);
	const [converterHasFile, setConverterHasFile] = useState(false);
	const [converterIsDone, setConverterIsDone] = useState(false);
	const [converterSubTab, setConverterSubTab] = useState<"docs" | "academic">("docs");
	const [academicHasResult, setAcademicHasResult] = useState(false);
	const [shelfLayoutInfo, setShelfLayoutInfo] = useState<{
		tab: "files" | "clipboard" | "snippets";
		showPhoneDrop: boolean;
	}>({ tab: "files", showPhoneDrop: false });
	const [trackerIsAdding, setTrackerIsAdding] = useState(false);
	const [shelfItems, setShelfItems] = useState<ShelfItem[]>(() => {
		if (localStorage.getItem("yuki-shelf-persist") === "false") return [];
		try {
			const saved = localStorage.getItem("yuki-shelf-items");
			const parsed = saved ? JSON.parse(saved) : [];
			if (!Array.isArray(parsed)) return [];
			return parsed
				.filter((i): i is ShelfItem => {
					if (typeof i?.id !== "string" || typeof i?.name !== "string") return false;
					// Items stored before text support have no `type`; treat as files.
					if (i.type === "text") return typeof i.text === "string";
					return typeof i.path === "string";
				})
				.map((i) => ({ ...i, type: i.type === "text" ? "text" : "file" }));
		} catch {
			return [];
		}
	});
	useEffect(() => {
		try {
			if (shelfPersist) {
				localStorage.setItem("yuki-shelf-items", JSON.stringify(shelfItems));
			} else {
				localStorage.removeItem("yuki-shelf-items");
			}
		} catch {
			/* storage full or unavailable — shelf just won't persist */
		}
	}, [shelfItems, shelfPersist]);

	// Drop file references whose files are gone (moved/deleted/drive unplugged)
	// once at startup, so a persisted shelf does not accumulate dead entries.
	// Text items are always kept.
	const shelfPrunedRef = useRef(false);
	useEffect(() => {
		if (shelfPrunedRef.current) return;
		shelfPrunedRef.current = true;
		const filePaths = shelfItems
			.filter((i) => i.type === "file" && i.path)
			.map((i) => i.path as string);
		if (filePaths.length === 0) return;
		invoke<string[]>("shelf_prune", { paths: filePaths })
			.then((existing) => {
				const alive = new Set(existing);
				setShelfItems((prev) => {
					const kept = prev.filter(
						(i) => i.type !== "file" || (i.path !== undefined && alive.has(i.path))
					);
					return kept.length === prev.length ? prev : kept;
				});
			})
			.catch(() => {});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Previews are generated lazily per path and cached. Images, PDFs, Office
	// files with a saved thumbnail, and anything Windows can thumbnail (videos,
	// folders...) show a picture; documents and text files show their opening
	// text; the rest fall back to an icon for their type. Text items render
	// their content.
	const [shelfThumbs, setShelfThumbs] = useState<Record<string, ShelfPreview>>({});
	const shelfThumbPending = useRef<Set<string>>(new Set());
	useEffect(() => {
		for (const item of shelfItems) {
			if (item.type !== "file" || !item.path) continue;
			const path = item.path;
			if (shelfThumbs[path] !== undefined || shelfThumbPending.current.has(path)) continue;
			shelfThumbPending.current.add(path);
			// The item may be removed while this is in flight; don't resurrect
			// a stale cache entry.
			const storeThumb = (preview: ShelfPreview) =>
				setShelfThumbs((prev) => {
					if (!shelfItemsRef.current.some((i) => i.path === path)) return prev;
					return { ...prev, [path]: preview };
				});
			invoke<ShelfPreview>("shelf_thumbnail", { path })
				.then(storeThumb)
				.catch(() => storeThumb({ thumb: null, text: null, folder: false }))
				.finally(() => shelfThumbPending.current.delete(path));
		}
	}, [shelfItems, shelfThumbs]);

	// Drop cached thumbnails for items that left the shelf so the cache cannot
	// grow without bound over a long session (each entry is a data URI).
	useEffect(() => {
		const current = new Set(shelfItems.filter((i) => i.path).map((i) => i.path as string));
		setShelfThumbs((prev) => {
			const keys = Object.keys(prev);
			if (keys.every((k) => current.has(k))) return prev;
			const next: Record<string, ShelfPreview> = {};
			for (const k of keys) {
				if (current.has(k)) next[k] = prev[k];
			}
			return next;
		});
	}, [shelfItems]);

	// Native drag preview for items without a thumbnail.

	// Picking a file back up is a drag-out gesture: press, move past a small
	// threshold, and the OS takes over the drag. A press without movement is a
	// plain click that opens the file (or copies text items).

	// Timestamp of the last drop onto the notch. A drop recorded during our
	// own drag-out means the item came back to the notch (pointer still over
	// it), which decides whether the drag cleanup clears the hover flags.
	const shelfSelfDropAtRef = useRef(0);
	// True while our own drag-out is running, so the drag-enter we receive when
	// it starts over the notch does not flash the hover outline or re-open it.
	const shelfSelfDragRef = useRef(false);

	// The shelf closes itself shortly after a drop so the notch does not stay
	// expanded. Hovering it cancels the timer; leaving collapses it.
	const shelfCollapseTimer = useRef<number | null>(null);
	// What the collapsed notch shows (see collapsedMode). Refs let the drop
	// listener and the backend pointer-left event, both mounted once, act on
	// the current state.
	const restingModeRef = useRef<YukiMode>("status");
	const yukiModeRef = useRef<YukiMode>("status");
	const rememberPanelRef = useRef<(panel: NotchPanel) => void>(() => {});
	const notchPinnedRef = useRef(false);
	const releaseDeferredRef = useRef(false);
	const viewTransitionLockRef = useRef(false);
	const viewTransitionTimerRef = useRef<number | null>(null);

	const lockViewTransition = (ms = 350) => {
		viewTransitionLockRef.current = true;
		if (viewTransitionTimerRef.current !== null) {
			window.clearTimeout(viewTransitionTimerRef.current);
		}
		viewTransitionTimerRef.current = window.setTimeout(() => {
			viewTransitionLockRef.current = false;
			viewTransitionTimerRef.current = null;
		}, ms);
	};

	// Shared hover-release, called on DOM hover end and when the backend
	// reports the pointer left the (now click-through) notch window. Closes an
	// open notch, remembering its panel, and returns to the resting mode.
	const releaseNotchHover = () => {
		// Protect view transitions (e.g. lyrics -> player, bubble click -> shelf) from premature cursor dislocation release
		if (viewTransitionLockRef.current) {
			return;
		}
		// Doc Tools (converter): MUST NOT auto-collapse on cursor leave!
		// Workflow requires notch to remain open so user can pick up and drag external files into it.
		// It can only be closed by clicking the clock button (back to main notch) or the Done button.
		if (yukiModeRef.current === "converter") {
			return;
		}
		// A view being typed into (a Wi-Fi password) keeps the notch open; the
		// release happens once it lets go, if the pointer is still away.
		if (notchPinnedRef.current) {
			releaseDeferredRef.current = true;
			return;
		}
		clearShelfCollapse();
		setIsHovered(false);
		setIsNotchHovered(false);
		if (isOpenRef.current) {
			setIsOpen(false);
		}
		setYukiMode((prev) =>
			prev === "music" ||
			prev === "command-center" ||
			prev === "calendar" ||
			prev === "status" ||
			prev === "shelf" ||
			prev === "wifi" ||
			prev === "bluetooth" ||
			prev === "water" ||
			prev === "todo" ||
			prev === "tracker" ||
			prev === "prayer" ||
			prev === "lyrics"
				? restingModeRef.current
				: prev
		);
	};

	const clearShelfCollapse = () => {
		if (shelfCollapseTimer.current !== null) {
			window.clearTimeout(shelfCollapseTimer.current);
			shelfCollapseTimer.current = null;
		}
	};

	const collapseShelfSoon = (delay = 1800) => {
		clearShelfCollapse();
		shelfCollapseTimer.current = window.setTimeout(() => {
			shelfCollapseTimer.current = null;
			if (yukiModeRef.current !== "shelf") return;
			setIsOpen(false);
			setYukiMode(restingModeRef.current);
		}, delay);
	};

	const removeShelfItem = (id: string) => {
		const next = shelfItems.filter((i) => i.id !== id);
		setShelfItems(next);
		if (next.length === 0 && yukiMode === "shelf") {
			// Nothing left to show: an open notch moves to the remembered panel,
			// a closed one to its resting mode, instead of an empty shelf.
			clearShelfCollapse();
			setYukiMode(isOpen ? openingPanel() : restingModeRef.current);
		}
	};

	const clearAllShelfItems = () => {
		setShelfItems([]);
		try {
			localStorage.removeItem("yuki-shelf-items");
		} catch {}
		clearShelfCollapse();
	};

	// A full shelf never evicts silently: whatever fits is added and the rest
	// is reported. Reads through a ref so the drop listener (mounted once) sees
	// the current list.
	const shelfItemsRef = useRef<ShelfItem[]>(shelfItems);
	shelfItemsRef.current = shelfItems;
	// Tiles that were just added get an entrance animation; ones restored when
	// the panel reopens do not (the panel itself already fades in).
	const shelfNewIdsRef = useRef<Set<string>>(new Set());
	const markShelfNew = (ids: string[]) => {
		for (const id of ids) shelfNewIdsRef.current.add(id);
		window.setTimeout(() => {
			for (const id of ids) shelfNewIdsRef.current.delete(id);
		}, 900);
	};
	const [shelfNotice, setShelfNotice] = useState<string | null>(null);
	const shelfNoticeTimer = useRef<number | null>(null);
	const showShelfNotice = (message: string) => {
		setShelfNotice(message);
		if (shelfNoticeTimer.current !== null) window.clearTimeout(shelfNoticeTimer.current);
		shelfNoticeTimer.current = window.setTimeout(() => {
			shelfNoticeTimer.current = null;
			setShelfNotice(null);
		}, 2600);
	};

	const addShelfItems = (paths: string[]) => {
		if (paths.length === 0) return;
		const prev = shelfItemsRef.current;
		const existing = new Set(prev.filter((i) => i.path).map((i) => i.path));
		const fresh: ShelfItem[] = [];
		for (const p of paths) {
			if (existing.has(p)) continue;
			existing.add(p);
			fresh.push({
				id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
				type: "file",
				name: p.split("\\").pop()?.split("/").pop() || p,
				path: p,
				timestamp: Date.now()
			});
		}
		if (fresh.length === 0) return;

		const room = Math.max(0, SHELF_MAX_ITEMS - prev.length);
		if (room === 0) {
			showShelfNotice(`Shelf is full (${SHELF_MAX_ITEMS}) — remove an item first`);
			return;
		}
		if (fresh.length > room) {
			showShelfNotice(`Shelf is full — added ${room} of ${fresh.length} items`);
		}
		const added = fresh.slice(0, room);
		markShelfNew(added.map((i) => i.id));
		setShelfItems([...added, ...prev]);
	};

	const addShelfText = (text: string) => {
		const prev = shelfItemsRef.current;
		if (prev.some((i) => i.type === "text" && i.text === text)) return;
		if (prev.length >= SHELF_MAX_ITEMS) {
			showShelfNotice(`Shelf is full (${SHELF_MAX_ITEMS}) — remove an item first`);
			return;
		}
		const item: ShelfItem = {
			id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
			type: "text",
			name: text.trim().replace(/\s+/g, " ").slice(0, 48),
			text,
			timestamp: Date.now()
		};
		markShelfNew([item.id]);
		setShelfItems([item, ...prev]);
	};

	// Files open in their default app; text items are copied to the clipboard
	// so they can be pasted anywhere. A file that no longer exists is reported
	// and dropped from the shelf.
	// Shelf drag-and-drop plumbing. The backend registers its own OLE drop
	// target (src-tauri/src/shelf.rs) because wry's target can go stale when
	// WebView2 recreates its render child; it emits the shelf-drag-* events
	// below. Drag-enter switches to the shelf panel (restoring the previous
	// mode on cancel); drop stashes the real file paths.
	const [isDragHovering, setIsDragHovering] = useState(false);
	const shelfPrevModeRef = useRef<YukiMode>("status");
	const shelfPrevOpenRef = useRef(false);
	const shelfDragActiveRef = useRef(false);
	useEffect(() => {
		let unlisteners: (() => void)[] = [];
		let cancelled = false;

		const enter = (event: { payload: { paths?: string[]; text?: string } }) => {
			// Our own drag-out starts with the cursor over the notch; ignore
			// the enter it causes instead of flashing the hover state.
			if (shelfSelfDragRef.current) return;
			console.info("[shelf] drag-enter:", event.payload.paths ?? event.payload.text);
			setIsDragHovering(true);
			const prev = yukiModeRef.current;
			// Jika user sedang di converter, pertahankan converter! Jangan paksa ke shelf!
			if (prev === "converter") {
				shelfDragActiveRef.current = true;
				setIsOpen(true);
				return;
			}
			if (prev === "announcement" || prev === "shelf") return;
			shelfPrevModeRef.current = prev;
			shelfPrevOpenRef.current = isOpenRef.current;
			shelfDragActiveRef.current = true;
			setIsOpen(true);
			setYukiMode("shelf");
		};
		const leave = () => {
			setIsDragHovering(false);
			if (shelfDragActiveRef.current) {
				shelfDragActiveRef.current = false;
				if (shelfPrevModeRef.current !== "converter" && yukiModeRef.current === "shelf") {
					setIsOpen(shelfPrevOpenRef.current);
					setYukiMode(shelfPrevModeRef.current);
				}
			}
		};
		const drop = async (event: { payload: { paths?: string[]; text?: string } }) => {
			setIsDragHovering(false);
			shelfDragActiveRef.current = false;
			shelfSelfDropAtRef.current = Date.now();
			const paths = event.payload.paths ?? [];
			const text = event.payload.text;
			console.info("[shelf] drop:", paths.length > 0 ? paths : text);
			if (paths.length === 0 && !text) return;

			// Verify only files, reject directories
			const validFiles: string[] = [];
			let hasFolder = false;
			for (const path of paths) {
				try {
					const isFile = await invoke<boolean>("check_is_file", { path });
					if (isFile) {
						validFiles.push(path);
					} else {
						hasFolder = true;
					}
				} catch {
					validFiles.push(path);
				}
			}

			if (hasFolder) {
				showShelfNotice("Hanya file yang didukung, folder tidak dapat dimasukkan");
			}

			if (yukiModeRef.current === "converter" && validFiles.length > 0) {
				setConverterSelectedFile(validFiles[0]);
				setIsOpen(true);
				setYukiMode("converter");
				return;
			}

			if (validFiles.length > 0) addShelfItems(validFiles);
			if (text) addShelfText(text);
			if (yukiModeRef.current !== "announcement") {
				setIsOpen(true);
				setYukiMode("shelf");
			}
			collapseShelfSoon(2800);
		};

		Promise.all([
			listen<{ paths?: string[]; text?: string }>("shelf-drag-enter", enter),
			listen("shelf-drag-leave", leave),
			listen<{ paths?: string[]; text?: string }>("shelf-drag-drop", drop)
		])
			.then((fns) => {
				if (cancelled) {
					fns.forEach((fn) => fn());
				} else {
					unlisteners = fns;
				}
			})
			.catch((e) => console.error("[shelf] drag-drop listener failed:", e));

		invoke("setup_shelf_drop").catch((e) => console.error("[shelf] drop target setup failed:", e));

		return () => {
			cancelled = true;
			unlisteners.forEach((fn) => fn());
		};
	}, []);

	// Open the notch on an unseen announcement; stays open until dismissed.
	useEffect(() => {
		if (!announcement || announcementDismissed) return;
		if (announcementShownRef.current === announcement.id) return;
		announcementShownRef.current = announcement.id;
		setYukiMode("announcement");
		if (notchMode === "peek") triggerEventPeek(6000);
	}, [announcement, announcementDismissed, notchMode, triggerEventPeek]);

	// Leave the announcement view once it is dismissed (or gone).
	useEffect(() => {
		if (yukiMode === "announcement" && (!announcement || announcementDismissed)) {
			setYukiMode(mediaInfo.has_media && isPlaying ? "music" : "status");
		}
	}, [yukiMode, announcement, announcementDismissed, mediaInfo.has_media, isPlaying]);

	// Window height is now kept constant to prevent rendering layout lag and sharp corners

	const lastScrollTime = useRef(0);
	const handleWheel = (e: React.WheelEvent) => {
		const target = e.target as HTMLElement;
		if (
			target.closest(".calendar-grid") ||
			target.closest(".timer-column") ||
			target.closest(".shelf-content") ||
			target.closest(".qp-list")
		) {
			return;
		}

		const now = Date.now();
		if (now - lastScrollTime.current < 250) return;

		// Use absolute values to detect horizontal swipe gestures on trackpad
		const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
		if (Math.abs(delta) < 5) return; // Ignore tiny movements

		if (cycleYukiMode(delta > 0 ? 1 : -1)) lastScrollTime.current = now;
	};

	const cycleYukiMode = (_direction: 1 | -1) => {
		// Panels are accessed exclusively via the quick settings bar.
		return false;
	};

	// Timer state
	const [timerSeconds, setTimerSeconds] = useState(0);
	const [isTimerRunning, setIsTimerRunning] = useState(false);
	const [isTimerFinished, setIsTimerFinished] = useState(false);
	const [isEditingTimer, setIsEditingTimer] = useState(false);
	const [timerEditDigits, setTimerEditDigits] = useState("");
	const [lastDurationSeconds, setLastDurationSeconds] = useState(() => {
		const stored = parseInt(localStorage.getItem("yuki-timer-last-duration") || "", 10);
		return Number.isFinite(stored) && stored > 0 ? stored : 25 * 60;
	});
	const timerInputRef = useRef<HTMLInputElement>(null);
	const timerEditActiveRef = useRef(false);
	const timerIntervalRef = useRef<any>(null);
	const prevTimerFinishedRef = useRef(false);

	const formatTimerTime = (totalSeconds: number) => {
		const mins = Math.floor(Math.abs(totalSeconds) / 60);
		const secs = Math.abs(totalSeconds) % 60;
		return `${mins}:${secs.toString().padStart(2, "0")}`;
	};

	const startTimer = (seconds: number) => {
		// Unlock audio here (user gesture) so the completion chime can play later.
		getTimerChimeCtx();
		timerEditActiveRef.current = false;
		setIsEditingTimer(false);
		setTimerSeconds(seconds);
		setLastDurationSeconds(seconds);
		localStorage.setItem("yuki-timer-last-duration", String(seconds));
		setIsTimerRunning(true);
		setIsTimerFinished(false);
	};

	const resetTimer = () => {
		timerEditActiveRef.current = false;
		setIsEditingTimer(false);
		setIsTimerRunning(false);
		setTimerSeconds(0);
		setIsTimerFinished(false);
	};

	// Idle/finished play restarts the last duration; paused play resumes.
	const handlePrimaryTimerAction = () => {
		if (isEditingTimer) {
			commitTimerEdit(true);
		} else if (isTimerRunning) {
			setIsTimerRunning(false);
		} else if (timerSeconds > 0) {
			getTimerChimeCtx();
			setIsTimerRunning(true);
		} else {
			startTimer(lastDurationSeconds);
		}
	};

	// Clicking the big time turns it into a masked editor. Digits fill from the
	// right, so the colon never has to be typed.
	const beginTimerEdit = () => {
		if (isTimerRunning || isEditingTimer) return;
		if (isTimerFinished) resetTimer();
		const base = timerSeconds > 0 ? timerSeconds : lastDurationSeconds;
		setTimerEditDigits(timerSecondsToDigits(base));
		timerEditActiveRef.current = true;
		setIsEditingTimer(true);
	};

	const commitTimerEdit = (start: boolean) => {
		if (!timerEditActiveRef.current) return;
		timerEditActiveRef.current = false;
		setIsEditingTimer(false);
		const total = timerDigitsToSeconds(timerEditDigits);
		if (total === null) return;
		const base = timerSeconds > 0 ? timerSeconds : lastDurationSeconds;
		// A tap that changes nothing (e.g. paused timer) must not reset the state.
		if (!start && total === base) return;
		localStorage.setItem("yuki-timer-last-duration", String(total));
		setLastDurationSeconds(total);
		setTimerSeconds(start ? total : 0);
		setIsTimerRunning(start);
		setIsTimerFinished(false);
		if (start) getTimerChimeCtx();
	};

	useEffect(() => {
		if (isEditingTimer) {
			timerInputRef.current?.focus();
			timerInputRef.current?.select();
		}
	}, [isEditingTimer]);

	const timerEditValid = timerDigitsToSeconds(timerEditDigits) !== null;

	const timerState: "idle" | "running" | "paused" | "finished" = isEditingTimer
		? "idle"
		: isTimerFinished
			? "finished"
			: isTimerRunning
				? "running"
				: timerSeconds > 0
					? "paused"
					: "idle";
	const timerDisplaySeconds =
		timerSeconds > 0 || isTimerFinished ? timerSeconds : lastDurationSeconds;
	const primaryTimerLabel = isTimerRunning
		? "Pause"
		: timerSeconds > 0
			? "Resume"
			: isTimerFinished
				? "Restart"
				: "Start";
	const timerEndTime =
		timerSeconds > 0 && !isTimerFinished
			? new Date(Date.now() + timerSeconds * 1000).toLocaleTimeString([], {
					hour: "2-digit",
					minute: "2-digit",
					hour12: !timeFormat24h
				})
			: null;

	// Split the display time into individual flip-clock digits. Keys are counted
	// from the right so existing digits keep their identity when minutes grow
	// from two digits to three. While editing, the same clock renders the digits
	// being typed so the layout never changes.
	const clockText = isEditingTimer
		? formatTimerDigits(timerEditDigits)
		: formatTimerTime(timerDisplaySeconds);
	const [clockMinutesText, clockSecondsText] = clockText.split(":");
	const clockMinutesPadded = clockMinutesText.padStart(2, "0");
	const clockCompact = clockMinutesPadded.length > 2;
	const minuteDigitItems = clockMinutesPadded
		.split("")
		.map((digit, i, arr) => ({ digit, key: `m${arr.length - i}` }));
	const secondDigitItems = clockSecondsText
		.split("")
		.map((digit, i, arr) => ({ digit, key: `s${arr.length - i}` }));

	useEffect(() => {
		if (isTimerRunning && timerSeconds > 0) {
			timerIntervalRef.current = setInterval(() => {
				setTimerSeconds((s) => s - 1);
			}, 1000);
		} else if (isTimerRunning && timerSeconds === 0) {
			setIsTimerRunning(false);
			setIsTimerFinished(true);
		}
		return () => {
			if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
		};
	}, [isTimerRunning, timerSeconds === 0]);

	// Completion moment: chime once and reveal the notch in peek mode.
	useEffect(() => {
		if (isTimerFinished && !prevTimerFinishedRef.current) {
			if (settingsTimerSoundEnabled) playTimerChime();
			if (notchMode === "peek") triggerEventPeek(6000);
		}
		prevTimerFinishedRef.current = isTimerFinished;
	}, [isTimerFinished, settingsTimerSoundEnabled, notchMode, triggerEventPeek]);

	// Stopwatch ticker
	useEffect(() => {
		if (!isStopwatchRunning) return;
		const interval = setInterval(() => {
			setStopwatchSeconds((s) => s + 1);
		}, 1000);
		return () => clearInterval(interval);
	}, [isStopwatchRunning]);

	const toggleStopwatch = () => {
		setIsStopwatchRunning((prev) => !prev);
	};

	const resetStopwatch = () => {
		setIsStopwatchRunning(false);
		setStopwatchSeconds(0);
	};

	const formatStopwatchTime = (totalSec: number): string => {
		const hours = Math.floor(totalSec / 3600);
		const mins = Math.floor((totalSec % 3600) / 60);
		const secs = totalSec % 60;
		const mm = String(mins).padStart(2, "0");
		const ss = String(secs).padStart(2, "0");
		if (hours > 0) {
			return `${hours}:${mm}:${ss}`;
		}
		return `${mm}:${ss}`;
	};

	// Task synchronization and auto-activation
	useEffect(() => {
		activateDueScheduledTasks();
		const interval = setInterval(() => {
			activateDueScheduledTasks();
		}, 60000);
		return () => clearInterval(interval);
	}, []);

	useEffect(() => {
		if (yukiMode === "calendar" && isOpen) {
			activateDueScheduledTasks();
		}
	}, [yukiMode, isOpen]);

	useEffect(() => {
		const handleTodoSync = () => {
			try {
				const saved =
					localStorage.getItem("yuki_todo_tasks") || localStorage.getItem("nusa_todo_tasks");
				if (saved) {
					setTodoTasksCount(JSON.parse(saved).length);
				}
			} catch {
				// ignore
			}
			setDatesWithTasks(getDatesWithTasks());
		};
		const handleScheduledSync = () => {
			setDatesWithTasks(getDatesWithTasks());
		};
		window.addEventListener("yuki-todo-updated", handleTodoSync);
		window.addEventListener("yuki-scheduled-updated", handleScheduledSync);
		window.addEventListener("storage", handleTodoSync);
		return () => {
			window.removeEventListener("yuki-todo-updated", handleTodoSync);
			window.removeEventListener("yuki-scheduled-updated", handleScheduledSync);
			window.removeEventListener("storage", handleTodoSync);
		};
	}, []);

	useEffect(() => {
		const handleUrgentSync = () => {
			setUrgentTasks(getIncompleteUrgentTasks());
		};
		window.addEventListener("yuki-urgent-tasks-updated", handleUrgentSync);
		window.addEventListener("yuki-todo-updated", handleUrgentSync);
		window.addEventListener("storage", handleUrgentSync);
		return () => {
			window.removeEventListener("yuki-urgent-tasks-updated", handleUrgentSync);
			window.removeEventListener("yuki-todo-updated", handleUrgentSync);
			window.removeEventListener("storage", handleUrgentSync);
		};
	}, []);

	useEffect(() => {
		reportNotchRect.current();
	}, [urgentTasks]);

	const lastTrackRef = useRef<string | null>(null);
	const lastPlayingRef = useRef<boolean>(false);
	const [musicActivityVisible, setMusicActivityVisible] = useState(false);

	// Keep a paused media session visible briefly so it can be resumed, then
	// clear its compact activity even if Windows retains the media session.
	useEffect(() => {
		if (!settingsMusicModeEnabled || !mediaInfo.has_media) {
			setMusicActivityVisible(false);
			return;
		}
		setMusicActivityVisible(true);
		if (isPlaying) return;
		const timeout = window.setTimeout(() => setMusicActivityVisible(false), 5000);
		return () => window.clearTimeout(timeout);
	}, [settingsMusicModeEnabled, mediaInfo.has_media, isPlaying]);

	// Like the Dynamic Island, the collapsed notch shows one live activity at a
	// time. Music fades a few seconds after playback stops. A set timer
	// (running, paused or just finished) takes the pill, and music then moves to
	// its own bubble beside it.
	const timerActive = timerSeconds > 0 || isTimerFinished;
	const musicActivity =
		settingsMusicModeEnabled &&
		settingsMusicCompactNotch &&
		mediaInfo.has_media &&
		musicActivityVisible;
	const collapsedMode =
		isLyricsPinned && mediaInfo.has_media && (isPlaying || !!mediaInfo.title)
			? "lyrics"
			: musicActivity && !timerActive
				? "music"
				: "status";
	const showMusicBubble =
		isReady && isExpanded && musicActivity && timerActive && !isOpen && isVisible && !isHidden;
	const showShelfBubble =
		isReady &&
		isExpanded &&
		shelfItems.length > 0 &&
		!isOpen &&
		isVisible &&
		!isHidden &&
		yukiMode !== "announcement";
	const showUrgentBubble =
		isReady &&
		isExpanded &&
		urgentTasks.length > 0 &&
		!isOpen &&
		isVisible &&
		!isHidden &&
		yukiMode !== "announcement";
	const showBatteryBubble =
		isReady && isExpanded && !isOpen && isVisible && !isHidden && yukiMode !== "announcement";

	useEffect(() => {
		reportNotchRect.current();
	}, [
		batteryLevel,
		isCharging,
		shelfItems.length,
		urgentTasks.length,
		isOpen,
		isVisible,
		isHidden
	]);

	restingModeRef.current = collapsedMode;
	yukiModeRef.current = yukiMode;

	// The notch always opens into the quick settings bar (command-center) as the primary notch.
	const openingPanel = (): NotchPanel => {
		return "command-center";
	};

	// Expands the notch into a panel, or into an activity's own view.
	const openNotch = (view: NotchPanel | "music" | "shelf" | "lyrics") => {
		if (yukiMode === "announcement") return;
		clearShelfCollapse();
		lockViewTransition(380);
		setIsOpen(true);
		setYukiMode(view);
	};

	const toggleLyrics = useCallback(() => {
		if (yukiModeRef.current === "lyrics" && isOpenRef.current) {
			setIsLyricsPinned(false);
			openNotch("music");
		} else {
			setIsLyricsPinned(true);
			setYukiMode("lyrics");
			setIsOpen(true);
		}
	}, []);

	const rememberPanel = (panel: NotchPanel) => {
		if (panel === lastPanel) return;
		setLastPanel(panel);
		localStorage.setItem("yuki-notch-last-panel", panel);
		invoke("save_setting", { key: "yuki-notch-last-panel", value: panel }).catch(console.error);
	};
	rememberPanelRef.current = rememberPanel;

	// Called by views that take typed input; see releaseNotchHover.
	const setNotchPinned = useCallback((pinned: boolean) => {
		notchPinnedRef.current = pinned;
		if (!pinned && releaseDeferredRef.current) {
			releaseDeferredRef.current = false;
			releaseNotchHover();
		}
		// releaseNotchHover only touches refs and state setters.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// In peek mode, briefly show the notch when a new track starts or playback
	// resumes. The notch itself never switches views for media; the collapsed
	// pill follows the live-activity rule below.
	useEffect(() => {
		const isNewTrackWhilePlaying = mediaInfo.title !== lastTrackRef.current && isPlaying;
		const justStartedPlaying = isPlaying && !lastPlayingRef.current;

		// Peek notch on media events (play start or track change)
		if (notchMode === "peek" && (isNewTrackWhilePlaying || justStartedPlaying)) {
			triggerEventPeek(3000);
		}

		lastTrackRef.current = mediaInfo.title;
		lastPlayingRef.current = isPlaying;
	}, [isPlaying, mediaInfo.title, notchMode, triggerEventPeek]);

	// Reset bloom mode when calendar setting is disabled
	useEffect(() => {
		if (!settingsCalendarEnabled && yukiMode === "calendar") {
			setYukiMode(isOpen ? openingPanel() : collapsedMode);
		}
	}, [settingsCalendarEnabled, yukiMode, isOpen]);

	// Leave the music view when music is turned off or the player ends its media
	// session: an open notch falls back to the remembered panel.
	useEffect(() => {
		if (yukiMode === "music" && !(settingsMusicModeEnabled && mediaInfo.has_media)) {
			setYukiMode(isOpen ? openingPanel() : collapsedMode);
		}
	}, [settingsMusicModeEnabled, mediaInfo.has_media, yukiMode, isOpen]);

	// The collapsed notch always shows its current live activity: music while a
	// session exists, the timer (with music in its bubble) once one is set, and
	// the clock otherwise. An open notch is left alone.
	useEffect(() => {
		if (isOpen || announcementOpenRef.current) return;
		if (
			(yukiMode === "status" || yukiMode === "music" || yukiMode === "lyrics") &&
			yukiMode !== collapsedMode
		) {
			setYukiMode(collapsedMode);
		}
	}, [collapsedMode, yukiMode, isOpen]);

	// --- Mascot Eye Autonomous & Context-Aware Engine ---
	const [isAutonomousMascot, setIsAutonomousMascot] = useState(false);
	const [isMascotDismissed, setIsMascotDismissed] = useState(false);
	const autonomousMascotTimerRef = useRef<NodeJS.Timeout | null>(null);
	const lastMascotContextRef = useRef<string>("");

	const isMusicPlayingWithoutLyrics = Boolean(
		mediaInfo.has_media && isPlaying && !isLyricsPinned && yukiMode !== "lyrics"
	);
	const isStudyActivityRunning = Boolean(isTimerRunning && timerSeconds > 0);
	const isContextMascotActive = isMusicPlayingWithoutLyrics || isStudyActivityRunning;

	// Reset dismissal when user context changes (e.g. song changes or timer starts/stops)
	useEffect(() => {
		const currentContext = `${isPlaying ? mediaInfo.title || "playing" : "stopped"}-${isTimerRunning && timerSeconds > 0}`;
		if (lastMascotContextRef.current !== currentContext) {
			lastMascotContextRef.current = currentContext;
			setIsMascotDismissed(false);
		}
	}, [isPlaying, mediaInfo.title, isTimerRunning, timerSeconds]);

	// Autonomous idle interval scheduler: appearances between 5 and 60 minutes
	useEffect(() => {
		// Only run when in idle clock state without active context
		const isIdleClock = yukiMode === "status" && !isOpen && !isContextMascotActive;
		if (!isIdleClock) {
			if (autonomousMascotTimerRef.current) {
				clearTimeout(autonomousMascotTimerRef.current);
				autonomousMascotTimerRef.current = null;
			}
			return;
		}

		// Randomized interval/duration between 5 and 60 minutes (in ms)
		const getRandomIntervalMs = () => {
			const minutes = Math.floor(Math.random() * (60 - 5 + 1)) + 5;
			return minutes * 60 * 1000;
		};

		let isMounted = true;
		const scheduleCycle = (currentlyActive: boolean) => {
			const delay = getRandomIntervalMs();
			autonomousMascotTimerRef.current = setTimeout(() => {
				if (!isMounted) return;
				if (currentlyActive) {
					// Finish autonomous display and return to normal clock
					setIsAutonomousMascot(false);
					scheduleCycle(false);
				} else {
					// Trigger autonomous appearance
					setIsAutonomousMascot(true);
					setIsMascotDismissed(false);
					scheduleCycle(true);
				}
			}, delay);
		};

		scheduleCycle(isAutonomousMascot);

		return () => {
			isMounted = false;
			if (autonomousMascotTimerRef.current) {
				clearTimeout(autonomousMascotTimerRef.current);
				autonomousMascotTimerRef.current = null;
			}
		};
	}, [yukiMode, isOpen, isContextMascotActive, isAutonomousMascot]);

	const isMascotActive =
		yukiMode === "pet" || (!isMascotDismissed && (isContextMascotActive || isAutonomousMascot));

	const isMascotActiveInNotch =
		(yukiMode === "pet" || ((yukiMode === "status" || yukiMode === "music") && isMascotActive)) &&
		!isOpen;

	const mascotMood: MascotMood = isMusicPlayingWithoutLyrics
		? "singing"
		: isStudyActivityRunning
			? "focus"
			: "normal";

	const handleDismissMascot = useCallback(() => {
		setIsMascotDismissed(true);
		setIsAutonomousMascot(false);
		if (yukiMode === "pet") {
			setYukiMode("status");
		}
	}, [yukiMode]);

	// Update time
	useEffect(() => {
		const updateTime = () => {
			const now = new Date();
			setTime(
				now.toLocaleTimeString([], {
					hour: "2-digit",
					minute: "2-digit",
					hour12: !timeFormat24h
				})
			);
		};

		updateTime();
		const interval = setInterval(updateTime, 1000);

		return () => {
			clearInterval(interval);
		};
	}, [timeFormat24h]);

	// Battery API
	useEffect(() => {
		let battery: any = null;
		let cancelled = false;
		let updateBattery: (() => void) | null = null;

		const initBattery = async () => {
			try {
				battery = await (navigator as any).getBattery();
				if (cancelled) return;

				updateBattery = () => {
					setBatteryLevel(Math.round(battery.level * 100));
					setIsCharging(battery.charging);
				};

				updateBattery();

				battery.addEventListener("levelchange", updateBattery);
				battery.addEventListener("chargingchange", updateBattery);
			} catch (e) {
				// Battery API not supported
			}
		};

		initBattery();
		return () => {
			cancelled = true;
			if (battery && updateBattery) {
				battery.removeEventListener("levelchange", updateBattery);
				battery.removeEventListener("chargingchange", updateBattery);
			}
		};
	}, []);

	// Listen for Volume Changes
	useEffect(() => {
		const unlisten = listen<{ volume: number; is_muted: boolean }>("volume-change", (event) => {
			setVolume(event.payload.volume);
			setIsMuted(event.payload.is_muted);
		});
		return () => {
			unlisten.then((fn) => fn());
		};
	}, []);

	// Wi-Fi is a three-state control: Off, on-but-not-connected, Connected.
	// The radio state alone can't tell those apart, so get_wifi_status returns
	// both flags, plus the connected network's name. Returns false so the startup loader knows to retry.
	const refreshWifiStatus = useCallback(async (): Promise<boolean> => {
		try {
			setWifiStatus(await invoke<WifiStatus>("get_wifi_status"));
			return true;
		} catch {
			return false;
		}
	}, []);

	// Seed the Wi-Fi pill at startup. The first call can fail while the WLAN
	// service is still coming up, so retry instead of leaving the pill stuck on
	// its default.
	useEffect(() => {
		let cancelled = false;
		let retryTimer: ReturnType<typeof setTimeout> | undefined;
		const initializeWifiStatus = async (attempt: number) => {
			const loaded = await refreshWifiStatus();
			if (!loaded && !cancelled && attempt < 3) {
				retryTimer = setTimeout(() => void initializeWifiStatus(attempt + 1), (attempt + 1) * 1000);
			}
		};
		void initializeWifiStatus(0);
		return () => {
			cancelled = true;
			if (retryTimer) clearTimeout(retryTimer);
		};
	}, [refreshWifiStatus]);

	// Connected Bluetooth devices for the tile, refreshed whenever the backend
	// reports a device connecting, disconnecting, pairing or being removed.
	useEffect(() => {
		if (!bluetoothEnabled) {
			setBtConnectedNames([]);
			return;
		}
		const refresh = () =>
			invoke<{ name: string; connected: boolean }[]>("bluetooth_list_devices")
				.then((devices) =>
					setBtConnectedNames(devices.filter((d) => d.connected).map((d) => d.name))
				)
				.catch(() => {});
		let debounce: ReturnType<typeof setTimeout> | undefined;
		void refresh();
		const unlisten = listen("bluetooth-changed", () => {
			clearTimeout(debounce);
			debounce = setTimeout(() => void refresh(), 400);
		});
		return () => {
			clearTimeout(debounce);
			unlisten.then((f) => f());
		};
	}, [bluetoothEnabled]);

	// The backend reports connection changes and finished scans as they
	// happen, so the pill follows without waiting for the next poll.
	useEffect(() => {
		let debounce: ReturnType<typeof setTimeout> | undefined;
		const unlisten = listen("wifi-changed", () => {
			clearTimeout(debounce);
			debounce = setTimeout(() => void refreshWifiStatus(), 300);
		});
		return () => {
			clearTimeout(debounce);
			unlisten.then((f) => f());
		};
	}, [refreshWifiStatus]);

	// Load bluetooth/volume/brightness state on mount
	useEffect(() => {
		invoke<boolean>("get_bluetooth_state")
			.then(setBluetoothEnabled)
			.catch(() => {});
		invoke<boolean>("get_battery_saver_state")
			.then(setBatterySaverEnabled)
			.catch(() => {});
		invoke<{ volume: number; is_muted: boolean }>("get_volume_state")
			.then((state) => {
				setVolume(state.volume);
				setIsMuted(state.is_muted);
			})
			.catch(() => {});
		invoke<number>("get_brightness")
			.then(setCurrentBrightness)
			.catch(() => {});

		// Poll battery saver state every 5s (since we can't listen for changes)
		const interval = setInterval(() => {
			invoke<boolean>("get_battery_saver_state")
				.then(setBatterySaverEnabled)
				.catch(() => {});
		}, 5000);
		return () => clearInterval(interval);
	}, []);

	// Refresh Wi-Fi status while the command center is open so changes made
	// outside Bloom (keyboard toggle, Windows quick settings) show up.
	useEffect(() => {
		if (yukiMode !== "command-center") return;
		void refreshWifiStatus();
		const interval = setInterval(() => void refreshWifiStatus(), 5000);
		return () => clearInterval(interval);
	}, [yukiMode, refreshWifiStatus]);

	// Poll system metrics for status widgets
	useEffect(() => {
		const fetchMetrics = () => {
			invoke<number>("get_cpu_usage")
				.then(setCpuUsage)
				.catch((e) => console.warn("CPU:", e));
			invoke<number>("get_ram_usage")
				.then(setRamUsage)
				.catch((e) => console.warn("RAM:", e));
			invoke<number>("get_disk_space")
				.then(setDiskSpace)
				.catch((e) => console.warn("Disk:", e));
			invoke<[number, number]>("get_network_speed")
				.then(([up, down]) => {
					setNetUpSpeed(up);
					setNetDownSpeed(down);
				})
				.catch(() => {});
		};
		fetchMetrics();
		const interval = setInterval(fetchMetrics, 3000);
		return () => clearInterval(interval);
	}, []);

	// Listen for brightness changes
	useEffect(() => {
		const unlisten = listen<{ brightness: number }>("brightness-change", (event) => {
			setCurrentBrightness(event.payload.brightness);
		});
		return () => {
			unlisten.then((fn) => fn());
		};
	}, []);

	// Native Windows Media Controls - Listen for updates from background worker
	useEffect(() => {
		let lastInfo: MediaInfo | null = null;
		let lastArt: string | null = null;

		const unlisten = listen<MediaInfo>("media-update", (event) => {
			const info = event.payload;
			if (!info) return;

			const prev = lastInfo;
			const prevArt = prev?.artwork?.[0];
			const nextArt = info.artwork?.[0];
			const artChanged = prevArt !== nextArt;

			if (
				prev &&
				prev.title === info.title &&
				prev.artist === info.artist &&
				prev.is_playing === info.is_playing &&
				prev.has_media === info.has_media &&
				!artChanged &&
				prev.position_ms === info.position_ms &&
				prev.duration_ms === info.duration_ms
			) {
				return;
			}

			lastInfo = info;
			setMediaInfo(info);
			setIsPlaying(info.is_playing);

			if (info.artwork && info.artwork.length > 0) {
				const newArt = info.artwork[0];
				if (lastArt !== newArt) {
					lastArt = newArt;
					setAlbumArtUrl(newArt);
					setAlbumArtKey((k) => k + 1);
				}
			} else if (lastArt !== null) {
				lastArt = null;
				setAlbumArtUrl(null);
			}
		});

		return () => {
			unlisten.then((fn) => fn());
		};
	}, []);

	// Media controls via Tauri commands
	/* Unused saveAndBroadcast removed to fix TS build error */
	const togglePlayPause = useCallback(async () => {
		try {
			await invoke("media_play_pause");
			setIsPlaying(!isPlaying);
		} catch (e) {
			console.error("Failed to toggle play/pause:", e);
		}
	}, [isPlaying]);

	const skipNext = useCallback(async () => {
		try {
			await invoke("media_next");
		} catch (e) {
			console.error("Failed to skip next:", e);
		}
	}, []);

	const skipPrevious = useCallback(async () => {
		try {
			await invoke("media_previous");
		} catch (e) {
			console.error("Failed to skip previous:", e);
		}
	}, []);

	// Slide-push animation for prev/next buttons
	const prevFront = useAnimation();
	const prevBack = useAnimation();
	const nextFront = useAnimation();
	const nextBack = useAnimation();

	const animatePrev = useCallback(async () => {
		prevFront.set({ x: 0 });
		prevBack.set({ x: 30 });
		prevFront.start({ x: -30, transition: { duration: 0.18, ease: [0.4, 0, 0.2, 1] } });
		await prevBack.start({ x: 0, transition: { duration: 0.18, ease: [0.4, 0, 0.2, 1] } });
		skipPrevious();
	}, [skipPrevious, prevFront, prevBack]);

	const animateNext = useCallback(async () => {
		nextFront.set({ x: 0 });
		nextBack.set({ x: -30 });
		nextFront.start({ x: 30, transition: { duration: 0.18, ease: [0.4, 0, 0.2, 1] } });
		await nextBack.start({ x: 0, transition: { duration: 0.18, ease: [0.4, 0, 0.2, 1] } });
		skipNext();
	}, [skipNext, nextFront, nextBack]);

	const [isNotchAdjustingMedia, setIsNotchAdjustingMedia] = useState(false);
	const notchAdjustTimerRef = useRef<any>(null);

	const markNotchMediaAdjustment = useCallback(() => {
		setIsNotchAdjustingMedia(true);
		if (notchAdjustTimerRef.current) clearTimeout(notchAdjustTimerRef.current);
		notchAdjustTimerRef.current = setTimeout(() => {
			setIsNotchAdjustingMedia(false);
		}, 2000);
	}, []);

	const sendVolume = useTrailingThrottle((newVol: number) => {
		invoke("set_volume", { volume: newVol }).catch(() => {});
	}, 50);

	const handleVolumeChange = useCallback(
		(newVol: number) => {
			markNotchMediaAdjustment();
			setVolume(newVol);
			// set_volume unmutes for any non-zero level.
			setIsMuted(newVol === 0);
			sendVolume(newVol);
		},
		[sendVolume]
	);

	// WiFi toggle
	const toggleWifi = useCallback(async () => {
		const previous = wifiStatus;
		const newState = !(previous?.enabled ?? false);
		setWifiStatus({
			enabled: newState,
			connected: newState ? (previous?.connected ?? false) : false,
			ssid: newState ? (previous?.ssid ?? null) : null
		});
		try {
			await invoke("set_wifi_state", { enabled: newState });
			// The radio and association take a moment to settle.
			setTimeout(() => void refreshWifiStatus(), 800);
		} catch (e) {
			setWifiStatus(previous);
			console.error("Failed to toggle WiFi:", e);
		}
	}, [wifiStatus, refreshWifiStatus]);

	// Bluetooth toggle
	const toggleBluetooth = useCallback(async () => {
		const newState = !bluetoothEnabled;
		setBluetoothEnabled(newState);
		try {
			await invoke("set_bluetooth_state", { enabled: newState });
		} catch (e) {
			setBluetoothEnabled(!newState);
			console.error("Failed to toggle Bluetooth:", e);
		}
	}, [bluetoothEnabled]);

	// The notch never takes focus, and native `title` tooltips only show for an
	// active window, so the status widgets draw their own. A tooltip opens
	// after a tooltip-like delay, by which time the battery details fetched on
	// enter are in. Under the status strip it hangs below the pill; once the
	// notch is open the pill is the tall panel, so it sits beside the pill on
	// the widget's side instead, level with the widget.
	const showStatusTooltip = useCallback(
		(id: string, widget: HTMLElement) => {
			if (statusTooltipTimerRef.current) clearTimeout(statusTooltipTimerRef.current);
			statusTooltipTimerRef.current = setTimeout(() => {
				const pill = yukiRef.current?.getBoundingClientRect();
				const own = widget.getBoundingClientRect();
				// Client rects are zoomed by the notch scale; offsets are not.
				if (!pill) {
					setStatusTooltip({ id, side: "below", offset: 8 });
				} else if (!isOpen) {
					const gap = (pill.bottom - own.bottom) / scale;
					setStatusTooltip({ id, side: "below", offset: Math.max(0, gap) + 8 });
				} else if (own.left + own.width / 2 >= pill.left + pill.width / 2) {
					const gap = (pill.right - own.right) / scale;
					setStatusTooltip({ id, side: "right", offset: Math.max(0, gap) + 10 });
				} else {
					const gap = (own.left - pill.left) / scale;
					setStatusTooltip({ id, side: "left", offset: Math.max(0, gap) + 10 });
				}
			}, 400);
		},
		[scale, isOpen]
	);

	const hideStatusTooltip = useCallback(() => {
		if (statusTooltipTimerRef.current) clearTimeout(statusTooltipTimerRef.current);
		statusTooltipTimerRef.current = null;
		setStatusTooltip(null);
	}, []);

	// Widgets unmount when the notch collapses, without a mouse leave, and an
	// open card is placed for the notch's shape when it opened.
	useEffect(() => {
		hideStatusTooltip();
	}, [isHovered, isOpen, hideStatusTooltip]);

	// Both sides of the status strip get equal width around the centered
	// clock, so the notch must fit the clock plus twice the wider side. Widget
	// widths vary (network speed especially), so they are measured rather than
	// counted. The width only grows during a hover, so a live label getting
	// shorter doesn't make the notch jitter. Layout widths are unaffected by
	// the notch scale.
	useLayoutEffect(() => {
		if (!isHovered || yukiMode !== "status") {
			if (statusFitWidth !== 0) setStatusFitWidth(0);
			return;
		}
		// offsetWidth, not scrollWidth: an open tooltip card overflows its
		// widget and must not widen the notch.
		const side = Math.max(
			leftWidgetsRef.current?.offsetWidth ?? 0,
			rightWidgetsRef.current?.offsetWidth ?? 0
		);
		const clock = timeCenterRef.current?.offsetWidth ?? 0;
		// The pill's 12px padding on each side, and a 10px gap to the clock.
		const needed = Math.ceil(clock + 2 * (side + 10) + 24);
		if (side > 0 && needed > statusFitWidth) setStatusFitWidth(needed);
	});

	const refreshBatteryDetails = useCallback(() => {
		invoke<BatteryDetails>("get_battery_details")
			.then(setBatteryDetails)
			.catch((err) => console.error("Failed to read battery details:", err));
	}, []);

	// Battery Saver - opens settings (no public API to toggle without admin)
	const openBatterySaverSettings = useCallback(async () => {
		try {
			await invoke("open_battery_saver_settings");
		} catch (e) {
			console.error("Failed to open Battery Saver settings:", e);
		}
	}, []);

	// Brightness change with throttling
	const sendBrightness = useTrailingThrottle((newVal: number) => {
		invoke("set_brightness", { brightness: newVal }).catch(() => {});
	}, 50);

	const handleBrightnessChange = useCallback(
		(newVal: number) => {
			markNotchMediaAdjustment();
			setCurrentBrightness(newVal);
			sendBrightness(newVal);
		},
		[sendBrightness]
	);

	// Open system tray (unhide taskbar and invoke Win+B)
	const openSystemTray = useCallback(async (e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			await invoke("open_system_tray");
		} catch (e) {
			console.error("Failed to open system tray:", e);
		}
	}, []);

	const openSettingsWindow = useCallback(async () => {
		try {
			await invoke("open_settings_window");
		} catch (e) {
			console.error("Failed to open settings window:", e);
		}
	}, []);

	// Right-click opens the tile's own view, the same as its › button.
	const handleWifiRightClick = useCallback((e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		setYukiMode("wifi");
	}, []);

	const handleBluetoothRightClick = useCallback((e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		setYukiMode("bluetooth");
	}, []);

	const handleClockClick = (e: React.MouseEvent) => {
		e.stopPropagation();
		if (isTimerFinished) {
			resetTimer();
			return;
		}
		if (!isOpen) {
			if (yukiMode === "lyrics") {
				setIsLyricsPinned(false);
			}
			openNotch("command-center");
			return;
		}
		// If notch is open and currently in any sub-panel (todo, calendar, water, converter, shelf, wifi, bluetooth, lyrics, music, etc.),
		// clicking the clock acts as a back button returning directly to the main quick settings notch (command-center).
		if (yukiMode !== "command-center") {
			if (yukiMode === "lyrics") {
				setIsLyricsPinned(false);
			}
			if (yukiMode === "converter") {
				setConverterSelectedFile(null);
				setConverterHasFile(false);
				setConverterIsDone(false);
			}
			setYukiMode("command-center");
		}
	};

	// Where a status tooltip card sits and how it slides in, by placement.
	const statusTooltipMotion = (side: "below" | "left" | "right", offset: number) => {
		if (side === "below") {
			return {
				style: { top: `calc(100% + ${offset}px)`, left: "50%" },
				hidden: { opacity: 0, x: "-50%", y: -4 },
				shown: { opacity: 1, x: "-50%", y: 0 }
			};
		}
		// Top-aligned with the widget rather than centered on it: the widgets
		// sit near the top of the screen, which would cut a centered card off.
		const nudge = side === "right" ? -4 : 4;
		return {
			style: { top: -8, [side === "right" ? "left" : "right"]: `calc(100% + ${offset}px)` },
			hidden: { opacity: 0, x: nudge, y: 0 },
			shown: { opacity: 1, x: 0, y: 0 }
		};
	};

	// A status widget with its tooltip card, which hangs outside the pill.
	const statusWidget = (
		id: string,
		tooltip: string,
		content: React.ReactNode,
		onEnter?: () => void
	) => (
		<div
			className="passive-feature"
			key={id}
			onMouseEnter={(e) => {
				onEnter?.();
				showStatusTooltip(id, e.currentTarget);
			}}
			onMouseLeave={hideStatusTooltip}
		>
			{content}
			<AnimatePresence>
				{statusTooltip?.id === id &&
					(() => {
						const placed = statusTooltipMotion(statusTooltip.side, statusTooltip.offset);
						return (
							<motion.div
								className="status-tooltip"
								style={placed.style}
								initial={placed.hidden}
								animate={placed.shown}
								exit={placed.hidden}
								transition={{ duration: 0.15 }}
							>
								{tooltip}
							</motion.div>
						);
					})()}
			</AnimatePresence>
		</div>
	);

	// Render a status widget by ID
	const renderStatusWidget = (id: string) => {
		switch (id) {
			case "weather":
				if (!settingsWeatherEnabled || temperature === null) {
					return (
						<div
							key="water-ring-weather"
							style={{ display: "flex", alignItems: "center", marginLeft: "4px" }}
						>
							<WaterRingWidget
								size={24}
								onClick={(e) => {
									e.stopPropagation();
									openNotch("water");
								}}
							/>
						</div>
					);
				}
				return (
					<div
						key="weather-with-water"
						style={{ display: "flex", alignItems: "center", gap: "8px" }}
					>
						{statusWidget(
							"weather",
							cityName ? `${weatherCondition} — ${cityName}` : weatherCondition,
							<>
								<WeatherIcon size={12} strokeWidth={2.2} />
								<span className="label">
									{temperature}°{tempUnit === "fahrenheit" ? "F" : "C"}
								</span>
							</>
						)}
						<WaterRingWidget
							size={24}
							onClick={(e) => {
								e.stopPropagation();
								openNotch("water");
							}}
						/>
					</div>
				);
			case "battery":
				return statusWidget(
					"battery",
					batteryTooltip(
						batteryDetails,
						{ level: batteryLevel, charging: isCharging },
						batterySaverEnabled
					),
					<>
						<BatteryIcon
							charging={isCharging}
							level={batteryLevel}
							threshold={lowBatteryThreshold}
						/>
						<span className="label">{batteryLevel}%</span>
					</>,
					refreshBatteryDetails
				);
			case "cpu":
				return statusWidget(
					"cpu",
					"CPU Usage",
					<>
						<Cpu size={12} strokeWidth={2} />
						<span className="label">{cpuUsage}%</span>
					</>
				);
			case "ram":
				return statusWidget(
					"ram",
					"RAM Usage",
					<>
						<MemoryStick size={12} strokeWidth={2} />
						<span className="label">{Math.round(ramUsage)}%</span>
					</>
				);
			case "disk":
				return statusWidget(
					"disk",
					"Free Disk Space",
					<>
						<HardDrive size={12} strokeWidth={2} />
						<span className="label">{diskSpace}GB</span>
					</>
				);
			case "net":
				return statusWidget(
					"net",
					"Network Speed",
					<>
						<ArrowUpDown size={12} strokeWidth={2} />
						<span className="label">
							↑{formatBytes(netUpSpeed)} ↓{formatBytes(netDownSpeed)}
						</span>
					</>
				);
			default:
				return null;
		}
	};

	const formatBytes = (bytes: number) => {
		if (bytes < 1024) return `${bytes}B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}K`;
		return `${(bytes / (1024 * 1024)).toFixed(1)}M`;
	};

	// Music mode shows any time we have media info (playing or paused) and music mode setting is enabled
	const isMusicMode = mediaInfo.has_media && yukiMode === "music" && settingsMusicModeEnabled;
	// A media session remains reachable on hover after its activity fades, or
	// whenever the compact music display is disabled.
	const showMusicOnStatusHover =
		!isOpen &&
		isHovered &&
		yukiMode === "status" &&
		settingsMusicModeEnabled &&
		mediaInfo.has_media &&
		(!musicActivityVisible || !settingsMusicCompactNotch);
	const showCompactMusicIcons = isMusicMode || showMusicOnStatusHover;

	// The 24-hour clock is ~16px narrower than the 12-hour one.
	const clock24hTrim = timeFormat24h ? 16 : 0;

	// Calculate width dynamically based on enabled features
	const getDynamicWidth = () => {
		if (yukiMode === "announcement" && announcement && !announcementDismissed) return 396;
		if (yukiMode === "lyrics") {
			if (isOpen) return 472;
			const text =
				"🎵 " +
				(lyricsState.activeLineText ||
					(lyricsState.isLoading
						? "Mencari lirik..."
						: lyricsState.statusMsg || mediaInfo.title || "Lirik Musik"));
			return Math.min(520, Math.max(300, text.length * 9.5 + 130));
		}
		if (yukiMode === "water") return 432;
		if (yukiMode === "todo") return 432;
		if (yukiMode === "tracker") return 444;
		if (yukiMode === "prayer") return 456;
		if (yukiMode === "pet" || isMascotActiveInNotch) {
			return (isHovered ? 260 : 204) - clock24hTrim;
		}
		if (isCalendarMode) return 480;
		if (yukiMode === "shelf") return shelfLayoutInfo.showPhoneDrop ? 460 : 444;
		if (yukiMode === "converter") return converterSubTab === "academic" ? 480 : 444;
		if (yukiMode === "command-center" && isOpen) return 464;
		if (yukiMode === "wifi" || yukiMode === "bluetooth") return 444;
		if (showMusicOnStatusHover) {
			return 170 + (settingsVisualizerEnabled ? 30 : 0);
		}
		if (activePrayerReminder && !isOpen) {
			return 295;
		}
		if (prayerPreReminderText && !isOpen && !isHovered) {
			return 310;
		}
		if (
			!isOpen &&
			!isHovered &&
			prayerSchedule?.nextPrayer &&
			prayerSchedule.nextPrayer.minutesRemaining <= 30
		) {
			return 235 - clock24hTrim;
		}
		if (yukiMode === "status" && isHovered) {
			const totalWidgets = statusWidgets.left.length + statusWidgets.right.length;
			return Math.max(Math.min(200 + totalWidgets * 50, 380) - clock24hTrim, statusFitWidth);
		}
		if ((isMusicMode || yukiMode === "music") && isOpen) return 444;
		if (
			(showPowerPulse || showLowBatteryPulse || showUpdatePulse || showWaterReminderPulse) &&
			!isHovered
		) {
			return showWaterReminderPulse ? 230 : 200;
		}

		let w = 140 - clock24hTrim;
		if (isMusicMode) {
			if (settingsVisualizerEnabled && isPlaying) w += 30;
			if (settingsAlbumArtEnabled) w += 30;
		}

		return w;
	};

	const getDynamicHeight = () => {
		if (!isExpanded || !isVisible || isHidden) {
			return isImpacted ? 28.9 : 44.2;
		}
		// If notch is closed (collapsed), ALWAYS return 36px (or resting height)
		// Never allow a tall empty container when closed!
		if (!isOpen && yukiMode !== "announcement") {
			return 36;
		}
		// Announcement card: body is line-clamped, so a fixed size fits both cases.
		if (yukiMode === "announcement" && announcement && !announcementDismissed) {
			return announcement.url ? 238 : 204;
		}
		if (yukiMode === "lyrics") return isOpen ? 297 : 36;
		if (yukiMode === "water") return 278;
		if (yukiMode === "todo") {
			if (todoIsAdding) return 185;
			return Math.min(460, Math.max(220, 189 + todoTasksCount * 46));
		}
		if (yukiMode === "tracker") return trackerIsAdding ? 360 : 320;
		if (yukiMode === "prayer") return 316;
		if (yukiMode === "pet") return 36;
		// Sized to the calendar's week-row count plus the timer's fixed content.
		if (yukiMode === "calendar") {
			const y = calendarViewDate.getFullYear();
			const m = calendarViewDate.getMonth();
			const firstWeekday = new Date(y, m, 1).getDay();
			const daysInM = new Date(y, m + 1, 0).getDate();
			const rows = Math.ceil((firstWeekday + daysInM) / 7) || calendarMonthRows;
			return rows >= 6 ? 338 : 306;
		}
		// Shelf expands on mode alone (no hover needed: there is no cursor
		// hover during an OS drag) and is sized to exactly one row of tiles,
		// plus room for the scrollbar once the tiles overflow it.
		if (yukiMode === "shelf") {
			if (shelfLayoutInfo.showPhoneDrop) {
				return 415;
			}
			if (shelfLayoutInfo.tab === "clipboard" || shelfLayoutInfo.tab === "snippets") {
				return 350;
			}
			return 329;
		}
		if (yukiMode === "converter") {
			if (converterSubTab === "academic") {
				return academicHasResult ? 365 : 260;
			}
			if (converterIsDone) return 295;
			if (converterSelectedFile || converterHasFile) return 290;
			return 300;
		}
		if (yukiMode === "command-center") return isOpen ? 270 : 36;
		if (yukiMode === "wifi" || yukiMode === "bluetooth") return 348;
		if (yukiMode === "status") return 36;
		if ((isMusicMode || yukiMode === "music") && isOpen) {
			const hasProgressBar = (mediaInfo.duration_ms ?? 0) > 0;
			let h = mediaLayout === "compact" ? (hasProgressBar ? 136 : 124) : 136;
			if (mediaLayout === "compact" && compactVolumeExpanded) {
				h += 36;
			}
			return h;
		}
		return 36;
	};

	const isCalendarMode = yukiMode === "calendar";

	const notchHeight = getDynamicHeight();
	// Leave room for the bloom animation and apply the user's CSS zoom to the native bounds.
	const nativeNotchHeight = Math.max(220, Math.ceil(notchHeight * scale + 40));
	useEffect(() => {
		if (windowLabel !== "main") return;
		invoke("set_window_height", { height: nativeNotchHeight }).catch(() => {});
	}, [nativeNotchHeight, windowLabel]);

	// Close compact media player expansions when notch is unhovered or mode changes
	useEffect(() => {
		if (mediaLayout === "compact") {
			setCompactVolumeExpanded(false);
		}
	}, [isHovered, mediaLayout, yukiMode]);

	// Dynamic Battery & Auxiliary Bubble Layout Configurations (R3):
	// Config 1: Battery alone (left, compact circular shape)
	// Config 2: Battery + Urgent (battery on left expanded into notch, urgent task on right)
	// Config 3: Battery + Urgent + Shelf (all 3: shelf far left, battery compact circle in middle, urgent on right)
	// Config 4: Shelf + Battery only (shelf on left, battery on right)
	const isConfig2 = showBatteryBubble && showUrgentBubble && !showShelfBubble;
	const isConfig3 = showBatteryBubble && showUrgentBubble && showShelfBubble;
	const isConfig4 = showBatteryBubble && !showUrgentBubble && showShelfBubble;

	const batterySide: "left" | "right" = isConfig4 ? "right" : "left";
	const isBatteryExpanded = isConfig2;
	const dynamicNotchHalf = getDynamicWidth() / 2;
	const shelfMarginRight = isConfig3 ? dynamicNotchHalf + 88 : dynamicNotchHalf + 8;
	const batteryMargin = dynamicNotchHalf + 8;
	const urgentMarginLeft = dynamicNotchHalf + 8;

	return (
		<div className="screen" style={{ overflow: "hidden" }}>
			{/* Screen Corners (Top) */}
			<AnimatePresence>
				{isVisible && settingsCornersEnabled && (
					<>
						<motion.div
							className="screen-corner top-left"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1, filter: "blur(0px)" }}
							exit={{ opacity: 0, filter: "blur(10px)" }}
						/>
						<motion.div
							className="screen-corner top-right"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1, filter: "blur(0px)" }}
							exit={{ opacity: 0, filter: "blur(10px)" }}
						/>
					</>
				)}
			</AnimatePresence>

			<div
				style={{
					zoom: scale,
					width: "100%",
					display: "flex",
					justifyContent: "center",
					position: "relative"
				}}
			>
				<motion.div
					ref={yukiRef}
					className={`yuki bloom ${isHovered ? "expanded" : ""} ${isImpacted ? "is-impacted" : ""} ${isDragHovering ? "drag-hover" : ""} ${!isOpen ? "yuki-notch-closed" : "yuki-notch-open"} ${yukiMode !== "music" ? "yuki-notch-non-music" : ""} ${yukiMode !== "command-center" ? "yuki-notch-non-cc" : ""} ${yukiMode !== "lyrics" ? "yuki-notch-non-lyrics" : ""} ${yukiMode === "lyrics" && !isOpen ? "compact-lyrics-mode" : ""} ${yukiMode === "lyrics" && isOpen ? "expanded-lyrics-mode" : ""}`}
					onMouseEnter={() => setIsNotchHovered(true)}
					onMouseLeave={() => setIsNotchHovered(false)}
					onWheel={handleWheel}
					initial={{
						y: 0,
						width: getDynamicWidth(),
						height: notchHeight,
						borderTopLeftRadius: 0,
						borderTopRightRadius: 0,
						borderBottomLeftRadius: 20,
						borderBottomRightRadius: 20,
						scaleX: 1,
						scaleY: 1,
						opacity: 1
					}}
					animate={{
						y: isVisible ? (isHidden ? -100 : 0) : -150,
						width:
							isExpanded && isVisible && !isHidden ? getDynamicWidth() : isImpacted ? 39.1 : 30.6,
						height: notchHeight,
						opacity: isVisible ? 1 : 0,
						scaleX: 1,
						scaleY: 1,
						borderTopLeftRadius: 0,
						borderTopRightRadius: 0,
						borderBottomLeftRadius:
							isCalendarMode ||
							yukiMode === "water" ||
							yukiMode === "todo" ||
							yukiMode === "tracker" ||
							yukiMode === "prayer" ||
							(yukiMode === "lyrics" && isOpen) ||
							yukiMode === "command-center" ||
							yukiMode === "shelf" ||
							yukiMode === "converter"
								? 28
								: isOpen
									? 24
									: 20,
						borderBottomRightRadius:
							isCalendarMode ||
							yukiMode === "water" ||
							yukiMode === "todo" ||
							yukiMode === "tracker" ||
							yukiMode === "prayer" ||
							(yukiMode === "lyrics" && isOpen) ||
							yukiMode === "command-center" ||
							yukiMode === "shelf" ||
							yukiMode === "converter"
								? 28
								: isOpen
									? 24
									: 20,
						filter: isVisible ? "blur(0px)" : "blur(8px)",
						pointerEvents: isVisible ? "auto" : "none"
					}}
					onClick={(e) => {
						e.stopPropagation();
						if (!isOpen) {
							if (yukiMode === "lyrics") {
								setIsOpen(true);
							} else {
								openNotch(openingPanel());
							}
						}
					}}
					onHoverStart={() => {
						releaseDeferredRef.current = false;
						setIsHovered(true);
						// Hovering the shelf cancels its post-drop auto-close.
						if (yukiMode === "shelf") clearShelfCollapse();
					}}
					onHoverEnd={releaseNotchHover}
					style={{ originY: 0 }}
					transition={{
						width: { type: "spring", stiffness: 400, damping: 31 },
						height: { type: "spring", stiffness: 450, damping: 29 },
						y: { type: "spring", stiffness: 550, damping: 45, mass: 0.8, restDelta: 0.001 },
						opacity: { duration: 0.2 },
						borderTopLeftRadius: { type: "spring", stiffness: 1000, damping: 40 },
						borderTopRightRadius: { type: "spring", stiffness: 1000, damping: 40 },
						borderBottomLeftRadius: { type: "spring", stiffness: 1000, damping: 40 },
						borderBottomRightRadius: { type: "spring", stiffness: 1000, damping: 40 },
						default: { type: "spring", stiffness: 500, damping: 30, mass: 1 }
					}}
				>
					<EdgeSurface
						edge="top"
						flares={isImpacted}
						suppressHud={isOpen || isNotchAdjustingMedia}
					/>
					<AnimatePresence>
						{isMusicMode && settingsAmbienceEnabled && albumArtUrl && isOpen && !isCalendarMode && (
							<motion.div
								className="notch-ambient-glow"
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								exit={{ opacity: 0 }}
								transition={{ duration: 0.15 }}
							>
								<AnimatePresence mode="wait">
									<motion.img
										key={albumArtUrl}
										src={albumArtUrl}
										alt=""
										draggable={false}
										initial={{ opacity: 0, scale: 1.1 }}
										animate={{ opacity: 1, scale: 1.8 }}
										exit={{ opacity: 0 }}
										transition={{ duration: 0.3 }}
									/>
								</AnimatePresence>
							</motion.div>
						)}
					</AnimatePresence>
					<AnimatePresence mode="wait">
						{isExpanded && (
							<motion.div
								key="yuki-content"
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								exit={{ opacity: 0 }}
								transition={{ duration: 0.1 }}
								style={{
									width: "100%",
									height: "100%",
									display: "flex",
									flexDirection: "column",
									alignItems: "center",
									position: "relative",
									borderRadius: "inherit"
								}}
							>
								{/* Main Content Area */}
								<AnimatePresence mode="wait" initial={false}>
									{isOpen && isMusicMode && !isCalendarMode ? (
										<motion.div
											key="expanded-music"
											className="expanded-music-container"
											initial={{ opacity: 0, scale: 0.98 }}
											animate={{ opacity: 1, scale: 1 }}
											exit={{ opacity: 0, transition: { duration: 0.08 } }}
											transition={{ type: "spring", stiffness: 500, damping: 30 }}
										>
											{mediaLayout === "compact" ? (
												<CompactMediaPlayer
													mediaInfo={mediaInfo}
													albumArtUrl={albumArtUrl}
													albumArtKey={albumArtKey}
													isPlaying={isPlaying}
													volume={displayVolume}
													volumeExpanded={compactVolumeExpanded}
													onVolumeExpandedChange={setCompactVolumeExpanded}
													onTogglePlayPause={togglePlayPause}
													onVolumeChange={handleVolumeChange}
													prevFront={prevFront}
													prevBack={prevBack}
													nextFront={nextFront}
													nextBack={nextBack}
													onAnimatePrev={animatePrev}
													onAnimateNext={animateNext}
													onOpenLyrics={toggleLyrics}
													onClose={() => {
														setIsOpen(false);
														setYukiMode(restingModeRef.current);
													}}
													onLayoutChange={(layout) => {
														setMediaLayout(layout);
														localStorage.setItem("yuki-media-layout", layout);
														invoke("save_setting", {
															key: "yuki-media-layout",
															value: layout
														}).catch(console.error);
														window.dispatchEvent(
															new CustomEvent("settings-changed", {
																detail: { key: "media-layout", value: layout }
															})
														);
													}}
												/>
											) : (
												<div className="compact-premium-layout">
													<div className="album-art-section">
														<motion.div
															className="premium-album-art"
															whileHover={{ scale: 1.05 }}
															whileTap={{ scale: 0.95 }}
															onClick={(e) => {
																e.stopPropagation();
																setMediaLayout("compact");
																localStorage.setItem("yuki-media-layout", "compact");
																invoke("save_setting", {
																	key: "yuki-media-layout",
																	value: "compact"
																}).catch(console.error);
																window.dispatchEvent(
																	new CustomEvent("settings-changed", {
																		detail: { key: "media-layout", value: "compact" }
																	})
																);
															}}
															style={{ cursor: "pointer" }}
														>
															<AnimatePresence mode="wait" initial={false}>
																{albumArtUrl ? (
																	<motion.img
																		key={`art-${albumArtKey}`}
																		src={albumArtUrl}
																		alt="Art"
																		initial={{ rotateY: 90, opacity: 0 }}
																		animate={{ rotateY: 0, opacity: 1 }}
																		exit={{ rotateY: -90, opacity: 0 }}
																		transition={{ duration: 0.3, ease: "easeInOut" }}
																		style={{ width: "100%", height: "100%", objectFit: "cover" }}
																	/>
																) : (
																	<motion.div
																		key="placeholder"
																		className="art-placeholder-mini"
																		initial={{ rotateY: 90, opacity: 0 }}
																		animate={{ rotateY: 0, opacity: 1 }}
																		exit={{ rotateY: -90, opacity: 0 }}
																		transition={{ duration: 0.3, ease: "easeInOut" }}
																	>
																		<MusicNoteIcon size={32} className="music-placeholder-svg" />
																	</motion.div>
																)}
															</AnimatePresence>
														</motion.div>
													</div>

													<div className="metadata-controls-section-middle">
														<div className="track-header-row">
															<div className="track-info-middle">
																<TitleMarquee title={mediaInfo.title} />
																<span className="premium-artist">{mediaInfo.artist}</span>
															</div>
															<div className="header-visualizer-wrap">
																<div className="header-visualizer">
																	<Visualizer isPlaying={isPlaying} bars={5} height={18} />
																</div>
																<motion.button
																	className="classic-audio-output-btn"
																	onClick={(e) => {
																		e.stopPropagation();
																		invoke("open_sound_settings").catch(() => {});
																	}}
																	whileTap={{ scale: 0.9 }}
																	title="Audio Output"
																>
																	<HeadphonesIcon size={20} style={{ opacity: 0.5 }} />
																</motion.button>
																<button
																	type="button"
																	onClick={(e) => {
																		e.stopPropagation();
																		setIsOpen(false);
																		setYukiMode(restingModeRef.current);
																	}}
																	title="Tutup Player"
																	style={{
																		background: "rgba(255, 255, 255, 0.12)",
																		border: "none",
																		borderRadius: "50%",
																		width: "18px",
																		height: "18px",
																		display: "flex",
																		alignItems: "center",
																		justifyContent: "center",
																		cursor: "pointer",
																		color: "rgba(255, 255, 255, 0.75)",
																		fontSize: "10px",
																		marginLeft: "4px"
																	}}
																>
																	✕
																</button>
															</div>
														</div>

														<div className="controls-row-sleek">
															<motion.button
																className="sleek-btn previous-btn"
																onClick={(e) => {
																	e.stopPropagation();
																	animatePrev();
																}}
																whileHover={{ scale: 1.2 }}
																whileTap={{ scale: 0.9 }}
																transition={{ type: "spring", stiffness: 400, damping: 25 }}
															>
																<div
																	style={{
																		position: "relative",
																		width: 32,
																		height: 16,
																		overflow: "hidden"
																	}}
																>
																	<motion.div
																		animate={prevBack}
																		style={{
																			position: "absolute",
																			inset: 0,
																			display: "flex",
																			alignItems: "center",
																			justifyContent: "center"
																		}}
																	>
																		<SkipBackIcon size={32} />
																	</motion.div>
																	<motion.div
																		animate={prevFront}
																		style={{
																			position: "absolute",
																			inset: 0,
																			display: "flex",
																			alignItems: "center",
																			justifyContent: "center"
																		}}
																	>
																		<SkipBackIcon size={32} />
																	</motion.div>
																</div>
															</motion.button>

															<motion.button
																className="sleek-btn play-pause-btn-floating"
																onClick={(e) => {
																	e.stopPropagation();
																	togglePlayPause();
																}}
																whileHover={{ scale: 1.2 }}
																whileTap={{ scale: 0.95 }}
																transition={{ type: "spring", stiffness: 400, damping: 25 }}
															>
																<AnimatePresence mode="wait" initial={false}>
																	<motion.div
																		key={isPlaying ? "pause" : "play"}
																		initial={{ opacity: 0, scale: 0.8 }}
																		animate={{ opacity: 1, scale: 1 }}
																		exit={{ opacity: 0, scale: 0.8 }}
																		transition={{ duration: 0.15 }}
																		style={{
																			display: "flex",
																			alignItems: "center",
																			justifyContent: "center"
																		}}
																	>
																		{isPlaying ? <PauseIcon size={26} /> : <PlayIcon size={26} />}
																	</motion.div>
																</AnimatePresence>
															</motion.button>

															<motion.button
																className="sleek-btn next-btn"
																onClick={(e) => {
																	e.stopPropagation();
																	animateNext();
																}}
																whileHover={{ scale: 1.2 }}
																whileTap={{ scale: 0.9 }}
																transition={{ type: "spring", stiffness: 400, damping: 25 }}
															>
																<div
																	style={{
																		position: "relative",
																		width: 32,
																		height: 16,
																		overflow: "hidden"
																	}}
																>
																	<motion.div
																		animate={nextBack}
																		style={{
																			position: "absolute",
																			inset: 0,
																			display: "flex",
																			alignItems: "center",
																			justifyContent: "center"
																		}}
																	>
																		<SkipForwardIcon size={32} />
																	</motion.div>
																	<motion.div
																		animate={nextFront}
																		style={{
																			position: "absolute",
																			inset: 0,
																			display: "flex",
																			alignItems: "center",
																			justifyContent: "center"
																		}}
																	>
																		<SkipForwardIcon size={32} />
																	</motion.div>
																</div>
															</motion.button>
														</div>

														<div className="volume-slider-container">
															<VolumeLowIcon size={12} style={{ opacity: 0.5 }} />
															<div className="slider-track-premium">
																<input
																	type="range"
																	min="0"
																	max="1"
																	step="0.01"
																	value={displayVolume}
																	onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
																	onPointerDown={(e) => e.stopPropagation()}
																	onClick={(e) => e.stopPropagation()}
																	className="premium-slider"
																/>
																<div
																	className="slider-progress-fill"
																	style={{ width: `${displayVolume * 100}%` }}
																/>
															</div>
															<VolumeHighIcon size={14} style={{ opacity: 0.5 }} />
															<button
																type="button"
																onClick={(e) => {
																	e.stopPropagation();
																	toggleLyrics();
																}}
																style={{
																	background: "rgba(255,255,255,0.15)",
																	border: "1px solid rgba(255,255,255,0.2)",
																	borderRadius: "10px",
																	color: "#fff",
																	padding: "2px 7px",
																	fontSize: "10.5px",
																	fontWeight: 600,
																	cursor: "pointer",
																	marginLeft: "6px",
																	display: "flex",
																	alignItems: "center",
																	gap: "3px"
																}}
																title="Open Synced Lyrics (Nusa)"
															>
																<Music size={11} />
																<span>Lyrics</span>
															</button>
														</div>
													</div>
												</div>
											)}
										</motion.div>
									) : isOpen && yukiMode === "lyrics" ? (
										<motion.div
											key="expanded-lyrics"
											className="expanded-lyrics-container"
											onClick={(e) => e.stopPropagation()}
											initial={{ opacity: 0, scale: 0.98 }}
											animate={{ opacity: 1, scale: 1 }}
											exit={{ opacity: 0, transition: { duration: 0.08 } }}
											transition={{ type: "spring", stiffness: 500, damping: 30 }}
											style={{
												width: "100%",
												height: "100%",
												display: "flex",
												alignItems: "stretch",
												overflow: "hidden",
												backgroundColor: "transparent"
											}}
										>
											<SyncedLyrics
												trackTitle={mediaInfo.title || ""}
												artist={mediaInfo.artist || ""}
												currentTime={(mediaInfo.position_ms ?? 0) / 1000}
												duration={(mediaInfo.duration_ms ?? 0) / 1000}
												positionMs={mediaInfo.position_ms ?? 0}
												positionUpdatedAt={mediaInfo.position_updated_at ?? 0}
												isPlaying={isPlaying}
												onClose={() => {
													viewTransitionLockRef.current = true;
													setIsLyricsPinned(false);
													setIsOpen(true);
													setYukiMode("music");
													setIsHovered(true);
													setIsNotchHovered(true);
													setTimeout(() => {
														viewTransitionLockRef.current = false;
													}, 600);
												}}
												lyricsState={lyricsState}
											/>
										</motion.div>
									) : (
										<StandardNotchView
											activeFocusSession={activeFocusSession}
											activePrayerReminder={activePrayerReminder}
											albumArtKey={albumArtKey}
											albumArtUrl={albumArtUrl}
											batteryLevel={batteryLevel}
											formatTimerTime={formatTimerTime}
											handleClockClick={handleClockClick}
											handleDismissMascot={handleDismissMascot}
											isCharging={isCharging}
											isHovered={isHovered}
											isMascotActiveInNotch={isMascotActiveInNotch}
											isOpen={isOpen}
											isPlaying={isPlaying}
											isTimerFinished={isTimerFinished}
											leftWidgetsRef={leftWidgetsRef}
											lowBatteryThreshold={lowBatteryThreshold}
											lyricsState={lyricsState}
											mascotMood={mascotMood}
											mediaInfo={mediaInfo}
											openNotch={openNotch}
											prayerPreReminderText={prayerPreReminderText}
											prayerSchedule={prayerSchedule}
											renderStatusWidget={renderStatusWidget}
											rightWidgetsRef={rightWidgetsRef}
											setActivePrayerReminder={setActivePrayerReminder}
											setIsLyricsPinned={setIsLyricsPinned}
											setShowWaterReminderPulse={setShowWaterReminderPulse}
											setYukiMode={setYukiMode}
											settingsAlbumArtEnabled={settingsAlbumArtEnabled}
											settingsCompactGlowEnabled={settingsCompactGlowEnabled}
											settingsVisualizerEnabled={settingsVisualizerEnabled}
											showCompactMusicIcons={showCompactMusicIcons}
											showLowBatteryPulse={showLowBatteryPulse}
											showMusicOnStatusHover={showMusicOnStatusHover}
											showPowerPulse={showPowerPulse}
											showUpdatePulse={showUpdatePulse}
											showWaterReminderPulse={showWaterReminderPulse}
											skipPrevious={skipPrevious}
											statusWidgets={statusWidgets}
											time={time}
											timeCenterRef={timeCenterRef}
											timerSeconds={timerSeconds}
											updateAvailable={updateAvailable}
											yukiMode={yukiMode}
										/>
									)}
								</AnimatePresence>

								{/* Wi-Fi networks, opened from the controls panel's Wi-Fi tile */}
								<AnimatePresence initial={false}>
									{isOpen && yukiMode === "wifi" && (
										<motion.div
											key="wifi-view"
											initial={{ opacity: 0 }}
											animate={{ opacity: 1 }}
											exit={{ opacity: 0, filter: "blur(4px)", transition: { duration: 0.1 } }}
											transition={{ type: "spring", stiffness: 400, damping: 30 }}
										>
											<WifiPanel
												enabled={wifiEnabled}
												onToggle={toggleWifi}
												onBack={() => setYukiMode("command-center")}
												onPinChange={setNotchPinned}
											/>
										</motion.div>
									)}
								</AnimatePresence>

								{/* Bluetooth devices, opened from the controls panel's Bluetooth tile */}
								<AnimatePresence initial={false}>
									{isOpen && yukiMode === "bluetooth" && (
										<motion.div
											key="bluetooth-view"
											initial={{ opacity: 0 }}
											animate={{ opacity: 1 }}
											exit={{ opacity: 0, filter: "blur(4px)", transition: { duration: 0.1 } }}
											transition={{ type: "spring", stiffness: 400, damping: 30 }}
										>
											<BluetoothPanel
												enabled={bluetoothEnabled}
												onToggle={toggleBluetooth}
												onBack={() => setYukiMode("command-center")}
												onPinChange={setNotchPinned}
											/>
										</motion.div>
									)}
								</AnimatePresence>

								{/* Command Center Panel */}
								<CommandCenterPanel
									isOpen={isOpen}
									yukiMode={yukiMode}
									setIsOpen={setIsOpen}
									setYukiMode={setYukiMode}
									wifiEnabled={wifiEnabled}
									wifiConnected={wifiConnected}
									wifiStatus={wifiStatus}
									toggleWifi={toggleWifi}
									handleWifiRightClick={handleWifiRightClick}
									bluetoothEnabled={bluetoothEnabled}
									btConnectedNames={btConnectedNames}
									toggleBluetooth={toggleBluetooth}
									handleBluetoothRightClick={handleBluetoothRightClick}
									batterySaverEnabled={batterySaverEnabled}
									openBatterySaverSettings={openBatterySaverSettings}
									displayVolume={displayVolume}
									handleVolumeChange={handleVolumeChange}
									currentBrightness={currentBrightness}
									handleBrightnessChange={handleBrightnessChange}
									openNotch={openNotch}
									openSettingsWindow={openSettingsWindow}
									openSystemTray={openSystemTray}
								/>

								{/* Announcement Card */}
								<AnimatePresence>
									{yukiMode === "announcement" && announcement && !announcementDismissed && (
										<motion.div
											className={`announcement-content severity-${announcement.severity}`}
											onClick={(e) => e.stopPropagation()}
											initial={{ opacity: 0 }}
											animate={{ opacity: 1 }}
											exit={{
												opacity: 0,
												filter: "blur(4px)",
												transition: { duration: 0.1 }
											}}
											transition={{ type: "spring", stiffness: 400, damping: 30 }}
										>
											<div className="announcement-header">
												<div className="announcement-heading">
													<Megaphone size={14} className="announcement-icon" />
													<span className="announcement-title">{announcement.title}</span>
												</div>
												<button
													className="announcement-close"
													onClick={dismissAnnouncement}
													title="Dismiss"
												>
													<X size={13} strokeWidth={2.2} />
												</button>
											</div>
											{announcement.body && (
												<p className="announcement-body">{announcement.body}</p>
											)}
											{announcement.url && (
												<button
													className="announcement-link"
													onClick={() => openUrl(announcement.url!)}
												>
													Learn more
												</button>
											)}
										</motion.div>
									)}
								</AnimatePresence>

								<CalendarTimerPanel
									isOpen={isOpen}
									settingsCalendarEnabled={settingsCalendarEnabled}
									isCalendarMode={isCalendarMode}
									selectedCalendarDate={selectedCalendarDate}
									setSelectedCalendarDate={setSelectedCalendarDate}
									datesWithTasks={datesWithTasks}
									setDatesWithTasks={setDatesWithTasks}
									calendarViewDate={calendarViewDate}
									setCalendarViewDate={setCalendarViewDate}
									activeTimerTab={activeTimerTab}
									setActiveTimerTab={setActiveTimerTab}
									isEditingTimer={isEditingTimer}
									timerEditDigits={timerEditDigits}
									setTimerEditDigits={setTimerEditDigits}
									timerEditValid={timerEditValid}
									timerInputRef={timerInputRef}
									minuteDigitItems={minuteDigitItems}
									secondDigitItems={secondDigitItems}
									clockCompact={clockCompact}
									isTimerRunning={isTimerRunning}
									isTimerFinished={isTimerFinished}
									isStopwatchRunning={isStopwatchRunning}
									timerState={timerState}
									primaryTimerLabel={primaryTimerLabel}
									timerEndTime={timerEndTime}
									timerSeconds={timerSeconds}
									stopwatchSeconds={stopwatchSeconds}
									lastDurationSeconds={lastDurationSeconds}
									beginTimerEdit={beginTimerEdit}
									commitTimerEdit={commitTimerEdit}
									handlePrimaryTimerAction={handlePrimaryTimerAction}
									resetTimer={resetTimer}
									resetStopwatch={resetStopwatch}
									startTimer={startTimer}
									toggleStopwatch={toggleStopwatch}
									formatStopwatchTime={formatStopwatchTime}
								/>

								{shelfNotice && <div className="shelf-notice">{shelfNotice}</div>}

								{/* Shelf Panel */}
								<AnimatePresence initial={false}>
									{isOpen && yukiMode === "shelf" && (
										<motion.div
											key="notch-shelf-panel"
											className="nusa-panel-container shelf-content-v4"
											onClick={(e) => e.stopPropagation()}
											initial={{ opacity: 0, scale: 0.98 }}
											animate={{ opacity: 1, scale: 1 }}
											exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
											transition={{ type: "spring", stiffness: 450, damping: 30 }}
											style={{
												position: "absolute",
												top: 36,
												left: 0,
												width: "100%",
												height: "calc(100% - 36px)",
												boxSizing: "border-box",
												overflow: "hidden"
											}}
										>
											<ShelfPanel
												items={shelfItems}
												onRemoveItem={removeShelfItem}
												onClearAll={clearAllShelfItems}
												onClearCollapse={clearShelfCollapse}
												onReleaseHover={releaseNotchHover}
												onSelfDragChange={(dragging) => {
													shelfSelfDragRef.current = dragging;
												}}
												onLayoutChange={setShelfLayoutInfo}
											/>
										</motion.div>
									)}
								</AnimatePresence>

								{/* Converter / Doc Tools Panel */}
								<AnimatePresence initial={false}>
									{isOpen && yukiMode === "converter" && (
										<motion.div
											key="notch-converter-panel"
											className="nusa-panel-container converter-panel-content-v4"
											onClick={(e) => e.stopPropagation()}
											initial={{ opacity: 0, scale: 0.98 }}
											animate={{ opacity: 1, scale: 1 }}
											exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
											transition={{ type: "spring", stiffness: 450, damping: 30 }}
											style={{
												position: "absolute",
												top: 36,
												left: 0,
												width: "100%",
												height: "calc(100% - 36px)",
												boxSizing: "border-box",
												overflow: "hidden"
											}}
										>
											<FileConverter
												initialPath={converterSelectedFile}
												onClearSelectedFile={() => {
													setConverterSelectedFile(null);
													setConverterHasFile(false);
													setConverterIsDone(false);
												}}
												onSelectedChange={setConverterHasFile}
												onConvertedChange={setConverterIsDone}
												onSubTabChange={setConverterSubTab}
												onHasResultChange={setAcademicHasResult}
												onClose={() => {
													setConverterSelectedFile(null);
													setConverterHasFile(false);
													setConverterIsDone(false);
													setIsOpen(false);
													setYukiMode(restingModeRef.current);
												}}
											/>
										</motion.div>
									)}
								</AnimatePresence>

								{/* Nusa Water Reminder Panel */}
								<AnimatePresence initial={false}>
									{isOpen && yukiMode === "water" && (
										<motion.div
											key="nusa-water"
											className="nusa-panel-container"
											onClick={(e) => e.stopPropagation()}
											initial={{ opacity: 0, scale: 0.98 }}
											animate={{ opacity: 1, scale: 1 }}
											exit={{ opacity: 0, scale: 0.98 }}
											transition={{ type: "spring", stiffness: 450, damping: 30 }}
										>
											<WaterReminder
												onClose={() => {
													setIsOpen(false);
													setYukiMode(restingModeRef.current);
												}}
											/>
										</motion.div>
									)}
								</AnimatePresence>

								{/* Nusa Todo Checklist Panel */}
								<AnimatePresence initial={false}>
									{isOpen && yukiMode === "todo" && (
										<motion.div
											key="nusa-todo"
											className="nusa-panel-container"
											onClick={(e) => e.stopPropagation()}
											initial={{ opacity: 0, scale: 0.98 }}
											animate={{ opacity: 1, scale: 1 }}
											exit={{ opacity: 0, scale: 0.98 }}
											transition={{ type: "spring", stiffness: 450, damping: 30 }}
										>
											<TodoChecklist
												onClose={() => {
													setIsOpen(false);
													setYukiMode(restingModeRef.current);
												}}
												onCountChange={setTodoTasksCount}
												onAddingChange={setTodoIsAdding}
											/>
										</motion.div>
									)}
								</AnimatePresence>

								{/* Nusa Task & Deadline Tracker Panel */}
								<AnimatePresence initial={false}>
									{isOpen && yukiMode === "tracker" && (
										<motion.div
											key="nusa-tracker"
											className="nusa-panel-container"
											onClick={(e) => e.stopPropagation()}
											initial={{ opacity: 0, scale: 0.98 }}
											animate={{ opacity: 1, scale: 1 }}
											exit={{ opacity: 0, scale: 0.98 }}
											transition={{ type: "spring", stiffness: 450, damping: 30 }}
										>
											<TaskTracker
												onClose={() => {
													setIsOpen(false);
													setYukiMode(restingModeRef.current);
												}}
												onAddingChange={setTrackerIsAdding}
											/>
										</motion.div>
									)}
								</AnimatePresence>

								{/* Prayer & Sky Real-Time Panel */}
								<AnimatePresence initial={false}>
									{isOpen && yukiMode === "prayer" && (
										<motion.div
											key="yuki-prayer-panel"
											className="nusa-panel-container"
											onClick={(e) => e.stopPropagation()}
											initial={{ opacity: 0, scale: 0.98 }}
											animate={{ opacity: 1, scale: 1 }}
											exit={{ opacity: 0, scale: 0.98 }}
											transition={{ type: "spring", stiffness: 450, damping: 30 }}
											style={{ width: "100%", padding: "6px 8px" }}
										>
											<PrayerSkyBanner />
										</motion.div>
									)}
								</AnimatePresence>
							</motion.div>
						)}
					</AnimatePresence>
				</motion.div>
				<NotchBubbles
					showShelfBubble={showShelfBubble}
					shelfBubbleRef={shelfBubbleRef}
					shelfItems={shelfItems}
					shelfMarginRight={shelfMarginRight}
					showBatteryBubble={showBatteryBubble}
					batteryBubbleRef={batteryBubbleRef}
					batterySide={batterySide}
					batteryDetails={batteryDetails}
					batteryLevel={batteryLevel}
					isCharging={isCharging}
					batterySaverEnabled={batterySaverEnabled}
					lowBatteryThreshold={lowBatteryThreshold}
					batteryMargin={batteryMargin}
					isBatteryExpanded={isBatteryExpanded}
					showMusicBubble={showMusicBubble}
					musicBubbleRef={musicBubbleRef}
					mediaInfo={mediaInfo}
					albumArtUrl={albumArtUrl}
					settingsAlbumArtEnabled={settingsAlbumArtEnabled}
					dynamicNotchHalf={dynamicNotchHalf}
					showUrgentBubble={showUrgentBubble}
					urgentBubbleRef={urgentBubbleRef}
					urgentTasks={urgentTasks}
					urgentMarginLeft={urgentMarginLeft}
					isHovered={isHovered}
					setIsHovered={setIsHovered}
					openNotch={openNotch}
					reportNotchRect={reportNotchRect}
					refreshBatteryDetails={refreshBatteryDetails}
					openBatterySaverSettings={openBatterySaverSettings}
				/>
			</div>

			{/* Break-Synced Water Reminder Modal */}
			{showWaterBreakModal && (
				<div
					style={{
						position: "fixed",
						top: "50px",
						left: "50%",
						transform: "translateX(-50%)",
						zIndex: 99999,
						width: "360px",
						maxWidth: "90vw"
					}}
				>
					<WaterBreakCard onDismiss={() => setShowWaterBreakModal(false)} />
				</div>
			)}
		</div>
	);
}

export default App;
