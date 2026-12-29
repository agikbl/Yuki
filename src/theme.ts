import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { reloadIfMirrorWasStale } from "./hooks/settingsMirror";

// Convert a hex color string to rgba with a specified alpha
function hexToRgba(hex: string, alpha: number): string {
	hex = hex.replace("#", "");
	if (hex.length === 3) {
		hex = hex
			.split("")
			.map((char) => char + char)
			.join("");
	}
	const r = parseInt(hex.substring(0, 2), 16) || 0;
	const g = parseInt(hex.substring(2, 4), 16) || 0;
	const b = parseInt(hex.substring(4, 6), 16) || 0;
	return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface HSL {
	h: number;
	s: number;
	l: number;
}

// Convert Hex to HSL
export function hexToHsl(hex: string): HSL {
	hex = hex.replace("#", "");
	if (hex.length === 3) {
		hex = hex
			.split("")
			.map((char) => char + char)
			.join("");
	}
	const r = (parseInt(hex.substring(0, 2), 16) || 0) / 255;
	const g = (parseInt(hex.substring(2, 4), 16) || 0) / 255;
	const b = (parseInt(hex.substring(4, 6), 16) || 0) / 255;

	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	let h = 0;
	let s = 0;
	const l = (max + min) / 2;

	if (max !== min) {
		const d = max - min;
		s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
		switch (max) {
			case r:
				h = (g - b) / d + (g < b ? 6 : 0);
				break;
			case g:
				h = (b - r) / d + 2;
				break;
			case b:
				h = (r - g) / d + 4;
				break;
		}
		h /= 6;
	}

	return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

// Convert HSL back to Hex color string
function hslToHex(h: number, s: number, l: number): string {
	s /= 100;
	l /= 100;
	const c = (1 - Math.abs(2 * l - 1)) * s;
	const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
	const m = l - c / 2;
	let r = 0,
		g = 0,
		b = 0;

	if (0 <= h && h < 60) {
		r = c;
		g = x;
		b = 0;
	} else if (60 <= h && h < 120) {
		r = x;
		g = c;
		b = 0;
	} else if (120 <= h && h < 180) {
		r = 0;
		g = c;
		b = x;
	} else if (180 <= h && h < 240) {
		r = 0;
		g = x;
		b = c;
	} else if (240 <= h && h < 300) {
		r = x;
		g = 0;
		b = c;
	} else if (300 <= h && h < 360) {
		r = c;
		g = 0;
		b = x;
	}

	const toHex = (val: number) => {
		const hexVal = Math.round((val + m) * 255).toString(16);
		return hexVal.length === 1 ? "0" + hexVal : hexVal;
	};

	return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function isColorLight(hex: string): boolean {
	hex = hex.replace("#", "");
	if (hex.length === 3) {
		hex = hex
			.split("")
			.map((char) => char + char)
			.join("");
	}
	const r = parseInt(hex.substring(0, 2), 16) || 0;
	const g = parseInt(hex.substring(2, 4), 16) || 0;
	const b = parseInt(hex.substring(4, 6), 16) || 0;
	const hsp = Math.sqrt(0.299 * (r * r) + 0.587 * (g * g) + 0.114 * (b * b));
	return hsp > 155;
}

export async function applyTheme(
	mode: string,
	customColor: string,
	opacity?: number,
	saturation?: number,
	brightness?: number
) {
	const root = document.documentElement;

	if (opacity === undefined || opacity === null) {
		const cachedOpacity = localStorage.getItem("yuki-theme-opacity");
		opacity = cachedOpacity !== null ? parseFloat(cachedOpacity) : 0.8;
	}

	if (saturation === undefined || saturation === null) {
		const cachedSaturation = localStorage.getItem("yuki-theme-saturation");
		saturation = cachedSaturation !== null ? parseFloat(cachedSaturation) : 0.5;
	}

	if (brightness === undefined || brightness === null) {
		const cachedBrightness = localStorage.getItem("yuki-theme-brightness");
		brightness = cachedBrightness !== null ? parseFloat(cachedBrightness) : 0.15;
	}

	const op = opacity;
	const opExpanded = Math.min(1.0, opacity + 0.12);
	root.style.setProperty("--yuki-theme-opacity", String(op));

	// Lyrics surfaces are black, but they must breathe with the notch: these
	// carry the same theme opacity instead of a hard-coded solid #000000.
	root.style.setProperty("--yuki-lyrics-bg", `rgba(0, 0, 0, ${op})`);
	root.style.setProperty("--yuki-lyrics-bg-expanded", `rgba(0, 0, 0, ${opExpanded})`);

	if (mode === "pink") {
		root.style.setProperty("--yuki-bg", `rgba(236, 72, 153, ${op})`);
		root.style.setProperty("--bloom-bg", `rgba(236, 72, 153, ${op})`);
		root.style.setProperty("--yuki-bg-expanded", `rgba(219, 39, 119, ${opExpanded})`);
		root.style.setProperty("--bloom-bg-expanded", `rgba(219, 39, 119, ${opExpanded})`);
		// Pak Agik's requirement: Text for pink theme must be white!
		root.style.setProperty("--yuki-text", "#ffffff");
		root.style.setProperty("--bloom-text", "#ffffff");
		root.style.setProperty("--yuki-text-muted", "rgba(255, 255, 255, 0.82)");
		root.style.setProperty("--bloom-text-muted", "rgba(255, 255, 255, 0.82)");
		root.style.setProperty("--yuki-border", "rgba(255, 255, 255, 0.22)");
		root.style.setProperty("--bloom-border", "rgba(255, 255, 255, 0.22)");
		root.style.setProperty("--yuki-group-bg", "rgba(255, 255, 255, 0.16)");
		root.style.setProperty("--bloom-group-bg", "rgba(255, 255, 255, 0.16)");
		root.style.setProperty("--yuki-accent", "#f472b6");
		root.style.setProperty("--bloom-accent", "#f472b6");
		root.style.setProperty("--yuki-accent-soft", "rgba(244, 114, 182, 0.28)");
		root.style.setProperty("--bloom-accent-soft", "rgba(244, 114, 182, 0.28)");
		root.style.setProperty("--yuki-scrollbar-thumb", "rgba(255, 255, 255, 0.25)");
		root.style.setProperty("--bloom-scrollbar-thumb", "rgba(255, 255, 255, 0.25)");
		root.style.setProperty("--water-track-color", "rgba(255, 255, 255, 0.32)");
		root.style.setProperty("--todo-item-bg", "rgba(255, 255, 255, 0.18)");
		root.style.setProperty("--todo-item-border", "rgba(255, 255, 255, 0.30)");
		root.style.setProperty("--todo-item-hover", "rgba(255, 255, 255, 0.26)");
		root.style.setProperty("--todo-btn-clear-bg", "rgba(255, 255, 255, 0.18)");
		root.style.setProperty("--todo-btn-clear-text", "#ffffff");
		root.style.setProperty("--todo-btn-clear-border", "rgba(255, 255, 255, 0.26)");
		root.classList.add("dark-mode", "theme-pink");
		root.classList.remove(
			"light-mode",
			"theme-light",
			"theme-dark",
			"theme-custom",
			"theme-adaptive"
		);
	} else if (mode === "light") {
		root.style.setProperty("--yuki-bg", `rgba(255, 255, 255, ${op})`);
		root.style.setProperty("--bloom-bg", `rgba(255, 255, 255, ${op})`);
		root.style.setProperty("--yuki-bg-expanded", `rgba(245, 245, 247, ${opExpanded})`);
		root.style.setProperty("--bloom-bg-expanded", `rgba(245, 245, 247, ${opExpanded})`);
		root.style.setProperty("--yuki-text", "#1c1c1e");
		root.style.setProperty("--bloom-text", "#1c1c1e");
		root.style.setProperty("--yuki-text-muted", "rgba(28, 28, 30, 0.68)");
		root.style.setProperty("--bloom-text-muted", "rgba(28, 28, 30, 0.68)");
		root.style.setProperty("--yuki-border", "rgba(0, 0, 0, 0.12)");
		root.style.setProperty("--bloom-border", "rgba(0, 0, 0, 0.12)");
		root.style.setProperty("--yuki-group-bg", "rgba(0, 0, 0, 0.05)");
		root.style.setProperty("--bloom-group-bg", "rgba(0, 0, 0, 0.05)");
		root.style.setProperty("--yuki-accent", "#007aff");
		root.style.setProperty("--bloom-accent", "#007aff");
		root.style.setProperty("--yuki-accent-soft", "rgba(0, 122, 255, 0.15)");
		root.style.setProperty("--bloom-accent-soft", "rgba(0, 122, 255, 0.15)");
		root.style.setProperty("--yuki-scrollbar-thumb", "rgba(0, 0, 0, 0.15)");
		root.style.setProperty("--bloom-scrollbar-thumb", "rgba(0, 0, 0, 0.15)");
		root.style.setProperty("--water-track-color", "rgba(0, 0, 0, 0.16)");
		root.style.setProperty("--todo-item-bg", "rgba(0, 0, 0, 0.05)");
		root.style.setProperty("--todo-item-border", "rgba(0, 0, 0, 0.12)");
		root.style.setProperty("--todo-item-hover", "rgba(0, 0, 0, 0.09)");
		root.style.setProperty("--todo-btn-clear-bg", "rgba(0, 0, 0, 0.07)");
		root.style.setProperty("--todo-btn-clear-text", "#1c1c1e");
		root.style.setProperty("--todo-btn-clear-border", "rgba(0, 0, 0, 0.12)");
		root.classList.add("light-mode");
		root.classList.remove("dark-mode");
		root.classList.add("theme-light");
		root.classList.remove("theme-dark", "theme-custom", "theme-adaptive", "theme-pink");
	} else if (mode === "custom") {
		const hsl = hexToHsl(customColor);
		hsl.s = saturation * 100;
		hsl.l = brightness * 100;
		const finalBgColor = hslToHex(hsl.h, hsl.s, hsl.l);
		const isLight = isColorLight(finalBgColor);

		root.style.setProperty("--yuki-bg", hexToRgba(finalBgColor, op));
		root.style.setProperty("--bloom-bg", hexToRgba(finalBgColor, op));
		root.style.setProperty("--yuki-bg-expanded", hexToRgba(finalBgColor, opExpanded));
		root.style.setProperty("--bloom-bg-expanded", hexToRgba(finalBgColor, opExpanded));
		root.style.setProperty("--yuki-text", isLight ? "#1c1c1e" : "#ffffff");
		root.style.setProperty("--bloom-text", isLight ? "#1c1c1e" : "#ffffff");
		root.style.setProperty(
			"--yuki-text-muted",
			isLight ? "rgba(28, 28, 30, 0.68)" : "rgba(255, 255, 255, 0.68)"
		);
		root.style.setProperty(
			"--bloom-text-muted",
			isLight ? "rgba(28, 28, 30, 0.68)" : "rgba(255, 255, 255, 0.68)"
		);
		root.style.setProperty(
			"--yuki-border",
			isLight ? "rgba(0, 0, 0, 0.14)" : "rgba(255, 255, 255, 0.14)"
		);
		root.style.setProperty(
			"--bloom-border",
			isLight ? "rgba(0, 0, 0, 0.14)" : "rgba(255, 255, 255, 0.14)"
		);
		root.style.setProperty(
			"--yuki-group-bg",
			isLight ? "rgba(0, 0, 0, 0.06)" : "rgba(255, 255, 255, 0.06)"
		);
		root.style.setProperty(
			"--bloom-group-bg",
			isLight ? "rgba(0, 0, 0, 0.06)" : "rgba(255, 255, 255, 0.06)"
		);
		root.style.setProperty("--yuki-accent", customColor);
		root.style.setProperty("--bloom-accent", customColor);
		root.style.setProperty("--yuki-accent-soft", hexToRgba(customColor, 0.22));
		root.style.setProperty("--bloom-accent-soft", hexToRgba(customColor, 0.22));
		root.style.setProperty(
			"--yuki-scrollbar-thumb",
			isLight ? "rgba(0, 0, 0, 0.18)" : "rgba(255, 255, 255, 0.18)"
		);
		root.style.setProperty(
			"--bloom-scrollbar-thumb",
			isLight ? "rgba(0, 0, 0, 0.18)" : "rgba(255, 255, 255, 0.18)"
		);
		root.style.setProperty(
			"--water-track-color",
			isLight ? "rgba(0, 0, 0, 0.16)" : "rgba(255, 255, 255, 0.20)"
		);
		root.style.setProperty(
			"--todo-item-bg",
			isLight ? "rgba(0, 0, 0, 0.05)" : "rgba(255, 255, 255, 0.08)"
		);
		root.style.setProperty(
			"--todo-item-border",
			isLight ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.15)"
		);
		root.style.setProperty(
			"--todo-item-hover",
			isLight ? "rgba(0, 0, 0, 0.09)" : "rgba(255, 255, 255, 0.13)"
		);
		root.style.setProperty(
			"--todo-btn-clear-bg",
			isLight ? "rgba(0, 0, 0, 0.07)" : "rgba(255, 255, 255, 0.12)"
		);
		root.style.setProperty(
			"--todo-btn-clear-text",
			isLight ? "#1c1c1e" : "rgba(255, 255, 255, 0.85)"
		);
		root.style.setProperty(
			"--todo-btn-clear-border",
			isLight ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.12)"
		);
		root.classList.add("theme-custom");
		root.classList.remove("theme-light", "theme-dark", "theme-adaptive", "theme-pink");
		if (isLight) {
			root.classList.add("light-mode");
			root.classList.remove("dark-mode");
		} else {
			root.classList.add("dark-mode");
			root.classList.remove("light-mode");
		}
	} else if (mode === "adaptive") {
		try {
			const accentHex = await invoke<string>("get_system_accent_color");
			const hsl = hexToHsl(accentHex);
			hsl.s = saturation * 100;
			hsl.l = brightness * 100;
			const finalBgColor = hslToHex(hsl.h, hsl.s, hsl.l);
			const isLight = isColorLight(finalBgColor);

			root.style.setProperty("--yuki-bg", hexToRgba(finalBgColor, op));
			root.style.setProperty("--bloom-bg", hexToRgba(finalBgColor, op));
			root.style.setProperty("--yuki-bg-expanded", hexToRgba(finalBgColor, opExpanded));
			root.style.setProperty("--bloom-bg-expanded", hexToRgba(finalBgColor, opExpanded));
			root.style.setProperty("--yuki-text", isLight ? "#1c1c1e" : "#ffffff");
			root.style.setProperty("--bloom-text", isLight ? "#1c1c1e" : "#ffffff");
			root.style.setProperty(
				"--yuki-text-muted",
				isLight ? "rgba(28, 28, 30, 0.68)" : "rgba(255, 255, 255, 0.68)"
			);
			root.style.setProperty(
				"--bloom-text-muted",
				isLight ? "rgba(28, 28, 30, 0.68)" : "rgba(255, 255, 255, 0.68)"
			);
			root.style.setProperty(
				"--yuki-border",
				isLight ? "rgba(0, 0, 0, 0.14)" : "rgba(255, 255, 255, 0.14)"
			);
			root.style.setProperty(
				"--bloom-border",
				isLight ? "rgba(0, 0, 0, 0.14)" : "rgba(255, 255, 255, 0.14)"
			);
			root.style.setProperty(
				"--yuki-group-bg",
				isLight ? "rgba(0, 0, 0, 0.06)" : "rgba(255, 255, 255, 0.06)"
			);
			root.style.setProperty(
				"--bloom-group-bg",
				isLight ? "rgba(0, 0, 0, 0.06)" : "rgba(255, 255, 255, 0.06)"
			);
			root.style.setProperty("--yuki-accent", accentHex);
			root.style.setProperty("--bloom-accent", accentHex);
			root.style.setProperty("--yuki-accent-soft", hexToRgba(accentHex, 0.22));
			root.style.setProperty("--bloom-accent-soft", hexToRgba(accentHex, 0.22));
			root.style.setProperty(
				"--yuki-scrollbar-thumb",
				isLight ? "rgba(0, 0, 0, 0.18)" : "rgba(255, 255, 255, 0.18)"
			);
			root.style.setProperty(
				"--bloom-scrollbar-thumb",
				isLight ? "rgba(0, 0, 0, 0.18)" : "rgba(255, 255, 255, 0.18)"
			);
			root.style.setProperty(
				"--water-track-color",
				isLight ? "rgba(0, 0, 0, 0.16)" : "rgba(255, 255, 255, 0.20)"
			);
			root.style.setProperty(
				"--todo-item-bg",
				isLight ? "rgba(0, 0, 0, 0.05)" : "rgba(255, 255, 255, 0.08)"
			);
			root.style.setProperty(
				"--todo-item-border",
				isLight ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.15)"
			);
			root.style.setProperty(
				"--todo-item-hover",
				isLight ? "rgba(0, 0, 0, 0.09)" : "rgba(255, 255, 255, 0.13)"
			);
			root.style.setProperty(
				"--todo-btn-clear-bg",
				isLight ? "rgba(0, 0, 0, 0.07)" : "rgba(255, 255, 255, 0.12)"
			);
			root.style.setProperty(
				"--todo-btn-clear-text",
				isLight ? "#1c1c1e" : "rgba(255, 255, 255, 0.85)"
			);
			root.style.setProperty(
				"--todo-btn-clear-border",
				isLight ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.12)"
			);
			root.classList.add("theme-adaptive");
			root.classList.remove("theme-light", "theme-dark", "theme-custom", "theme-pink");
			if (isLight) {
				root.classList.add("light-mode");
				root.classList.remove("dark-mode");
			} else {
				root.classList.add("dark-mode");
				root.classList.remove("light-mode");
			}
		} catch (e) {
			console.error("Failed to apply adaptive theme:", e);
			applyTheme("dark", customColor, op, saturation, brightness);
		}
	} else {
		// default/dark
		root.style.setProperty("--yuki-bg", `rgba(0, 0, 0, ${op})`);
		root.style.setProperty("--bloom-bg", `rgba(0, 0, 0, ${op})`);
		root.style.setProperty("--yuki-bg-expanded", `rgba(0, 0, 0, ${opExpanded})`);
		root.style.setProperty("--bloom-bg-expanded", `rgba(0, 0, 0, ${opExpanded})`);
		root.style.setProperty("--yuki-text", "#ffffff");
		root.style.setProperty("--bloom-text", "#ffffff");
		root.style.setProperty("--yuki-text-muted", "rgba(255, 255, 255, 0.65)");
		root.style.setProperty("--bloom-text-muted", "rgba(255, 255, 255, 0.65)");
		root.style.setProperty("--yuki-border", "rgba(255, 255, 255, 0.12)");
		root.style.setProperty("--bloom-border", "rgba(255, 255, 255, 0.12)");
		root.style.setProperty("--yuki-group-bg", "rgba(255, 255, 255, 0.05)");
		root.style.setProperty("--bloom-group-bg", "rgba(255, 255, 255, 0.05)");
		root.style.setProperty("--yuki-accent", "#007aff");
		root.style.setProperty("--bloom-accent", "#007aff");
		root.style.setProperty("--yuki-accent-soft", "rgba(0, 122, 255, 0.2)");
		root.style.setProperty("--bloom-accent-soft", "rgba(0, 122, 255, 0.2)");
		root.style.setProperty("--yuki-scrollbar-thumb", "rgba(255, 255, 255, 0.15)");
		root.style.setProperty("--bloom-scrollbar-thumb", "rgba(255, 255, 255, 0.15)");
		root.style.setProperty("--water-track-color", "rgba(255, 255, 255, 0.20)");
		root.style.setProperty("--todo-item-bg", "rgba(255, 255, 255, 0.08)");
		root.style.setProperty("--todo-item-border", "rgba(255, 255, 255, 0.14)");
		root.style.setProperty("--todo-item-hover", "rgba(255, 255, 255, 0.13)");
		root.style.setProperty("--todo-btn-clear-bg", "rgba(255, 255, 255, 0.12)");
		root.style.setProperty("--todo-btn-clear-text", "rgba(255, 255, 255, 0.85)");
		root.style.setProperty("--todo-btn-clear-border", "rgba(255, 255, 255, 0.12)");
		root.classList.add("dark-mode");
		root.classList.remove("light-mode");
		root.classList.add("theme-dark");
		root.classList.remove("theme-light", "theme-custom", "theme-adaptive", "theme-pink");
	}
}

