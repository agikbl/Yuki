import { invoke } from "@tauri-apps/api/core";
import { calculatePrayerTimes, getPrayerConfigFromStorage } from "./prayerService";

export interface ActiveFocusSession {
	taskId: string | number;
	taskTitle: string;
	durationMins: number;
	remainingSeconds: number;
	isRunning: boolean;
	isBreak: boolean;
	keepAwake: boolean;
	startTime: number;
}

export interface PrayerAwareSuggestion {
	nextPrayerName: string;
	minutesToPrayer: number;
	suggestedDurationMins: number;
	message: string;
}

const STORAGE_KEY = "yuki_active_focus_session";

export function getActiveFocusSession(): ActiveFocusSession | null {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return null;
		return JSON.parse(raw);
	} catch {
		return null;
	}
}

export function saveActiveFocusSession(session: ActiveFocusSession | null) {
	if (session) {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
	} else {
		localStorage.removeItem(STORAGE_KEY);
	}
	window.dispatchEvent(new CustomEvent("yuki-focus-session-updated", { detail: session }));
}

/**
 * Check if prayer time is approaching during intended Pomodoro duration.
 * Example: if 18 mins to Maghrib and user asks for 25 mins, suggest 15 mins (finishing 3 mins before prayer).
 */
export function getPrayerAwareSuggestion(intendedMins: number): PrayerAwareSuggestion | null {
	try {
		const cfg = getPrayerConfigFromStorage();
		const schedule = calculatePrayerTimes(new Date(), cfg);
		const next = schedule.nextPrayer;

		if (next && next.minutesRemaining > 5 && next.minutesRemaining < intendedMins + 3) {
			const suggested = Math.max(5, next.minutesRemaining - 3);
			return {
				nextPrayerName: next.name,
				minutesToPrayer: next.minutesRemaining,
				suggestedDurationMins: suggested,
				message: `Waktu ${next.name} tiba dalam ${next.minutesRemaining} menit. Sesuaikan durasi fokus menjadi ${suggested} menit agar selesai 3 menit sebelum shalat.`
			};
		}
	} catch (e) {
		console.warn("Prayer aware calculation failed:", e);
	}
	return null;
}

class FocusEngineWorker {
	private timer: any = null;

	public init() {
		if (this.timer) return;
		this.timer = setInterval(() => {
			this.tick();
		}, 1000);
	}

	public startFocus(
		taskId: string | number,
		taskTitle: string,
		durationMins: number,
		keepAwake = true
	) {
		const session: ActiveFocusSession = {
			taskId,
			taskTitle,
			durationMins,
			remainingSeconds: durationMins * 60,
			isRunning: true,
			isBreak: false,
			keepAwake,
			startTime: Date.now()
		};

		if (keepAwake) {
			invoke("set_keep_screen_awake", { awake: true }).catch(() => {});
		}

		saveActiveFocusSession(session);
	}

	public togglePlayPause() {
		const session = getActiveFocusSession();
		if (!session) return;
		session.isRunning = !session.isRunning;
		saveActiveFocusSession(session);
	}

	public stopFocus() {
		const session = getActiveFocusSession();
		if (session?.keepAwake) {
			invoke("set_keep_screen_awake", { awake: false }).catch(() => {});
		}
		saveActiveFocusSession(null);
	}

	private tick() {
		const session = getActiveFocusSession();
		if (!session || !session.isRunning) return;

		if (session.remainingSeconds > 0) {
			session.remainingSeconds -= 1;
			saveActiveFocusSession(session);
		} else {
			// Sesi selesai!
			if (!session.isBreak) {
				// Selesai sesi fokus, transisi ke Break 5 menit
				session.isBreak = true;
				session.remainingSeconds = 5 * 60;
				saveActiveFocusSession(session);

				// Reset screen awake saat istirahat
				invoke("set_keep_screen_awake", { awake: false }).catch(() => {});

				// Trigger Break-Synced Water Reminder
				window.dispatchEvent(new CustomEvent("yuki-focus-break-started", { detail: session }));
			} else {
				// Break selesai
				this.stopFocus();
			}
		}
	}
}

export const focusEngine = new FocusEngineWorker();
