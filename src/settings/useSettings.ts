import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen, emit } from "@tauri-apps/api/event";
import { enable, disable, isEnabled } from "@tauri-apps/plugin-autostart";
import { getVersion } from "@tauri-apps/api/app";
import type { UpdateCheckResult } from "../updater";
import { useSettingsSync } from "../hooks/useSettingsSync";
import { reloadIfMirrorWasStale } from "../hooks/settingsMirror";
import { hexToHsl, applyMascotEyeColor } from "../theme";
import {
	addCustomFolder,
	removeCustomFolder,
	toggleEnabledFolder,
	toggleHiddenDrive,
	DEFAULT_ENABLED_FOLDERS
} from "../dockExtras";
import type { WidgetConfig } from "./types";

function readBool(val: string | null): boolean {
	return val === "true";
}

export function useSettings() {
	const [saveError, setSaveError] = useState(
		() => sessionStorage.getItem("yuki-settings-save-error") !== null
	);
	const saveQueue = useRef<Promise<void>>(Promise.resolve());
	const saveFailed = useRef(false);
	const [autostart, setAutostart] = useState(false);
	const [weatherEnabled, setWeatherEnabled] = useState(true);
	const [calendarEnabled, setCalendarEnabled] = useState(true);
	const [timerSoundEnabled, setTimerSoundEnabled] = useState(
		() => localStorage.getItem("yuki-timer-sound-enabled") !== "false"
	);
	const [musicModeEnabled, setMusicModeEnabled] = useState(true);
	const [notchRememberPanel, setNotchRememberPanel] = useState(
		() =>
			(localStorage.getItem("yuki-notch-remember-panel") ??
				localStorage.getItem("yuki-notch-click-to-open")) !== "false"
	);
	const [notchDefaultPanel, setNotchDefaultPanel] = useState<"calendar" | "command-center">(() =>
		localStorage.getItem("yuki-notch-default-panel") === "command-center"
			? "command-center"
			: "calendar"
	);
	const [musicCompactNotch, setMusicCompactNotch] = useState(true);
	const [shelfPersist, setShelfPersist] = useState(
		() => localStorage.getItem("yuki-shelf-persist") === "true"
	);
	const [volumeOverlayEnabled, setVolumeOverlayEnabled] = useState(true);
	const [volumeEdgeEnabled, setVolumeEdgeEnabled] = useState(
		() => localStorage.getItem("yuki-volume-edge-enabled") !== "false"
	);
	const [brightnessOverlayEnabled, setBrightnessOverlayEnabled] = useState(
		() => localStorage.getItem("yuki-brightness-overlay-enabled") !== "false"
	);
	const [brightnessEdgeEnabled, setBrightnessEdgeEnabled] = useState(
		() => localStorage.getItem("yuki-brightness-edge-enabled") !== "false"
	);
	const [mediaAmbienceEnabled, setMediaAmbienceEnabled] = useState(true);
	const [mediaCompactGlowEnabled, setMediaCompactGlowEnabled] = useState(true);
	const [mediaAlbumArtEnabled, setMediaAlbumArtEnabled] = useState(true);
	const [mediaVisualizerEnabled, setMediaVisualizerEnabled] = useState(true);
	const [mediaLayout, setMediaLayout] = useState<"classic" | "compact">(
		() => (localStorage.getItem("yuki-media-layout") as "classic" | "compact") || "classic"
	);
	const [cornersEnabled, setCornersEnabled] = useState(
		() => localStorage.getItem("yuki-corners-enabled") === "true"
	);
	const [showUpdateIndicator, setShowUpdateIndicator] = useState(
		() => localStorage.getItem("yuki-show-update-indicator") !== "false"
	);
	const [lyricsRomaji, setLyricsRomaji] = useState(
		() => localStorage.getItem("yuki-lyrics-romaji") !== "false"
	);
	const [timeFormat24h, setTimeFormat24h] = useState(
		() => localStorage.getItem("yuki-time-format-24h") === "true"
	);
	const [tempUnitFahrenheit, setTempUnitFahrenheit] = useState(false);
	const [cityName, setCityName] = useState("");
	const [citySearchResults, setCitySearchResults] = useState<
		Array<{ name: string; country: string; latitude: number; longitude: number }>
	>([]);
	const [showCityDropdown, setShowCityDropdown] = useState(false);
	const [statusWidgets, setStatusWidgets] = useState<WidgetConfig>({
		left: ["weather"],
		right: ["battery"]
	});
	const [dockEnabled, setDockEnabled] = useState(true);
	const [dockPreviewEnabled, setDockPreviewEnabled] = useState(true);
	const [dockIconOnly, setDockIconOnly] = useState(
		() => localStorage.getItem("yuki-dock-icon-only") === "true"
	);
	const [dockSeparatorEnabled, setDockSeparatorEnabled] = useState(
		() => localStorage.getItem("yuki-dock-separator-enabled") !== "false"
	);
	const [startIcon, setStartIcon] = useState(
		() => localStorage.getItem("yuki-start-icon") || "default"
	);
	const [startMenuGreeting, setStartMenuGreeting] = useState(
		() => localStorage.getItem("yuki-startmenu-greeting") || "Hey There!!"
	);
	const [dockAdaptive, setDockAdaptive] = useState(
		() => localStorage.getItem("yuki-dock-adaptive") === "true"
	);
	const [dockWinNumberEnabled, setDockWinNumberEnabled] = useState(
		() => localStorage.getItem("yuki-dock-win-number-enabled") !== "false"
	);
	const [dockExtrasPosition, setDockExtrasPosition] = useState(
		() => localStorage.getItem("yuki-dock-extras-position") || "off"
	);
	const [dockExtrasDrives, setDockExtrasDrives] = useState(
		() => localStorage.getItem("yuki-dock-extras-drives") !== "false"
	);
	const [dockExtrasHiddenDrives, setDockExtrasHiddenDrives] = useState(
		() => localStorage.getItem("yuki-dock-extras-hidden-drives") || ""
	);
	const [dockExtrasRecycleBin, setDockExtrasRecycleBin] = useState(
		() => localStorage.getItem("yuki-dock-extras-recycle-bin") !== "false"
	);
	// Off unless turned on, so existing docks don't change.
	const [dockTaskView, setDockTaskView] = useState(
		() => localStorage.getItem("yuki-dock-task-view") === "true"
	);
	const [dockExtrasFolders, setDockExtrasFolders] = useState(
		() => localStorage.getItem("yuki-dock-extras-folders") ?? DEFAULT_ENABLED_FOLDERS
	);
	const [dockExtrasCustomFolders, setDockExtrasCustomFolders] = useState(
		() => localStorage.getItem("yuki-dock-extras-custom-folders") || "[]"
	);
	const [dockMode, setDockMode] = useState(() => {
		// "smart" is the fresh-install default — keep in step with App.tsx,
		// Dock.tsx, and the backend fallback in commands.rs.
		const raw = localStorage.getItem("yuki-dock-mode") || "smart";
		return raw === "auto-hide" ? "smart" : raw;
	});
	const [dockEdgeDelay, setDockEdgeDelay] = useState(() => {
		const val = localStorage.getItem("yuki-dock-edge-delay");
		return val !== null ? parseInt(val) : 200;
	});
	const [notchMode, setNotchMode] = useState("fixed");
	const [notchEdgeDelay, setNotchEdgeDelay] = useState(() => {
		const val = localStorage.getItem("yuki-notch-edge-delay");
		return val !== null ? parseInt(val) : 200;
	});
	const [lowBatteryThreshold, setLowBatteryThreshold] = useState(20);
	const [updateStatus, setUpdateStatus] = useState<
		"idle" | "checking" | "available" | "uptodate" | "error" | "downloading" | "installing"
	>("idle");
	const [updateVersion, setUpdateVersion] = useState("");
	const [appVersion, setAppVersion] = useState("");
	const [autoUpdate, setAutoUpdate] = useState(
		() => localStorage.getItem("yuki-auto-update") === "true"
	);
	const [scale, setScale] = useState(() => parseFloat(localStorage.getItem("yuki-scale") || "1.0"));
	const [themeMode, setThemeMode] = useState(
		() => localStorage.getItem("yuki-theme-mode") || "dark"
	);
	const [themeColor, setThemeColor] = useState(
		() => localStorage.getItem("yuki-theme-color") || "#007aff"
	);
	const [themeOpacity, setThemeOpacity] = useState(() => {
		const val = localStorage.getItem("yuki-theme-opacity");
		return val !== null ? parseFloat(val) : 0.8;
	});
	const [themeSaturation, setThemeSaturation] = useState(() => {
		const val = localStorage.getItem("yuki-theme-saturation");
		return val !== null ? parseFloat(val) : 0.5;
	});
	const [themeBrightness, setThemeBrightness] = useState(() => {
		const val = localStorage.getItem("yuki-theme-brightness");
		return val !== null ? parseFloat(val) : 0.15;
	});
	const [mascotEyeColorMode, setMascotEyeColorMode] = useState(
		() => localStorage.getItem("yuki-mascot-eye-color-mode") || "blue"
	);
	const [mascotEyeCustomColor, setMascotEyeCustomColor] = useState(
		() => localStorage.getItem("yuki-mascot-eye-custom-color") || "#00E5FF"
	);
	const [notchTextColor, setNotchTextColor] = useState(
		() => localStorage.getItem("yuki-notch-text-color") || ""
	);
	const [batteryTextColor, setBatteryTextColor] = useState(
		() => localStorage.getItem("yuki-battery-text-color") || ""
	);
	const [shelfTextColor, setShelfTextColor] = useState(
		() => localStorage.getItem("yuki-shelf-text-color") || ""
	);
	const [urgencyTextColor, setUrgencyTextColor] = useState(
		() => localStorage.getItem("yuki-urgency-text-color") || ""
	);
	const [lyricsTextColor, setLyricsTextColor] = useState(
		() => localStorage.getItem("yuki-lyrics-text-color") || ""
	);
	const [exportStatus, setExportStatus] = useState<"idle" | "exporting" | "success" | "error">(
		"idle"
	);
	const [importStatus, setImportStatus] = useState<"idle" | "importing" | "success" | "error">(
		"idle"
	);

	// ── Load all settings from backend + localStorage ──
	const loadAllSettings = useCallback(async () => {
		try {
			const settings: Record<string, string> = await invoke("load_settings");
			if (await reloadIfMirrorWasStale(settings)) return;
			const getVal = (key: string) => {
				const val = settings[key];
				if (val !== undefined && val !== null) return String(val);
				return localStorage.getItem(key);
			};

			const apply = <T>(
				val: string | null,
				setter: (v: T) => void,
				transform: (v: string) => T
			) => {
				if (val !== null) setter(transform(val));
			};

			apply(getVal("yuki-weather-enabled"), setWeatherEnabled, readBool);
			apply(getVal("yuki-calendar-enabled"), setCalendarEnabled, readBool);
			apply(getVal("yuki-timer-sound-enabled"), setTimerSoundEnabled, readBool);
			apply(getVal("yuki-music-mode-enabled"), setMusicModeEnabled, readBool);
			apply(
				getVal("yuki-notch-remember-panel") ?? getVal("yuki-notch-click-to-open"),
				setNotchRememberPanel,
				readBool
			);
			apply(getVal("yuki-notch-default-panel"), setNotchDefaultPanel, (v) =>
				v === "command-center" ? "command-center" : "calendar"
			);
			apply(getVal("yuki-music-compact-notch"), setMusicCompactNotch, readBool);
			apply(getVal("yuki-shelf-persist"), setShelfPersist, readBool);
			apply(getVal("yuki-volume-overlay-enabled"), setVolumeOverlayEnabled, readBool);
			apply(getVal("yuki-brightness-overlay-enabled"), setBrightnessOverlayEnabled, readBool);
			apply(getVal("yuki-media-ambience-enabled"), setMediaAmbienceEnabled, readBool);
			apply(getVal("yuki-media-compact-glow-enabled"), setMediaCompactGlowEnabled, readBool);
			apply(getVal("yuki-media-album-art-enabled"), setMediaAlbumArtEnabled, readBool);
			// `yuki-visualizer-enabled` is the legacy alias App.tsx still honours.
			apply(
				getVal("yuki-media-visualizer-enabled") ?? getVal("yuki-visualizer-enabled"),
				setMediaVisualizerEnabled,
				readBool
			);
			apply(getVal("yuki-corners-enabled"), setCornersEnabled, readBool);
			apply(getVal("yuki-time-format-24h"), setTimeFormat24h, readBool);
			apply(getVal("yuki-show-update-indicator"), setShowUpdateIndicator, readBool);
			apply(getVal("yuki-lyrics-romaji"), setLyricsRomaji, readBool);
			apply(getVal("yuki-auto-update"), setAutoUpdate, readBool);
			apply(getVal("yuki-volume-edge-enabled"), setVolumeEdgeEnabled, readBool);
			apply(getVal("yuki-brightness-edge-enabled"), setBrightnessEdgeEnabled, readBool);
			apply(getVal("yuki-dock-enabled"), setDockEnabled, readBool);
			apply(getVal("yuki-dock-preview-enabled"), setDockPreviewEnabled, readBool);
			apply(getVal("yuki-dock-icon-only"), setDockIconOnly, readBool);
			apply(getVal("yuki-dock-separator-enabled"), setDockSeparatorEnabled, readBool);
			apply(getVal("yuki-start-icon"), setStartIcon, (v) => v);
			apply(getVal("yuki-startmenu-greeting"), setStartMenuGreeting, (v) => v || "Hey There!!");
			apply(getVal("yuki-dock-adaptive"), setDockAdaptive, readBool);
			apply(getVal("yuki-dock-win-number-enabled"), setDockWinNumberEnabled, readBool);
			apply(getVal("yuki-dock-extras-position"), setDockExtrasPosition, (v) => v);
			apply(getVal("yuki-dock-extras-drives"), setDockExtrasDrives, readBool);
			apply(getVal("yuki-dock-extras-recycle-bin"), setDockExtrasRecycleBin, readBool);
			apply(getVal("yuki-dock-task-view"), setDockTaskView, readBool);
			apply(getVal("yuki-dock-extras-hidden-drives"), setDockExtrasHiddenDrives, (v) => v);
			apply(getVal("yuki-dock-extras-folders"), setDockExtrasFolders, (v) => v);
			apply(getVal("yuki-dock-extras-custom-folders"), setDockExtrasCustomFolders, (v) => v);

			apply(getVal("yuki-temp-unit"), setTempUnitFahrenheit, (v) => v === "fahrenheit");
			apply(getVal("yuki-scale"), setScale, parseFloat);
			apply(getVal("yuki-low-battery-threshold"), setLowBatteryThreshold, parseInt);

			apply(getVal("yuki-notch-mode"), setNotchMode, (v) => (v === "auto-hide" ? "smart" : v));
			apply(getVal("yuki-notch-edge-delay"), setNotchEdgeDelay, parseInt);
			apply(getVal("yuki-dock-mode"), setDockMode, (v) => (v === "auto-hide" ? "smart" : v));
			apply(getVal("yuki-dock-edge-delay"), setDockEdgeDelay, parseInt);

			const savedCity = getVal("yuki-weather-city");
			if (savedCity) setCityName(savedCity);

			apply(getVal("yuki-theme-mode"), setThemeMode, (v) => v);
			apply(getVal("yuki-theme-color"), setThemeColor, (v) => v);
			apply(getVal("yuki-theme-opacity"), setThemeOpacity, parseFloat);
			apply(getVal("yuki-theme-saturation"), setThemeSaturation, parseFloat);
			apply(getVal("yuki-theme-brightness"), setThemeBrightness, parseFloat);
			apply(getVal("yuki-mascot-eye-color-mode"), setMascotEyeColorMode, (v) => v);
			apply(getVal("yuki-mascot-eye-custom-color"), setMascotEyeCustomColor, (v) => v);
			apply(getVal("yuki-notch-text-color"), setNotchTextColor, (v) => v || "");
			apply(getVal("yuki-battery-text-color"), setBatteryTextColor, (v) => v || "");
			apply(getVal("yuki-shelf-text-color"), setShelfTextColor, (v) => v || "");
			apply(getVal("yuki-urgency-text-color"), setUrgencyTextColor, (v) => v || "");

			const widgetsVal = getVal("yuki-status-widgets");
			if (widgetsVal) {
				try {
					const parsed = JSON.parse(widgetsVal);
					if (parsed && Array.isArray(parsed.left) && Array.isArray(parsed.right)) {
						setStatusWidgets(parsed);
					}
				} catch {}
			}
		} catch (e) {
			console.error("Failed to load settings:", e);
		}
	}, []);

	// The file write is authoritative. Serialize controls that change several
	// settings, and update the local mirror only after the backend confirms the
	// write. A failed save reloads the page from persisted values and leaves a
	// visible error instead of keeping an optimistic control value on screen.
	const saveSetting = (key: string, value: string | null): Promise<boolean> => {
		const operation = saveQueue.current.then(async () => {
			if (saveFailed.current) return false;
			try {
				await invoke<void>("save_setting", { key, value });
			} catch (error) {
				console.error(`Failed to save ${key}:`, error);
				saveFailed.current = true;
				sessionStorage.setItem("yuki-settings-save-error", "true");
				setSaveError(true);
				window.setTimeout(() => window.location.reload(), 0);
				return false;
			}
			try {
				if (value === null) localStorage.removeItem(key);
				else localStorage.setItem(key, value);
				sessionStorage.removeItem("yuki-settings-save-error");
			} catch (error) {
				// The file is saved; a mirror failure must not be reported as a failed write.
				console.warn("Settings mirror update failed:", error);
			}
			setSaveError(false);
			return true;
		});
		saveQueue.current = operation.then(() => {});
		return operation;
	};

	// Coordinates only need the backend settings file. Keep them out of the
	// browser's localStorage mirror while preserving the same queued/error path.
	const saveLocation = (
		key: "yuki-weather-lat" | "yuki-weather-lon",
		value: string | null
	): Promise<boolean> => {
		const operation = saveQueue.current.then(async () => {
			if (saveFailed.current) return false;
			try {
				await invoke<void>("save_setting", { key, value });
			} catch (error) {
				console.error(`Failed to save ${key}:`, error);
				saveFailed.current = true;
				sessionStorage.setItem("yuki-settings-save-error", "true");
				setSaveError(true);
				window.setTimeout(() => window.location.reload(), 0);
				return false;
			}
			try {
				localStorage.removeItem(key);
				sessionStorage.removeItem("yuki-settings-save-error");
			} catch (error) {
				console.warn("Settings mirror cleanup failed:", error);
			}
			setSaveError(false);
			return true;
		});
		saveQueue.current = operation.then(() => {});
		return operation;
	};

	const dismissSaveError = () => {
		sessionStorage.removeItem("yuki-settings-save-error");
		setSaveError(false);
	};

	// ── Initialize on mount ──
	useEffect(() => {
		loadAllSettings();

		isEnabled()
			.then(setAutostart)
			.catch(() => {});

		getVersion()
			.then((ver) => setAppVersion(ver || "3.1.2"))
			.catch(() => setAppVersion("3.1.2"));

		checkForUpdates(false);
	}, []);

	// ── Sync settings from other windows ──
	useSettingsSync({
		"yuki-dock-mode": setDockMode,
		"yuki-dock-edge-delay": setDockEdgeDelay,
		"yuki-notch-mode": setNotchMode,
		"yuki-notch-edge-delay": setNotchEdgeDelay,
		"yuki-dock-enabled": setDockEnabled,
		"yuki-dock-icon-only": setDockIconOnly,
		"yuki-dock-separator-enabled": setDockSeparatorEnabled,
		"yuki-start-icon": setStartIcon,
		"yuki-startmenu-greeting": (v: string) => setStartMenuGreeting(v || "Hey There!!"),
		"yuki-dock-preview-enabled": setDockPreviewEnabled,
		"yuki-dock-adaptive": setDockAdaptive,
		"yuki-dock-win-number-enabled": setDockWinNumberEnabled,
		"yuki-dock-extras-position": setDockExtrasPosition,
		"yuki-dock-extras-drives": setDockExtrasDrives,
		"yuki-dock-extras-recycle-bin": setDockExtrasRecycleBin,
		"yuki-dock-task-view": setDockTaskView,
		"yuki-dock-extras-hidden-drives": setDockExtrasHiddenDrives,
		"yuki-dock-extras-folders": setDockExtrasFolders,
		"yuki-dock-extras-custom-folders": setDockExtrasCustomFolders,
		"yuki-weather-enabled": setWeatherEnabled,
		"yuki-calendar-enabled": setCalendarEnabled,
		"yuki-timer-sound-enabled": setTimerSoundEnabled,
		"yuki-music-mode-enabled": setMusicModeEnabled,
		"yuki-notch-remember-panel": setNotchRememberPanel,
		"yuki-notch-default-panel": (v: unknown) =>
			setNotchDefaultPanel(v === "command-center" ? "command-center" : "calendar"),
		"yuki-music-compact-notch": setMusicCompactNotch,
		"yuki-media-ambience-enabled": setMediaAmbienceEnabled,
		"yuki-media-compact-glow-enabled": setMediaCompactGlowEnabled,
		"yuki-media-album-art-enabled": setMediaAlbumArtEnabled,
		"yuki-media-visualizer-enabled": setMediaVisualizerEnabled,
		"yuki-visualizer-enabled": setMediaVisualizerEnabled,
		"yuki-media-layout": setMediaLayout,
		"yuki-corners-enabled": setCornersEnabled,
		"yuki-show-update-indicator": setShowUpdateIndicator,
		"yuki-lyrics-romaji": setLyricsRomaji,
		"yuki-time-format-24h": setTimeFormat24h,
		"yuki-low-battery-threshold": setLowBatteryThreshold,
		"yuki-scale": setScale,
		"yuki-temp-unit": (v) => setTempUnitFahrenheit(v === "fahrenheit"),
		"yuki-auto-update": setAutoUpdate,
		"yuki-volume-overlay-enabled": setVolumeOverlayEnabled,
		"yuki-volume-edge-enabled": setVolumeEdgeEnabled,
		"yuki-brightness-overlay-enabled": setBrightnessOverlayEnabled,
		"yuki-brightness-edge-enabled": setBrightnessEdgeEnabled,
		"yuki-theme-mode": setThemeMode,
		"yuki-theme-color": setThemeColor,
		"yuki-theme-opacity": setThemeOpacity,
		"yuki-theme-saturation": setThemeSaturation,
		"yuki-theme-brightness": setThemeBrightness,
		"yuki-mascot-eye-color-mode": setMascotEyeColorMode,
		"yuki-mascot-eye-custom-color": setMascotEyeCustomColor,
		"yuki-notch-text-color": (v) => setNotchTextColor(v || ""),
		"yuki-battery-text-color": (v) => setBatteryTextColor(v || ""),
		"yuki-shelf-text-color": (v) => setShelfTextColor(v || ""),
		"yuki-urgency-text-color": (v) => setUrgencyTextColor(v || ""),
		"yuki-lyrics-text-color": (v) => setLyricsTextColor(v || ""),
		"yuki-weather-city": (v) => setCityName(v || "")
	});

	// ── Listen for system accent changes (adaptive theme) ──
	useEffect(() => {
		const unlisten = listen<string>("system-accent-changed", (event) => {
			const mode = localStorage.getItem("yuki-theme-mode") || "dark";
			if (mode === "adaptive") {
				try {
					const hsl = hexToHsl(event.payload);
					setThemeSaturation(hsl.s / 100);
					setThemeBrightness(hsl.l / 100);
				} catch (e) {
					console.error("Failed to parse system accent color change HSL:", e);
				}
			}
		});
		return () => {
			unlisten.then((fn) => fn());
		};
	}, []);

	// ── City search debounce ──
	useEffect(() => {
		if (cityName.trim().length < 2) {
			setCitySearchResults([]);
			setShowCityDropdown(false);
			return;
		}

		const timeout = setTimeout(async () => {
			try {
				const res = await fetch(
					`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=5&language=en&format=json`
				);
				const data = await res.json();
				if (data.results && data.results.length > 0) {
					setCitySearchResults(
						data.results.map((r: any) => ({
							name: r.name,
							country: r.country || "",
							latitude: r.latitude,
							longitude: r.longitude
						}))
					);
					setShowCityDropdown(true);
				} else {
					setCitySearchResults([]);
				}
			} catch {
				setCitySearchResults([]);
			}
		}, 300);

		return () => clearTimeout(timeout);
	}, [cityName]);

	// ── Update checker ──
	const checkForUpdates = async (manual = true) => {
		setUpdateStatus("checking");
		try {
			const result = await invoke<UpdateCheckResult>("check_for_updates", { force: manual });
			if (result.available) {
				setUpdateStatus("available");
				setUpdateVersion(result.version ?? "");
			} else {
				setUpdateStatus("uptodate");
			}
		} catch (e) {
			console.error("Updater error:", e);
			setUpdateStatus("error");
		}
	};

	const installUpdate = async () => {
		try {
			setUpdateStatus("downloading");
			await invoke("install_update");
			setUpdateStatus("idle");
		} catch (e) {
			console.error(e);
			setUpdateStatus("error");
		}
	};

	// Reflect install progress triggered from any window (including auto-update).
	useEffect(() => {
		const unlisten = listen<{ status: string; progress?: number }>(
			"auto-update-status",
			(event) => {
				switch (event.payload.status) {
					case "downloading":
						setUpdateStatus("downloading");
						break;
					case "installing":
						setUpdateStatus("installing");
						break;
					case "done":
						setUpdateStatus((prev) =>
							prev === "downloading" || prev === "installing" ? "idle" : prev
						);
						break;
				}
			}
		);
		return () => {
			unlisten.then((fn) => fn());
		};
	}, []);

	// ── Autostart ──
	const toggleAutostart = async () => {
		try {
			const currentlyEnabled = await isEnabled();
			if (currentlyEnabled) {
				await disable();
				setAutostart(false);
			} else {
				await enable();
				setAutostart(true);
			}
		} catch (err) {}
	};

	// ── Simple boolean toggles ──
	const toggleWeather = () => {
		const next = !weatherEnabled;
		setWeatherEnabled(next);
		saveSetting("yuki-weather-enabled", String(next));
	};

	const toggleCalendar = () => {
		const next = !calendarEnabled;
		setCalendarEnabled(next);
		saveSetting("yuki-calendar-enabled", String(next));
	};

	const toggleTimerSound = () => {
		const next = !timerSoundEnabled;
		setTimerSoundEnabled(next);
		saveSetting("yuki-timer-sound-enabled", String(next));
	};

	const toggleMusicMode = () => {
		const next = !musicModeEnabled;
		setMusicModeEnabled(next);
		saveSetting("yuki-music-mode-enabled", String(next));
	};

	const toggleNotchRememberPanel = () => {
		const next = !notchRememberPanel;
		setNotchRememberPanel(next);
		saveSetting("yuki-notch-remember-panel", String(next));
	};

	const changeNotchDefaultPanel = (panel: "calendar" | "command-center") => {
		setNotchDefaultPanel(panel);
		saveSetting("yuki-notch-default-panel", panel);
	};

	const toggleMusicCompactNotch = () => {
		const next = !musicCompactNotch;
		setMusicCompactNotch(next);
		saveSetting("yuki-music-compact-notch", String(next));
	};

	const toggleShelfPersist = () => {
		const next = !shelfPersist;
		setShelfPersist(next);
		saveSetting("yuki-shelf-persist", String(next));
	};

	const toggleMediaLayout = (layout: "classic" | "compact") => {
		setMediaLayout(layout);
		saveSetting("yuki-media-layout", layout);
	};

	const toggleVolumeOverlay = () => {
		const next = !volumeOverlayEnabled;
		setVolumeOverlayEnabled(next);
		saveSetting("yuki-volume-overlay-enabled", String(next));
	};

	const toggleVolumeEdge = () => {
		const next = !volumeEdgeEnabled;
		setVolumeEdgeEnabled(next);
		saveSetting("yuki-volume-edge-enabled", String(next));
	};

	const toggleBrightnessOverlay = () => {
		const next = !brightnessOverlayEnabled;
		setBrightnessOverlayEnabled(next);
		saveSetting("yuki-brightness-overlay-enabled", String(next));
	};

	const toggleBrightnessEdge = () => {
		const next = !brightnessEdgeEnabled;
		setBrightnessEdgeEnabled(next);
		saveSetting("yuki-brightness-edge-enabled", String(next));
	};

	const toggleAmbience = () => {
		const next = !mediaAmbienceEnabled;
		setMediaAmbienceEnabled(next);
		saveSetting("yuki-media-ambience-enabled", String(next));
	};

	const toggleCompactGlow = () => {
		const next = !mediaCompactGlowEnabled;
		setMediaCompactGlowEnabled(next);
		saveSetting("yuki-media-compact-glow-enabled", String(next));
	};

	const toggleAlbumArt = () => {
		const next = !mediaAlbumArtEnabled;
		setMediaAlbumArtEnabled(next);
		saveSetting("yuki-media-album-art-enabled", String(next));
	};

	const toggleVisualizer = () => {
		const next = !mediaVisualizerEnabled;
		setMediaVisualizerEnabled(next);
		saveSetting("yuki-media-visualizer-enabled", String(next));
	};

	const toggleCorners = () => {
		const next = !cornersEnabled;
		setCornersEnabled(next);
		saveSetting("yuki-corners-enabled", String(next));
	};

	const toggleUpdateIndicator = () => {
		const next = !showUpdateIndicator;
		setShowUpdateIndicator(next);
		saveSetting("yuki-show-update-indicator", String(next));
	};

	const toggleLyricsRomaji = () => {
		const next = !lyricsRomaji;
		setLyricsRomaji(next);
		saveSetting("yuki-lyrics-romaji", String(next));
	};

	const toggleTimeFormat24h = () => {
		const next = !timeFormat24h;
		setTimeFormat24h(next);
		saveSetting("yuki-time-format-24h", String(next));
	};

	const toggleTempUnit = () => {
		const next = !tempUnitFahrenheit;
		setTempUnitFahrenheit(next);
		saveSetting("yuki-temp-unit", next ? "fahrenheit" : "celsius");
	};

	const toggleDock = () => {
		const next = !dockEnabled;
		setDockEnabled(next);
		saveSetting("yuki-dock-enabled", String(next));
	};

	const toggleDockPreview = () => {
		const next = !dockPreviewEnabled;
		setDockPreviewEnabled(next);
		saveSetting("yuki-dock-preview-enabled", String(next));
	};

	const toggleDockIconOnly = () => {
		const next = !dockIconOnly;
		setDockIconOnly(next);
		saveSetting("yuki-dock-icon-only", String(next));
	};

	const toggleDockSeparator = () => {
		const next = !dockSeparatorEnabled;
		setDockSeparatorEnabled(next);
		saveSetting("yuki-dock-separator-enabled", String(next));
	};

	const handleStartIconChange = (icon: string) => {
		setStartIcon(icon);
		saveSetting("yuki-start-icon", icon);
	};

	const toggleDockAdaptive = () => {
		const next = !dockAdaptive;
		setDockAdaptive(next);
		saveSetting("yuki-dock-adaptive", String(next));
	};

	const toggleDockWinNumber = () => {
		const next = !dockWinNumberEnabled;
		setDockWinNumberEnabled(next);
		saveSetting("yuki-dock-win-number-enabled", String(next));
	};

	const handleDockExtrasPositionChange = (position: string) => {
		setDockExtrasPosition(position);
		saveSetting("yuki-dock-extras-position", position);
	};

	const toggleDockExtrasDrives = () => {
		const next = !dockExtrasDrives;
		setDockExtrasDrives(next);
		saveSetting("yuki-dock-extras-drives", String(next));
	};

	const toggleDockExtrasDrive = (letter: string) => {
		const next = toggleHiddenDrive(dockExtrasHiddenDrives, letter);
		setDockExtrasHiddenDrives(next);
		saveSetting("yuki-dock-extras-hidden-drives", next);
	};

	const toggleDockExtrasRecycleBin = () => {
		const next = !dockExtrasRecycleBin;
		setDockExtrasRecycleBin(next);
		saveSetting("yuki-dock-extras-recycle-bin", String(next));
	};

	const toggleDockTaskView = () => {
		const next = !dockTaskView;
		setDockTaskView(next);
		saveSetting("yuki-dock-task-view", String(next));
	};

	const toggleDockExtraFolder = (id: string) => {
		const next = toggleEnabledFolder(dockExtrasFolders, id);
		setDockExtrasFolders(next);
		saveSetting("yuki-dock-extras-folders", next);
	};

	const handleAddDockExtraFolder = async () => {
		try {
			const { open: openDialog } = await import("@tauri-apps/plugin-dialog");
			const selected = await openDialog({
				title: "Add a folder to the dock",
				directory: true,
				multiple: false
			});
			if (typeof selected === "string") {
				const next = addCustomFolder(dockExtrasCustomFolders, selected);
				setDockExtrasCustomFolders(next);
				saveSetting("yuki-dock-extras-custom-folders", next);
			}
		} catch (e) {
			console.error("Folder picker failed:", e);
		}
	};

	const handleRemoveDockExtraFolder = (path: string) => {
		const next = removeCustomFolder(dockExtrasCustomFolders, path);
		setDockExtrasCustomFolders(next);
		saveSetting("yuki-dock-extras-custom-folders", next);
	};

	const toggleAutoUpdate = () => {
		const next = !autoUpdate;
		setAutoUpdate(next);
		saveSetting("yuki-auto-update", String(next));
	};

	// ── Value setters ──
	const setDockModeValue = (newMode: string) => {
		setDockMode(newMode);
		saveSetting("yuki-dock-mode", newMode);
	};

	const setNotchModeValue = (newMode: string) => {
		setNotchMode(newMode);
		saveSetting("yuki-notch-mode", newMode);
	};

	const handleDockEdgeDelayChange = (val: number) => {
		setDockEdgeDelay(val);
		saveSetting("yuki-dock-edge-delay", val.toString());
	};

	const handleNotchEdgeDelayChange = (val: number) => {
		setNotchEdgeDelay(val);
		saveSetting("yuki-notch-edge-delay", val.toString());
	};

	const handleThresholdChange = (val: number) => {
		setLowBatteryThreshold(val);
		saveSetting("yuki-low-battery-threshold", val.toString());
	};

	const handleScaleChange = (val: number) => {
		setScale(val);
		saveSetting("yuki-scale", val.toString());
	};

	const handleWidgetsChange = (config: WidgetConfig) => {
		setStatusWidgets(config);
		saveSetting("yuki-status-widgets", JSON.stringify(config));
	};

	// ── Theme handlers ──
	const handleThemeModeChange = async (mode: string) => {
		setThemeMode(mode);
		saveSetting("yuki-theme-mode", mode);

		if (mode === "adaptive") {
			try {
				const accentHex = await invoke<string>("get_system_accent_color");
				const hsl = hexToHsl(accentHex);
				setThemeSaturation(hsl.s / 100);
				saveSetting("yuki-theme-saturation", String(hsl.s / 100));
				setThemeBrightness(hsl.l / 100);
				saveSetting("yuki-theme-brightness", String(hsl.l / 100));
			} catch (e) {
				console.error("Failed to parse adaptive accent HSL:", e);
			}
		}
	};

	const handleThemeColorChange = (color: string) => {
		setThemeColor(color);
		saveSetting("yuki-theme-color", color);

		try {
			const hsl = hexToHsl(color);
			setThemeSaturation(hsl.s / 100);
			saveSetting("yuki-theme-saturation", String(hsl.s / 100));
			setThemeBrightness(hsl.l / 100);
			saveSetting("yuki-theme-brightness", String(hsl.l / 100));
		} catch (e) {
			console.error("Failed to parse custom color HSL:", e);
		}
	};

	const handleOpacityChange = (value: number) => {
		setThemeOpacity(value);
		saveSetting("yuki-theme-opacity", String(value));
	};

	const handleSaturationChange = (value: number) => {
		setThemeSaturation(value);
		saveSetting("yuki-theme-saturation", String(value));
	};

	const handleBrightnessChange = (value: number) => {
		setThemeBrightness(value);
		saveSetting("yuki-theme-brightness", String(value));
	};

	const handleMascotEyeColorModeChange = (mode: string) => {
		setMascotEyeColorMode(mode);
		saveSetting("yuki-mascot-eye-color-mode", mode);
		applyMascotEyeColor(mode, mascotEyeCustomColor);
	};

	const handleMascotEyeCustomColorChange = (color: string) => {
		setMascotEyeCustomColor(color);
		saveSetting("yuki-mascot-eye-custom-color", color);
		applyMascotEyeColor(mascotEyeColorMode, color);
	};

	const handleNotchTextColorChange = (color: string) => {
		setNotchTextColor(color);
		saveSetting("yuki-notch-text-color", color);
	};

	const handleBatteryTextColorChange = (color: string) => {
		setBatteryTextColor(color);
		saveSetting("yuki-battery-text-color", color);
	};

	const handleShelfTextColorChange = (color: string) => {
		setShelfTextColor(color);
		saveSetting("yuki-shelf-text-color", color);
	};

	const handleUrgencyTextColorChange = (color: string) => {
		setUrgencyTextColor(color);
		saveSetting("yuki-urgency-text-color", color);
	};

	const handleLyricsTextColorChange = (color: string) => {
		setLyricsTextColor(color);
		saveSetting("yuki-lyrics-text-color", color);
	};

	// ── City search ──
	const selectCity = async (city: {
		name: string;
		country: string;
		latitude: number;
		longitude: number;
	}) => {
		setCityName(city.name);
		setShowCityDropdown(false);
		setCitySearchResults([]);
		const saved =
			(await saveLocation("yuki-weather-lat", city.latitude.toString())) &&
			(await saveLocation("yuki-weather-lon", city.longitude.toString())) &&
			(await saveSetting("yuki-weather-city", city.name));
		if (saved) emit("weather-refresh", { lat: city.latitude, lon: city.longitude });
	};

	const handleCityClear = async () => {
		setCityName("");
		setShowCityDropdown(false);
		setCitySearchResults([]);
		const saved =
			(await saveLocation("yuki-weather-lat", null)) &&
			(await saveLocation("yuki-weather-lon", null)) &&
			(await saveSetting("yuki-weather-city", null));
		if (saved) emit("weather-refresh", true);
	};

	// ── Reset to defaults ──
	const resetToDefaults = async () => {
		try {
			const { ask } = await import("@tauri-apps/plugin-dialog");
			const confirmed = await ask(
				"All settings return to their defaults and Yuki restarts. Pinned apps and custom icons are kept.",
				{
					title: "Reset Yuki to Defaults",
					kind: "warning",
					okLabel: "Reset and Restart",
					cancelLabel: "Cancel"
				}
			);
			if (!confirmed) return;

			await invoke("reset_settings");

			// settings.json is cleared, but every window also caches bloom keys
			// in localStorage; drop them so the restart can't resurrect values.
			// The first-run/version sentinels are lifecycle markers, not
			// preferences — keeping them avoids replaying the splash, which
			// would also re-trigger the first-run autostart enable.
			const keep = new Set(["yuki-first-run", "yuki-app-version"]);
			for (const key of Object.keys(localStorage)) {
				if (key.startsWith("yuki-") && !keep.has(key)) localStorage.removeItem(key);
			}

			await invoke("restart_yuki").catch(console.error);
		} catch (e) {
			console.error("Reset failed:", e);
		}
	};

	// ── Export / Import ──
	// The backend opens the native dialog and owns the file path, so these
	// cannot be used to read or write arbitrary files from a webview.
	const handleExportSettings = async () => {
		setExportStatus("exporting");
		try {
			const filePath = await invoke<string | null>("export_settings_to_file");
			if (filePath) {
				setExportStatus("success");
				setTimeout(() => setExportStatus("idle"), 2000);
			} else {
				setExportStatus("idle");
			}
		} catch (e) {
			console.error("Export failed:", e);
			setExportStatus("error");
			setTimeout(() => setExportStatus("idle"), 3000);
		}
	};

	const handleImportSettings = async () => {
		setImportStatus("importing");
		try {
			const filePath = await invoke<string | null>("import_settings_from_file");
			if (filePath) {
				await loadAllSettings();
				setImportStatus("success");
				setTimeout(() => setImportStatus("idle"), 2000);
			} else {
				setImportStatus("idle");
			}
		} catch (e) {
			console.error("Import failed:", e);
			setImportStatus("error");
			setTimeout(() => setImportStatus("idle"), 3000);
		}
	};

	return {
		saveError,
		dismissSaveError,
		// System
		autostart,
		toggleAutostart,
		autoUpdate,
		toggleAutoUpdate,
		lowBatteryThreshold,
		handleThresholdChange,
		timeFormat24h,
		toggleTimeFormat24h,
		showUpdateIndicator,
		toggleUpdateIndicator,
		scale,
		handleScaleChange,
		cornersEnabled,
		toggleCorners,

		// Theme
		themeMode,
		handleThemeModeChange,
		themeColor,
		handleThemeColorChange,
		themeOpacity,
		handleOpacityChange,
		themeSaturation,
		handleSaturationChange,
		themeBrightness,
		handleBrightnessChange,
		mascotEyeColorMode,
		handleMascotEyeColorModeChange,
		mascotEyeCustomColor,
		handleMascotEyeCustomColorChange,
		notchTextColor,
		handleNotchTextColorChange,
		batteryTextColor,
		handleBatteryTextColorChange,
		shelfTextColor,
		handleShelfTextColorChange,
		urgencyTextColor,
		handleUrgencyTextColorChange,
		lyricsTextColor,
		handleLyricsTextColorChange,
		lyricsRomaji,
		toggleLyricsRomaji,

		// Notch
		notchMode,
		setNotchModeValue,
		notchEdgeDelay,
		handleNotchEdgeDelayChange,
		calendarEnabled,
		toggleCalendar,
		timerSoundEnabled,
		toggleTimerSound,
		musicModeEnabled,
		toggleMusicMode,
		notchRememberPanel,
		toggleNotchRememberPanel,
		notchDefaultPanel,
		changeNotchDefaultPanel,
		musicCompactNotch,
		toggleMusicCompactNotch,
		shelfPersist,
		toggleShelfPersist,
		mediaLayout,
		toggleMediaLayout,
		mediaAmbienceEnabled,
		toggleAmbience,
		mediaCompactGlowEnabled,
		toggleCompactGlow,
		mediaAlbumArtEnabled,
		toggleAlbumArt,
		mediaVisualizerEnabled,
		toggleVisualizer,

		// Weather
		weatherEnabled,
		toggleWeather,
		tempUnitFahrenheit,
		toggleTempUnit,
		cityName,
		setCityName,
		citySearchResults,
		showCityDropdown,
		setShowCityDropdown,
		selectCity,
		handleCityClear,

		// Widgets
		statusWidgets,
		handleWidgetsChange,

		// Dock
		dockEnabled,
		toggleDock,
		dockMode,
		setDockModeValue,
		dockEdgeDelay,
		handleDockEdgeDelayChange,
		dockPreviewEnabled,
		toggleDockPreview,
		dockIconOnly,
		toggleDockIconOnly,
		dockSeparatorEnabled,
		toggleDockSeparator,
		startIcon,
		handleStartIconChange,
		startMenuGreeting,
		handleStartMenuGreetingChange: (val: string) => {
			setStartMenuGreeting(val);
			localStorage.setItem("yuki-startmenu-greeting", val);
			invoke("save_setting", { key: "yuki-startmenu-greeting", value: val }).catch(console.error);
		},
		dockAdaptive,
		toggleDockAdaptive,
		dockWinNumberEnabled,
		toggleDockWinNumber,
		dockExtrasPosition,
		handleDockExtrasPositionChange,
		dockExtrasDrives,
		toggleDockExtrasDrives,
		dockExtrasHiddenDrives,
		toggleDockExtrasDrive,
		dockExtrasRecycleBin,
		toggleDockExtrasRecycleBin,
		dockTaskView,
		toggleDockTaskView,
		dockExtrasFolders,
		toggleDockExtraFolder,
		dockExtrasCustomFolders,
		handleAddDockExtraFolder,
		handleRemoveDockExtraFolder,

		// Overlays
		volumeOverlayEnabled,
		toggleVolumeOverlay,
		volumeEdgeEnabled,
		toggleVolumeEdge,
		brightnessOverlayEnabled,
		toggleBrightnessOverlay,
		brightnessEdgeEnabled,
		toggleBrightnessEdge,

		// Updates
		updateStatus,
		updateVersion,
		appVersion,
		checkForUpdates,
		installUpdate,

		// Import / Export
		exportStatus,
		importStatus,
		handleExportSettings,
		handleImportSettings,

		// Utilities
		restartYuki: () => invoke("restart_yuki"),
		restartBloom: () => invoke("restart_yuki"),
		resetToDefaults,
		quitYuki: () => invoke("quit_yuki"),
		quitBloom: () => invoke("quit_yuki")
	};
}