export function resolveMascotEyeColor(mode?: string | null, customColor?: string | null): string {
	const eyeMode = mode ?? localStorage.getItem("yuki-mascot-eye-color-mode") ?? "blue";
	const custom = customColor ?? localStorage.getItem("yuki-mascot-eye-custom-color") ?? "#00E5FF";

	if (eyeMode === "white") {
		return "#FFFFFF";
	} else if (eyeMode === "custom") {
		return custom || "#00E5FF";
	}
	return "#00E5FF";
}

export function applyMascotEyeColor(mode?: string | null, customColor?: string | null) {
	const color = resolveMascotEyeColor(mode, customColor);
	document.documentElement.style.setProperty("--yuki-eye-color", color);
}

export function applyNotchTextColors(
	notchColor?: string | null,
	batteryColor?: string | null,
	shelfColor?: string | null,
	urgencyColor?: string | null
) {
	const root = document.documentElement;
	const n = notchColor ?? localStorage.getItem("yuki-notch-text-color") ?? "";
	const b = batteryColor ?? localStorage.getItem("yuki-battery-text-color") ?? "";
	const s = shelfColor ?? localStorage.getItem("yuki-shelf-text-color") ?? "";
	const u = urgencyColor ?? localStorage.getItem("yuki-urgency-text-color") ?? "";

	if (n && n.trim()) {
		root.style.setProperty("--yuki-notch-text-color", n.trim());
	} else {
		root.style.removeProperty("--yuki-notch-text-color");
	}

	if (b && b.trim()) {
		root.style.setProperty("--yuki-battery-text-color", b.trim());
	} else {
		root.style.removeProperty("--yuki-battery-text-color");
	}

	if (s && s.trim()) {
		root.style.setProperty("--yuki-shelf-text-color", s.trim());
	} else {
		root.style.removeProperty("--yuki-shelf-text-color");
	}

	if (u && u.trim()) {
		root.style.setProperty("--yuki-urgency-text-color", u.trim());
	} else {
		root.style.removeProperty("--yuki-urgency-text-color");
	}
}

