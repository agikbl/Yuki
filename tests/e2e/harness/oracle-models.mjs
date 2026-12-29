/**
 * Authoritative mathematical and logical reference models
 * derived directly from PROJECT.md and ORIGINAL_REQUEST.md.
 */

export const NOTCH_SPECS = {
	REST_HEIGHT: 36,
	PET_HEIGHT: 34,
	STATUS_BASE_WIDTH: 140,
	STATUS_EXPANDED_MASCOT_WIDTH: 204,
	CLOCK_24H_TRIM: 16,
	CALENDAR_WIDTH: 480,
	CALENDAR_HEIGHT_5_ROWS: 273,
	CALENDAR_HEIGHT_6_ROWS: 305,
	MASCOT_SVG_WIDTH: 76,
	MASCOT_SVG_HEIGHT: 24,
	MASCOT_LEFT_EYE: { x: 17, y: 4.5, width: 14, height: 16, rx: 7 },
	MASCOT_RIGHT_EYE: { x: 45, y: 4.5, width: 14, height: 16, rx: 7 },
	MIN_IDLE_INTERVAL_MS: 5 * 60 * 1000, // 5 minutes
	MAX_IDLE_INTERVAL_MS: 60 * 60 * 1000 // 60 minutes
};

export const URGENT_BUBBLE_SPECS = {
	BG_COLOR: "#000000",
	TEXT_COLOR: "#ffffff",
	DOT_COLOR: "#ef4444",
	DOT_SIZE_PX: 7,
	MARGIN_GAP_PX: 8
};

/**
 * Calculates dynamic notch width based on mode and active sub-elements.
 */
export function calculateDynamicNotchWidth({
	bloomMode = "status",
	isHovered = false,
	timeFormat24h = false,
	mascotEyeActive = false,
	totalWidgets = 0
}) {
	const clock24hTrim = timeFormat24h ? NOTCH_SPECS.CLOCK_24H_TRIM : 0;

	if (bloomMode === "pet") {
		return 150;
	}

	if (bloomMode === "calendar") {
		return NOTCH_SPECS.CALENDAR_WIDTH;
	}

	if (bloomMode === "status") {
		if (mascotEyeActive) {
			// Expanded notch for side-by-side Mascot Eye (76px) + Clock (~65px)
			return NOTCH_SPECS.STATUS_EXPANDED_MASCOT_WIDTH - clock24hTrim;
		}
		if (isHovered && totalWidgets > 0) {
			return Math.min(200 + totalWidgets * 50, 380) - clock24hTrim;
		}
		return NOTCH_SPECS.STATUS_BASE_WIDTH - clock24hTrim;
	}

	return NOTCH_SPECS.STATUS_BASE_WIDTH - clock24hTrim;
}

/**
 * Calculates dynamic notch height based on panel mode and calendar rows.
 */
export function calculateDynamicNotchHeight({ bloomMode = "status", calendarMonthRows = 5 }) {
	if (bloomMode === "pet") return NOTCH_SPECS.PET_HEIGHT;
	if (bloomMode === "calendar") {
		return calendarMonthRows >= 6
			? NOTCH_SPECS.CALENDAR_HEIGHT_6_ROWS
			: NOTCH_SPECS.CALENDAR_HEIGHT_5_ROWS;
	}
	return NOTCH_SPECS.REST_HEIGHT;
}

/**
 * Evaluates context-aware mascot trigger state.
 */
export function evaluateMascotContext({
	mediaInfo = { has_media: false, is_playing: false, title: "" },
	isLyricsPinned = false,
	isTimerRunning = false,
	timerSeconds = 0,
	hasPendingUrgentTasks = false,
	autonomousIdleTriggered = false
}) {
	// Music without lyrics takes precedence for singing mood
	if (mediaInfo.has_media && mediaInfo.is_playing && !isLyricsPinned) {
		return {
			active: true,
			mood: "singing",
			reason: "music_playback_without_lyrics"
		};
	}

	// Active study/focus context ("nugas" with Pomodoro running)
	if (isTimerRunning && timerSeconds > 0) {
		return {
			active: true,
			mood: "focus",
			reason: "study_focus_pomodoro"
		};
	}

	// Autonomous idle interval trigger
	if (autonomousIdleTriggered) {
		return {
			active: true,
			mood: "happy",
			reason: "autonomous_idle_interval"
		};
	}

	return {
		active: false,
		mood: "normal",
		reason: "none"
	};
}

