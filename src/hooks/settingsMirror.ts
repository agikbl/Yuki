import { invoke } from "@tauri-apps/api/core";

/**
 * Run once at webview startup to migrate localStorage keys from bloom-* / nusa_*
 * to yuki-*. Copies values, then cleans up legacy keys so local mirror stays
 * synchronized without user data loss.
 */
export function migrateLocalStorageKeys(): void {
	try {
		const keys = Object.keys(localStorage);
		for (const key of keys) {
			if (key.startsWith("bloom-")) {
				const yukiKey = "yuki-" + key.slice(6);
				const val = localStorage.getItem(key);
				if (val !== null) {
					if (localStorage.getItem(yukiKey) === null) {
						localStorage.setItem(yukiKey, val);
					}
					localStorage.removeItem(key);
				}
			} else if (key.startsWith("nusa_")) {
				const yukiKey = "yuki_" + key.slice(5);
				const val = localStorage.getItem(key);
				if (val !== null) {
					if (localStorage.getItem(yukiKey) === null) {
						localStorage.setItem(yukiKey, val);
					}
					localStorage.removeItem(key);
				}
			}
		}
	} catch (e) {
		console.warn("Failed to migrate localStorage keys:", e);
	}
}

// Run migration immediately upon module evaluation before any component initializers read localStorage
migrateLocalStorageKeys();

// Keys that live only in localStorage by design and never in settings.json.
const LOCAL_ONLY_KEYS = new Set([
	"yuki-first-run",
	"yuki-app-version",
	"yuki-timer-last-duration",
	"yuki-announcement-cache",
	"yuki-announcement-cache-at",
	// Notch shelf contents; persisted only when yuki-shelf-persist is on.
	"yuki-shelf-items",
	"yuki-visualizer-enabled",
	// Productivity feature local keys
	"yuki_academic_tasks",
	"yuki_todo_tasks",
	"yuki_water_date",
	"yuki_water_ml",
	"yuki_water_interval",
	"yuki_water_enabled",
	"yuki_water_last_remind",
	// Legacy names
	"bloom-first-run",
	"bloom-app-version",
	"bloom-timer-last-duration",
	"bloom-announcement-cache",
	"bloom-announcement-cache-at",
	"bloom-shelf-items",
	"bloom-visualizer-enabled"
]);

// What this window's first render saw: useState initializers read localStorage.
const mirroredAtStartup = Object.keys(localStorage).filter(
	(key) => key.startsWith("yuki-") || key.startsWith("bloom-")
);

/**
 * localStorage mirrors settings.json so windows can paint before settings
 * load. A key that settings.json no longer has (edited while Yuki was closed,
 * or dropped by an import) would otherwise keep coming back from the mirror.
 * If this window started from such a stale value, the stale keys are removed
 * and the window reloads once, so it starts from the defaults. Resolves to
 * true when a reload was triggered.
 */
export async function reloadIfMirrorWasStale(settings: Record<string, unknown> | null | undefined) {
	const fileKeys = new Set(
		Object.keys(settings ?? {}).map((key) =>
			key.startsWith("bloom-") ? "yuki-" + key.slice(6) : key
		)
	);
	const stale = mirroredAtStartup.filter((key) => {
		const normalized = key.startsWith("bloom-") ? "yuki-" + key.slice(6) : key;
		return (
			!fileKeys.has(normalized) && !LOCAL_ONLY_KEYS.has(key) && !LOCAL_ONLY_KEYS.has(normalized)
		);
	});
	if (stale.length === 0) return false;
	// A missing or unreadable settings.json also loads as {}. Then localStorage
	// is still the only copy, so keep it.
	if (
		fileKeys.size === 0 &&
		!(await invoke<boolean>("settings_file_readable").catch(() => false))
	) {
		return false;
	}
	stale.forEach((key) => localStorage.removeItem(key));
	location.reload();
	return true;
}