/** Text colour for synced lyric lines (compact pill + expanded Nusa view). */
export function applyLyricsTextColor(color?: string | null) {
	const root = document.documentElement;
	const l = color ?? localStorage.getItem("yuki-lyrics-text-color") ?? "";
	if (l && l.trim()) {
		root.style.setProperty("--yuki-lyrics-text", l.trim());
	} else {
		root.style.removeProperty("--yuki-lyrics-text");
	}
}

export function initTheme() {
	const syncMode = localStorage.getItem("yuki-theme-mode") || "dark";
	const syncColor = localStorage.getItem("yuki-theme-color") || "#007aff";
	const syncOpacityVal = localStorage.getItem("yuki-theme-opacity");
	const syncOpacity = syncOpacityVal !== null ? parseFloat(syncOpacityVal) : 0.8;
	const syncSaturationVal = localStorage.getItem("yuki-theme-saturation");
	const syncSaturation = syncSaturationVal !== null ? parseFloat(syncSaturationVal) : 0.5;
	const syncBrightnessVal = localStorage.getItem("yuki-theme-brightness");
	const syncBrightness = syncBrightnessVal !== null ? parseFloat(syncBrightnessVal) : 0.15;

	// Fast synchronous draw using cached localStorage
	applyTheme(syncMode, syncColor, syncOpacity, syncSaturation, syncBrightness);
	applyMascotEyeColor();
	applyNotchTextColors();
	applyLyricsTextColor();

	// Sync settings.json in background to avoid flickers
	invoke<Record<string, any>>("load_settings")
		.then(async (settings) => {
			// Don't write a stale mirror value back while the window reloads.
			if (await reloadIfMirrorWasStale(settings)) return;
			const mode = settings["yuki-theme-mode"] ? String(settings["yuki-theme-mode"]) : syncMode;
			const color = settings["yuki-theme-color"] ? String(settings["yuki-theme-color"]) : syncColor;
			const opacityVal = settings["yuki-theme-opacity"]
				? parseFloat(String(settings["yuki-theme-opacity"]))
				: syncOpacity;
			const saturationVal = settings["yuki-theme-saturation"]
				? parseFloat(String(settings["yuki-theme-saturation"]))
				: syncSaturation;
			const brightnessVal = settings["yuki-theme-brightness"]
				? parseFloat(String(settings["yuki-theme-brightness"]))
				: syncBrightness;

			const eyeColorMode = settings["yuki-mascot-eye-color-mode"]
				? String(settings["yuki-mascot-eye-color-mode"])
				: localStorage.getItem("yuki-mascot-eye-color-mode") || "blue";
			const eyeCustomColor = settings["yuki-mascot-eye-custom-color"]
				? String(settings["yuki-mascot-eye-custom-color"])
				: localStorage.getItem("yuki-mascot-eye-custom-color") || "#00E5FF";

			localStorage.setItem("yuki-mascot-eye-color-mode", eyeColorMode);
			localStorage.setItem("yuki-mascot-eye-custom-color", eyeCustomColor);
			applyMascotEyeColor(eyeColorMode, eyeCustomColor);

			const notchTextColor =
				settings["yuki-notch-text-color"] !== undefined
					? String(settings["yuki-notch-text-color"])
					: localStorage.getItem("yuki-notch-text-color") || "";
			const batteryTextColor =
				settings["yuki-battery-text-color"] !== undefined
					? String(settings["yuki-battery-text-color"])
					: localStorage.getItem("yuki-battery-text-color") || "";
			const shelfTextColor =
				settings["yuki-shelf-text-color"] !== undefined
					? String(settings["yuki-shelf-text-color"])
					: localStorage.getItem("yuki-shelf-text-color") || "";
			const urgencyTextColor =
				settings["yuki-urgency-text-color"] !== undefined
					? String(settings["yuki-urgency-text-color"])
					: localStorage.getItem("yuki-urgency-text-color") || "";
			const lyricsTextColor =
				settings["yuki-lyrics-text-color"] !== undefined
					? String(settings["yuki-lyrics-text-color"])
					: localStorage.getItem("yuki-lyrics-text-color") || "";

			localStorage.setItem("yuki-notch-text-color", notchTextColor);
			localStorage.setItem("yuki-battery-text-color", batteryTextColor);
			localStorage.setItem("yuki-shelf-text-color", shelfTextColor);
			localStorage.setItem("yuki-urgency-text-color", urgencyTextColor);
			localStorage.setItem("yuki-lyrics-text-color", lyricsTextColor);
			applyNotchTextColors(notchTextColor, batteryTextColor, shelfTextColor, urgencyTextColor);
			applyLyricsTextColor(lyricsTextColor);

			if (
				mode !== syncMode ||
				color !== syncColor ||
				opacityVal !== syncOpacity ||
				saturationVal !== syncSaturation ||
				brightnessVal !== syncBrightness
			) {
				localStorage.setItem("yuki-theme-mode", mode);
				localStorage.setItem("yuki-theme-color", color);
				localStorage.setItem("yuki-theme-opacity", String(opacityVal));
				localStorage.setItem("yuki-theme-saturation", String(saturationVal));
				localStorage.setItem("yuki-theme-brightness", String(brightnessVal));
				applyTheme(mode, color, opacityVal, saturationVal, brightnessVal);
			}
		})
		.catch(console.error);

	// Helper: read all theme values from localStorage and apply
	const applyThemeFromStorage = (overrides?: Record<string, any>) => {
		const mode =
			overrides?.["yuki-theme-mode"] ?? localStorage.getItem("yuki-theme-mode") ?? "dark";
		const color =
			overrides?.["yuki-theme-color"] ?? localStorage.getItem("yuki-theme-color") ?? "#007aff";
		const opacityRaw =
			overrides?.["yuki-theme-opacity"] ?? localStorage.getItem("yuki-theme-opacity");
		const opacity =
			opacityRaw !== null && opacityRaw !== undefined ? parseFloat(String(opacityRaw)) : 0.8;
		const saturationRaw =
			overrides?.["yuki-theme-saturation"] ?? localStorage.getItem("yuki-theme-saturation");
		const saturation =
			saturationRaw !== null && saturationRaw !== undefined
				? parseFloat(String(saturationRaw))
				: 0.5;
		const brightnessRaw =
			overrides?.["yuki-theme-brightness"] ?? localStorage.getItem("yuki-theme-brightness");
		const brightness =
			brightnessRaw !== null && brightnessRaw !== undefined
				? parseFloat(String(brightnessRaw))
				: 0.15;
		applyTheme(mode, color, opacity, saturation, brightness);

		const eyeMode =
			overrides?.["yuki-mascot-eye-color-mode"] ??
			localStorage.getItem("yuki-mascot-eye-color-mode");
		const eyeCustom =
			overrides?.["yuki-mascot-eye-custom-color"] ??
			localStorage.getItem("yuki-mascot-eye-custom-color");
		applyMascotEyeColor(eyeMode, eyeCustom);

		const notchTextColor =
			overrides?.["yuki-notch-text-color"] ?? localStorage.getItem("yuki-notch-text-color");
		const batteryTextColor =
			overrides?.["yuki-battery-text-color"] ?? localStorage.getItem("yuki-battery-text-color");
		const shelfTextColor =
			overrides?.["yuki-shelf-text-color"] ?? localStorage.getItem("yuki-shelf-text-color");
		const urgencyTextColor =
			overrides?.["yuki-urgency-text-color"] ?? localStorage.getItem("yuki-urgency-text-color");
		applyNotchTextColors(notchTextColor, batteryTextColor, shelfTextColor, urgencyTextColor);

		const lyricsTextColor =
			overrides?.["yuki-lyrics-text-color"] ?? localStorage.getItem("yuki-lyrics-text-color");
		applyLyricsTextColor(lyricsTextColor);
	};

	const yukiThemeKeys = [
		"yuki-theme-mode",
		"yuki-theme-color",
		"yuki-theme-opacity",
		"yuki-theme-saturation",
		"yuki-theme-brightness",
		"yuki-mascot-eye-color-mode",
		"yuki-mascot-eye-custom-color",
		"yuki-notch-text-color",
		"yuki-battery-text-color",
		"yuki-shelf-text-color",
		"yuki-urgency-text-color",
		"yuki-lyrics-text-color"
	];

	// Listen to setting changes broadcasted from settings window
	const settingsPromise = listen<{ key: string; value: any }>("settings-changed", (event) => {
		const { key, value } = event.payload;
		if (yukiThemeKeys.includes(key)) {
			if (value !== null && value !== undefined) {
				try {
					localStorage.setItem(key, String(value));
				} catch (e) {
					console.warn("Failed to update localStorage:", e);
				}
			}
			applyThemeFromStorage({ [key]: value });
		}
	});

	// Listen to system accent color updates in case of adaptive theme
	const accentPromise = listen<string>("system-accent-changed", (event) => {
		const currentMode = localStorage.getItem("yuki-theme-mode") || "dark";
		if (currentMode === "adaptive") {
			const opacity = parseFloat(localStorage.getItem("yuki-theme-opacity") || "0.80");
			const saturation = parseFloat(localStorage.getItem("yuki-theme-saturation") || "0.50");
			const brightness = parseFloat(localStorage.getItem("yuki-theme-brightness") || "0.15");
			applyTheme("adaptive", event.payload, opacity, saturation, brightness);
		}
	});

	// Listen to external edits (e.g. settings.json edited outside the app)
	const externalPromise = listen<{ key: string; value: any }>(
		"settings-external-changed",
		(event) => {
			const { key, value } = event.payload;
			if (yukiThemeKeys.includes(key)) {
				if (value !== null && value !== undefined) {
					try {
						localStorage.setItem(key, String(value));
					} catch (e) {
						console.warn("Failed to update localStorage:", e);
					}
				}
				applyThemeFromStorage({ [key]: value });
			}
		}
	);

	return () => {
		settingsPromise.then((f) => f());
		accentPromise.then((f) => f());
		externalPromise.then((f) => f());
	};
}