/**
 * Derives urgent task bubble display properties.
 */
export function formatUrgentBubble(academicTasks = []) {
	const pendingUrgent = academicTasks.filter((t) => !t.completed && t.urgency === "urgent");

	if (pendingUrgent.length === 0) {
		return {
			visible: false,
			text: "",
			count: 0
		};
	}

	if (pendingUrgent.length === 1) {
		return {
			visible: true,
			text: `🔴 ${pendingUrgent[0].title}`,
			count: 1
		};
	}

	return {
		visible: true,
		text: `🔴 ${pendingUrgent.length} tugas`,
		count: pendingUrgent.length
	};
}

/**
 * Calculates aggregated Win32 hit-test bounding box across all active notch elements.
 */
export function calculateWin32HitTestRect(elements = []) {
	const validRects = elements
		.filter(Boolean)
		.map((el) =>
			typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : el
		);

	if (validRects.length === 0) {
		return { x: 0, y: 0, width: 0, height: 0 };
	}

	const left = Math.min(...validRects.map((r) => r.left));
	const top = Math.min(...validRects.map((r) => r.top));
	const right = Math.max(...validRects.map((r) => r.right));
	const bottom = Math.max(...validRects.map((r) => r.bottom));

	return {
		x: Math.round(left),
		y: Math.round(top),
		width: Math.round(right - left),
		height: Math.round(bottom - top)
	};
}

/**
 * Helper to get local date ISO string YYYY-MM-DD.
 */
export function getLocalDateString(d = new Date()) {
	const year = d.getFullYear();
	const month = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

/**
 * Computes calendar month properties.
 */
export function getCalendarMonthData(year, monthIndex) {
	const firstDay = new Date(year, monthIndex, 1).getDay();
	const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
	const totalRows = Math.ceil((firstDay + daysInMonth) / 7);
	return { firstDay, daysInMonth, totalRows };
}

/**
 * Migrates due scheduled tasks to the active daily to-do checklist.
 */
export function migrateScheduledTasks(scheduledTasks = [], dailyTasks = [], todayStr) {
	const remainingScheduled = [];
	const activatedTasks = [];

	for (const task of scheduledTasks) {
		if (task.date <= todayStr && !task.completed) {
			activatedTasks.push({
				id: Date.now() + Math.floor(Math.random() * 10000),
				text: task.text,
				completed: false
			});
		} else {
			remainingScheduled.push(task);
		}
	}

	return {
		updatedScheduled: remainingScheduled,
		updatedDaily: [...dailyTasks, ...activatedTasks],
		activatedCount: activatedTasks.length
	};
}

export const COMPANION_NOTCH_SPECS = {
	BORDER: "1.5px solid var(--bloom-accent, #007aff)",
	BOX_SHADOW: "0 0 10px var(--bloom-accent-soft, rgba(0, 122, 255, 0.2))",
	BOX_SHADOW_HOVER: "0 0 14px var(--bloom-accent-soft, rgba(0, 122, 255, 0.35))",
	BG_COLOR: "#000000",
	BORDER_RADIUS: "9999px",
	SHELF_MARGIN_CLEARANCE_PX: 88,
	STANDARD_MARGIN_CLEARANCE_PX: 8,
	MUSIC_ANIMATION_INTERVAL_MS: 60000
};

export const TEXT_COLOR_KEYS = {
	NOTCH: "bloom-notch-text-color",
	BATTERY: "bloom-battery-text-color",
	SHELF: "bloom-shelf-text-color",
	URGENCY: "bloom-urgency-text-color"
};

export const TEXT_COLOR_CSS_VARS = {
	NOTCH: "--yuki-notch-text-color",
	BATTERY: "--yuki-battery-text-color",
	SHELF: "--yuki-shelf-text-color",
	URGENCY: "--yuki-urgency-text-color"
};

export function calculateCompanionClearance(dynamicNotchHalf, isConfig3) {
	return isConfig3
		? dynamicNotchHalf + COMPANION_NOTCH_SPECS.SHELF_MARGIN_CLEARANCE_PX
		: dynamicNotchHalf + COMPANION_NOTCH_SPECS.STANDARD_MARGIN_CLEARANCE_PX;
}
