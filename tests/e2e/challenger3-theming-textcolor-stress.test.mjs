/**
 * ADVERSARIAL STRESS TEST SUITE — CHALLENGER v7-2
 * Focus:
 * 1. Theming Synchronization (R1) across all 5 modes (dark, light, pink, custom, adaptive)
 *    and cascading of --bloom-accent / --bloom-accent-soft onto companion notches.
 * 2. Independent Text Color Customization (R2) across all 4 keys, testing edge cases
 *    (empty string, lowercase/uppercase hex, reset to Auto, prefixing, fallbacks).
 * 3. Cross-feature mutation fuzzing and state isolation under heavy concurrency.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// ── DOM & Browser Simulation Helpers ──

class MockClassList {
	constructor() {
		this._classes = new Set();
	}
	add(...tokens) {
		for (const t of tokens) if (t) this._classes.add(t);
	}
	remove(...tokens) {
		for (const t of tokens) if (t) this._classes.delete(t);
	}
	contains(token) {
		return this._classes.has(token);
	}
	toArray() {
		return Array.from(this._classes);
	}
}

class MockStyleDeclaration {
	constructor() {
		this._properties = new Map();
	}
	setProperty(prop, value) {
		this._properties.set(prop, String(value));
	}
	removeProperty(prop) {
		this._properties.delete(prop);
	}
	getPropertyValue(prop) {
		return this._properties.get(prop) || "";
	}
	hasProperty(prop) {
		return this._properties.has(prop);
	}
	toObject() {
		return Object.fromEntries(this._properties.entries());
	}
	clear() {
		this._properties.clear();
	}
}

class MockDocumentRoot {
	constructor() {
		this.style = new MockStyleDeclaration();
		this.classList = new MockClassList();
	}
}

class MockLocalStorage {
	constructor(initial = {}) {
		this._data = new Map(Object.entries(initial));
	}
	getItem(key) {
		return this._data.has(key) ? this._data.get(key) : null;
	}
	setItem(key, value) {
		this._data.set(String(key), String(value));
	}
	removeItem(key) {
		this._data.delete(String(key));
	}
	clear() {
		this._data.clear();
	}
	dump() {
		return Object.fromEntries(this._data.entries());
	}
}

// ── Pure-Function Theme Engine Replica (Mirroring src/theme.ts) ──

function hexToRgba(hex, alpha) {
	hex = hex.replace("#", "");
	if (hex.length === 3) {
		hex = hex
			.split("")
			.map((c) => c + c)
			.join("");
	}
	const r = parseInt(hex.substring(0, 2), 16) || 0;
	const g = parseInt(hex.substring(2, 4), 16) || 0;
	const b = parseInt(hex.substring(4, 6), 16) || 0;
	return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function hexToHsl(hex) {
	hex = hex.replace("#", "");
	if (hex.length === 3) {
		hex = hex
			.split("")
			.map((c) => c + c)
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

function hslToHex(h, s, l) {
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

	const toHex = (val) => {
		const hexVal = Math.round((val + m) * 255).toString(16);
		return hexVal.length === 1 ? "0" + hexVal : hexVal;
	};

	return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function isColorLight(hex) {
	hex = hex.replace("#", "");
	if (hex.length === 3) {
		hex = hex
			.split("")
			.map((c) => c + c)
			.join("");
	}
	const r = parseInt(hex.substring(0, 2), 16) || 0;
	const g = parseInt(hex.substring(2, 4), 16) || 0;
	const b = parseInt(hex.substring(4, 6), 16) || 0;
	const hsp = Math.sqrt(0.299 * (r * r) + 0.587 * (g * g) + 0.114 * (b * b));
	return hsp > 155;
}

function applyThemeToRoot(
	root,
	mode,
	customColor,
	opacity = 0.8,
	saturation = 0.5,
	brightness = 0.15,
	mockAdaptiveAccent = "#9333ea"
) {
	const op = opacity;
	const opExpanded = Math.min(1.0, opacity + 0.12);

	if (mode === "pink") {
		root.style.setProperty("--bloom-bg", `rgba(236, 72, 153, ${op})`);
		root.style.setProperty("--bloom-bg-expanded", `rgba(219, 39, 119, ${opExpanded})`);
		root.style.setProperty("--bloom-text", "#ffffff");
		root.style.setProperty("--bloom-text-muted", "rgba(255, 255, 255, 0.82)");
		root.style.setProperty("--bloom-border", "rgba(255, 255, 255, 0.22)");
		root.style.setProperty("--bloom-group-bg", "rgba(255, 255, 255, 0.16)");
		root.style.setProperty("--bloom-accent", "#f472b6");
		root.style.setProperty("--bloom-accent-soft", "rgba(244, 114, 182, 0.28)");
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
		root.style.setProperty("--bloom-bg", `rgba(255, 255, 255, ${op})`);
		root.style.setProperty("--bloom-bg-expanded", `rgba(245, 245, 247, ${opExpanded})`);
		root.style.setProperty("--bloom-text", "#1c1c1e");
		root.style.setProperty("--bloom-text-muted", "rgba(28, 28, 30, 0.68)");
		root.style.setProperty("--bloom-border", "rgba(0, 0, 0, 0.12)");
		root.style.setProperty("--bloom-group-bg", "rgba(0, 0, 0, 0.05)");
		root.style.setProperty("--bloom-accent", "#007aff");
		root.style.setProperty("--bloom-accent-soft", "rgba(0, 122, 255, 0.15)");
		root.style.setProperty("--bloom-scrollbar-thumb", "rgba(0, 0, 0, 0.15)");
		root.style.setProperty("--water-track-color", "rgba(0, 0, 0, 0.16)");
		root.style.setProperty("--todo-item-bg", "rgba(0, 0, 0, 0.05)");
		root.style.setProperty("--todo-item-border", "rgba(0, 0, 0, 0.12)");
		root.style.setProperty("--todo-item-hover", "rgba(0, 0, 0, 0.09)");
		root.style.setProperty("--todo-btn-clear-bg", "rgba(0, 0, 0, 0.07)");
		root.style.setProperty("--todo-btn-clear-text", "#1c1c1e");
		root.style.setProperty("--todo-btn-clear-border", "rgba(0, 0, 0, 0.12)");
		root.classList.add("light-mode", "theme-light");
		root.classList.remove(
			"dark-mode",
			"theme-dark",
			"theme-custom",
			"theme-adaptive",
			"theme-pink"
		);
	} else if (mode === "custom") {
		const hsl = hexToHsl(customColor);
		hsl.s = saturation * 100;
		hsl.l = brightness * 100;
		const finalBgColor = hslToHex(hsl.h, hsl.s, hsl.l);
		const isLight = isColorLight(finalBgColor);

		root.style.setProperty("--bloom-bg", hexToRgba(finalBgColor, op));
		root.style.setProperty("--bloom-bg-expanded", hexToRgba(finalBgColor, opExpanded));
		root.style.setProperty("--bloom-text", isLight ? "#1c1c1e" : "#ffffff");
		root.style.setProperty(
			"--bloom-text-muted",
			isLight ? "rgba(28, 28, 30, 0.68)" : "rgba(255, 255, 255, 0.68)"
		);
		root.style.setProperty(
			"--bloom-border",
			isLight ? "rgba(0, 0, 0, 0.14)" : "rgba(255, 255, 255, 0.14)"
		);
		root.style.setProperty(
			"--bloom-group-bg",
			isLight ? "rgba(0, 0, 0, 0.06)" : "rgba(255, 255, 255, 0.06)"
		);
		root.style.setProperty("--bloom-accent", customColor);
		root.style.setProperty("--bloom-accent-soft", hexToRgba(customColor, 0.22));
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
		const accentHex = mockAdaptiveAccent;
		const hsl = hexToHsl(accentHex);
		hsl.s = saturation * 100;
		hsl.l = brightness * 100;
		const finalBgColor = hslToHex(hsl.h, hsl.s, hsl.l);
		const isLight = isColorLight(finalBgColor);

		root.style.setProperty("--bloom-bg", hexToRgba(finalBgColor, op));
		root.style.setProperty("--bloom-bg-expanded", hexToRgba(finalBgColor, opExpanded));
		root.style.setProperty("--bloom-text", isLight ? "#1c1c1e" : "#ffffff");
		root.style.setProperty(
			"--bloom-text-muted",
			isLight ? "rgba(28, 28, 30, 0.68)" : "rgba(255, 255, 255, 0.68)"
		);
		root.style.setProperty(
			"--bloom-border",
			isLight ? "rgba(0, 0, 0, 0.14)" : "rgba(255, 255, 255, 0.14)"
		);
		root.style.setProperty(
			"--bloom-group-bg",
			isLight ? "rgba(0, 0, 0, 0.06)" : "rgba(255, 255, 255, 0.06)"
		);
		root.style.setProperty("--bloom-accent", accentHex);
		root.style.setProperty("--bloom-accent-soft", hexToRgba(accentHex, 0.22));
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
	} else {
		// dark / default
		root.style.setProperty("--bloom-bg", `rgba(0, 0, 0, ${op})`);
		root.style.setProperty("--bloom-bg-expanded", `rgba(0, 0, 0, ${opExpanded})`);
		root.style.setProperty("--bloom-text", "#ffffff");
		root.style.setProperty("--bloom-text-muted", "rgba(255, 255, 255, 0.65)");
		root.style.setProperty("--bloom-border", "rgba(255, 255, 255, 0.12)");
		root.style.setProperty("--bloom-group-bg", "rgba(255, 255, 255, 0.05)");
		root.style.setProperty("--bloom-accent", "#007aff");
		root.style.setProperty("--bloom-accent-soft", "rgba(0, 122, 255, 0.2)");
		root.style.setProperty("--bloom-scrollbar-thumb", "rgba(255, 255, 255, 0.15)");
		root.style.setProperty("--water-track-color", "rgba(255, 255, 255, 0.20)");
		root.style.setProperty("--todo-item-bg", "rgba(255, 255, 255, 0.08)");
		root.style.setProperty("--todo-item-border", "rgba(255, 255, 255, 0.14)");
		root.style.setProperty("--todo-item-hover", "rgba(255, 255, 255, 0.13)");
		root.style.setProperty("--todo-btn-clear-bg", "rgba(255, 255, 255, 0.12)");
		root.style.setProperty("--todo-btn-clear-text", "rgba(255, 255, 255, 0.85)");
		root.style.setProperty("--todo-btn-clear-border", "rgba(255, 255, 255, 0.12)");
		root.classList.add("dark-mode", "theme-dark");
		root.classList.remove(
			"light-mode",
			"theme-light",
			"theme-custom",
			"theme-adaptive",
			"theme-pink"
		);
	}
}

function applyNotchTextColorsToRoot(
	root,
	notchColor,
	batteryColor,
	shelfColor,
	urgencyColor,
	storage = null
) {
	const n = notchColor ?? storage?.getItem("bloom-notch-text-color") ?? "";
	const b = batteryColor ?? storage?.getItem("bloom-battery-text-color") ?? "";
	const s = shelfColor ?? storage?.getItem("bloom-shelf-text-color") ?? "";
	const u = urgencyColor ?? storage?.getItem("bloom-urgency-text-color") ?? "";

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

// ── TextColorControl Input Logic Simulation ──

function simulateTextInputChange(rawInput) {
	const trimmed = rawInput.trim();
	if (trimmed === "" || trimmed.toLowerCase() === "auto") {
		return { outputColor: "", displayInput: rawInput };
	}
	let formatted = trimmed;
	if (!formatted.startsWith("#")) {
		formatted = "#" + formatted;
	}
	if (/^#[0-9A-Fa-f]{6}$/.test(formatted)) {
		return { outputColor: formatted, displayInput: rawInput };
	}
	return { outputColor: null, displayInput: rawInput }; // invalid mid-type
}

function simulateTextInputBlur(textInput, currentValue) {
	const trimmed = textInput.trim();
	if (!trimmed || trimmed.toLowerCase() === "auto") {
		return { outputColor: "", displayInput: "" };
	}
	let formatted = trimmed;
	if (!formatted.startsWith("#")) {
		formatted = "#" + formatted;
	}
	if (/^#[0-9A-Fa-f]{6}$/.test(formatted)) {
		return { outputColor: formatted, displayInput: formatted.toUpperCase() };
	}
	// Revert
	return {
		outputColor: currentValue || "",
		displayInput: currentValue ? currentValue.toUpperCase() : ""
	};
}

// ============================================================================
// SUITE 1: Theming Synchronization Across All Modes (R1)
// ============================================================================

test("Challenger Suite 1: Theming Synchronization (R1)", async (t) => {
	const root = new MockDocumentRoot();

	await t.test("1.1: Mode switching across all 5 modes sets exact variables and classList", () => {
		// 1. Dark mode
		applyThemeToRoot(root, "dark", "#007aff", 0.8, 0.5, 0.15);
		assert.equal(root.style.getPropertyValue("--bloom-accent"), "#007aff");
		assert.equal(root.style.getPropertyValue("--bloom-accent-soft"), "rgba(0, 122, 255, 0.2)");
		assert.equal(root.classList.contains("theme-dark"), true);
		assert.equal(root.classList.contains("dark-mode"), true);
		assert.equal(root.classList.contains("light-mode"), false);

		// 2. Light mode
		applyThemeToRoot(root, "light", "#007aff", 0.85, 0.5, 0.15);
		assert.equal(root.style.getPropertyValue("--bloom-accent"), "#007aff");
		assert.equal(root.style.getPropertyValue("--bloom-accent-soft"), "rgba(0, 122, 255, 0.15)");
		assert.equal(root.classList.contains("theme-light"), true);
		assert.equal(root.classList.contains("light-mode"), true);
		assert.equal(root.classList.contains("dark-mode"), false);

		// 3. Pink mode
		applyThemeToRoot(root, "pink", "#007aff", 0.8, 0.5, 0.15);
		assert.equal(root.style.getPropertyValue("--bloom-accent"), "#f472b6");
		assert.equal(root.style.getPropertyValue("--bloom-accent-soft"), "rgba(244, 114, 182, 0.28)");
		assert.equal(
			root.style.getPropertyValue("--bloom-text"),
			"#ffffff",
			"Pink text must be white for readability"
		);
		assert.equal(root.classList.contains("theme-pink"), true);
		assert.equal(root.classList.contains("dark-mode"), true);
		assert.equal(root.classList.contains("light-mode"), false);

		// 4. Custom mode (e.g. emerald #10b981)
		applyThemeToRoot(root, "custom", "#10b981", 0.8, 0.6, 0.2);
		assert.equal(root.style.getPropertyValue("--bloom-accent"), "#10b981");
		assert.equal(root.style.getPropertyValue("--bloom-accent-soft"), "rgba(16, 185, 129, 0.22)");
		assert.equal(root.classList.contains("theme-custom"), true);

		// 5. Adaptive mode
		applyThemeToRoot(root, "adaptive", "#007aff", 0.8, 0.5, 0.15, "#e11d48");
		assert.equal(root.style.getPropertyValue("--bloom-accent"), "#e11d48");
		assert.equal(root.style.getPropertyValue("--bloom-accent-soft"), "rgba(225, 29, 72, 0.22)");
		assert.equal(root.classList.contains("theme-adaptive"), true);
	});

	await t.test(
		"1.2: When active theme is pink (#f472b6), companion notch borders and glow are pink",
		() => {
			applyThemeToRoot(root, "pink", "#007aff");
			const accent = root.style.getPropertyValue("--bloom-accent");
			const accentSoft = root.style.getPropertyValue("--bloom-accent-soft");

			assert.equal(accent, "#f472b6", "Active pink theme must set --bloom-accent to #f472b6");
			assert.equal(
				accentSoft,
				"rgba(244, 114, 182, 0.28)",
				"Active pink theme must set --bloom-accent-soft to rgba(244, 114, 182, 0.28)"
			);

			// Companion notch CSS rules cascade resolution
			const companionBorder = `1.5px solid ${accent}`;
			const companionBaseShadow = `0 0 10px ${accentSoft}`;
			const companionHoverShadow = `0 0 14px ${accentSoft}`;
			const urgentDotGlow = `0 0 6px ${accentSoft}`;

			assert.equal(companionBorder, "1.5px solid #f472b6", "Companion border resolves to pink");
			assert.equal(
				companionBaseShadow,
				"0 0 10px rgba(244, 114, 182, 0.28)",
				"Base glow resolves to pink soft rgba"
			);
			assert.equal(
				companionHoverShadow,
				"0 0 14px rgba(244, 114, 182, 0.28)",
				"Hover glow resolves to pink soft rgba"
			);
			assert.equal(
				urgentDotGlow,
				"0 0 6px rgba(244, 114, 182, 0.28)",
				"Urgent dot glow resolves to pink soft rgba"
			);
		}
	);

	await t.test(
		"1.3: Fuzz 500 rapid theme switches across random modes, opacities, and saturation",
		() => {
			const modes = ["dark", "light", "pink", "custom", "adaptive"];
			const testHexes = [
				"#ff0055",
				"#00ffff",
				"#ffbb00",
				"#123456",
				"#ffffff",
				"#000000",
				"#f472b6"
			];

			for (let i = 0; i < 500; i++) {
				const mode = modes[i % modes.length];
				const customColor = testHexes[i % testHexes.length];
				const opacity = 0.1 + (i % 19) * 0.05; // 0.1 to 1.0
				const saturation = (i % 50) / 50;
				const brightness = (i % 50) / 50;

				applyThemeToRoot(root, mode, customColor, opacity, saturation, brightness, "#8b5cf6");

				const accent = root.style.getPropertyValue("--bloom-accent");
				const accentSoft = root.style.getPropertyValue("--bloom-accent-soft");

				assert.ok(accent.length > 0, `Step ${i}: --bloom-accent must not be empty`);
				assert.ok(
					accentSoft.startsWith("rgba("),
					`Step ${i}: --bloom-accent-soft must be rgba(...)`
				);
				assert.ok(
					!accentSoft.includes("NaN"),
					`Step ${i}: --bloom-accent-soft must not contain NaN`
				);

				// Exactly 1 theme-* class present
				const themeClasses = root.classList.toArray().filter((c) => c.startsWith("theme-"));
				assert.equal(
					themeClasses.length,
					1,
					`Step ${i}: Must have exactly one theme-* class, found: ${themeClasses.join(", ")}`
				);
				assert.equal(themeClasses[0], `theme-${mode}`);

				// Exactly 1 mode class (dark-mode or light-mode)
				const isDark = root.classList.contains("dark-mode");
				const isLight = root.classList.contains("light-mode");
				assert.ok(
					(isDark && !isLight) || (!isDark && isLight),
					`Step ${i}: Must have exactly one of dark-mode or light-mode`
				);
			}
		}
	);
});

// ============================================================================
// SUITE 2: Companion Notch Cascade & CSS Specificity (R1)
// ============================================================================

test("Challenger Suite 2: Companion Notch Cascade & CSS Specificity (R1)", async (t) => {
	const appCssPath = path.resolve("src/App.css");
	const appCss = fs.readFileSync(appCssPath, "utf-8");

	await t.test(
		"2.1: App.css defines unified companion notch selector binding Shelf, Battery, and Urgency bubbles",
		() => {
			assert.ok(
				appCss.includes(".activity-bubble.shelf-bubble,"),
				"Contains .activity-bubble.shelf-bubble selector"
			);
			assert.ok(
				appCss.includes(".activity-bubble.battery-bubble,"),
				"Contains .activity-bubble.battery-bubble selector"
			);
			assert.ok(
				appCss.includes(".activity-bubble.urgent-task-bubble"),
				"Contains .activity-bubble.urgent-task-bubble selector"
			);
		}
	);

	await t.test(
		"2.2: Theme-driven capsule background with 9999px pill radius on companion notches",
		() => {
			// The bubbles take the notch surface colour (--bubble-bg); asserting a
			// literal "background: #000000;" only ever passed because an unrelated
			// lyrics rule happened to contain that string.
			assert.ok(
				/\.activity-bubble\.(shelf|battery|urgent-task)-bubble[^{]*\{[^}]*background:\s*var\(--bubble-bg\)/s.test(
					appCss
				),
				"Companion notches inherit the notch surface colour via var(--bubble-bg)"
			);
			assert.ok(
				appCss.includes("border-radius: 9999px;"),
				"Companion notches have 9999px pill border-radius"
			);
		}
	);

	await t.test(
		"2.3: Border and glow dynamically bind to --bloom-accent and --bloom-accent-soft",
		() => {
			assert.ok(
				appCss.includes("border: 1.5px solid var(--bloom-accent, #007aff);"),
				"Border is 1.5px solid var(--bloom-accent, #007aff)"
			);
			assert.ok(
				appCss.includes("box-shadow: 0 0 10px var(--bloom-accent-soft, rgba(0, 122, 255, 0.2));"),
				"Base box-shadow is 0 0 10px var(--bloom-accent-soft, ...)"
			);
			assert.ok(
				appCss.includes("box-shadow: 0 0 14px var(--bloom-accent-soft, rgba(0, 122, 255, 0.35));"),
				"Hover box-shadow is 0 0 14px var(--bloom-accent-soft, ...)"
			);
		}
	);

	await t.test(
		"2.4: Absence of legacy green circular ring (#32D74B) and .battery-chart-svg",
		() => {
			assert.ok(
				!appCss.includes(".battery-chart-svg"),
				"Must NOT contain .battery-chart-svg in App.css"
			);
			assert.ok(!appCss.includes("#32D74B"), "Must NOT contain #32D74B stroke/border in App.css");
		}
	);

	await t.test("2.5: Shelf icon and Urgency status dot cascade with active theme accent", () => {
		assert.ok(
			appCss.includes("color: var(--bloom-accent, #007aff);"),
			"Shelf icon uses var(--bloom-accent, #007aff)"
		);
		assert.ok(
			appCss.includes("box-shadow: 0 0 6px var(--bloom-accent-soft, rgba(0, 122, 255, 0.3));"),
			"Urgent task dot uses var(--bloom-accent-soft, ...)"
		);
	});
});

// ============================================================================
// SUITE 3: Independent Text Color Customization (R2)
// ============================================================================

test("Challenger Suite 3: Independent Text Color Customization (R2)", async (t) => {
	const root = new MockDocumentRoot();
	const storage = new MockLocalStorage();

	await t.test("3.1: All 4 keys set individual CSS custom properties without cross-talk", () => {
		// Apply distinct colors to all 4
		applyNotchTextColorsToRoot(root, "#FF0077", "#00FFCC", "#FFAA00", "#A855F7", storage);

		assert.equal(root.style.getPropertyValue("--yuki-notch-text-color"), "#FF0077");
		assert.equal(root.style.getPropertyValue("--yuki-battery-text-color"), "#00FFCC");
		assert.equal(root.style.getPropertyValue("--yuki-shelf-text-color"), "#FFAA00");
		assert.equal(root.style.getPropertyValue("--yuki-urgency-text-color"), "#A855F7");
	});

	await t.test("3.2: Edge Cases — Empty string resets property and enables CSS fallback", () => {
		// Reset notch text only
		applyNotchTextColorsToRoot(root, "", "#00FFCC", "#FFAA00", "#A855F7", storage);

		assert.equal(
			root.style.hasProperty("--yuki-notch-text-color"),
			false,
			"Empty notch color must remove property"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-battery-text-color"),
			"#00FFCC",
			"Battery color preserved"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-shelf-text-color"),
			"#FFAA00",
			"Shelf color preserved"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-urgency-text-color"),
			"#A855F7",
			"Urgency color preserved"
		);
	});

	await t.test("3.3: Edge Cases — Whitespace string is trimmed and treated as empty", () => {
		applyNotchTextColorsToRoot(root, "   ", "  #123456  ", "", null, storage);

		assert.equal(
			root.style.hasProperty("--yuki-notch-text-color"),
			false,
			"Whitespace must be removed"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-battery-text-color"),
			"#123456",
			"Trimmed hex set correctly"
		);
	});

	await t.test("3.4: Edge Cases — Lowercase vs uppercase hex handling", () => {
		applyNotchTextColorsToRoot(root, "#abcdef", "#ABCDEF", "#1a2b3c", "#4D5E6F", storage);

		assert.equal(root.style.getPropertyValue("--yuki-notch-text-color"), "#abcdef");
		assert.equal(root.style.getPropertyValue("--yuki-battery-text-color"), "#ABCDEF");
		assert.equal(root.style.getPropertyValue("--yuki-shelf-text-color"), "#1a2b3c");
		assert.equal(root.style.getPropertyValue("--yuki-urgency-text-color"), "#4D5E6F");
	});

	await t.test(
		"3.5: TextColorControl Input Logic Simulation (Typing, Auto, Blur, Prefixing)",
		() => {
			// 1. Typing lowercase without hash
			const res1 = simulateTextInputChange("abcdef");
			assert.equal(res1.outputColor, "#abcdef", "Auto-prefixes # on 6-char hex");

			// 2. Typing 'auto' or 'Auto'
			const res2 = simulateTextInputChange("auto");
			assert.equal(res2.outputColor, "", "Typing 'auto' outputs empty string");
			const res3 = simulateTextInputChange("Auto");
			assert.equal(res3.outputColor, "", "Typing 'Auto' outputs empty string");

			// 3. Typing incomplete hex mid-type
			const res4 = simulateTextInputChange("#abc");
			assert.equal(
				res4.outputColor,
				null,
				"Incomplete 3-char hex does not trigger onChange immediately"
			);

			// 4. Blur on invalid hex reverts to current value
			const blurRes1 = simulateTextInputBlur("#abc", "#FF0077");
			assert.equal(blurRes1.outputColor, "#FF0077", "Blur on invalid hex reverts to currentValue");
			assert.equal(blurRes1.displayInput, "#FF0077");

			// 5. Blur on empty or 'auto' clears
			const blurRes2 = simulateTextInputBlur("auto", "#FF0077");
			assert.equal(blurRes2.outputColor, "");
			assert.equal(blurRes2.displayInput, "");

			// 6. Blur on valid hex without hash prefixes and uppercases display
			const blurRes3 = simulateTextInputBlur("00e5ff", "");
			assert.equal(blurRes3.outputColor, "#00e5ff");
			assert.equal(blurRes3.displayInput, "#00E5FF");
		}
	);

	await t.test("3.6: Fallback behavior in CSS when custom property is unset", () => {
		const appCssPath = path.resolve("src/App.css");
		const appCss = fs.readFileSync(appCssPath, "utf-8");

		// Check App.css fallback syntax
		assert.ok(
			appCss.includes("color: var(--yuki-notch-text-color, var(--bloom-text, white));"),
			"Notch text falls back to var(--bloom-text, white)"
		);
		assert.ok(
			appCss.includes("color: var(--yuki-shelf-text-color, var(--bloom-text, white));"),
			"Shelf text falls back to var(--bloom-text, white)"
		);
		assert.ok(
			appCss.includes("color: var(--yuki-battery-text-color, #ffffff);"),
			"Battery text falls back to #ffffff"
		);
		assert.ok(
			appCss.includes("color: var(--yuki-urgency-text-color, #ffffff);"),
			"Urgency text falls back to #ffffff"
		);
	});
});

// ============================================================================
// SUITE 4: Cross-Feature State Isolation & Stress Combinations
// ============================================================================

test("Challenger Suite 4: Cross-Feature State Isolation & Stress Combinations", async (t) => {
	const root = new MockDocumentRoot();
	const storage = new MockLocalStorage();

	await t.test("4.1: Interplay of Pink Theme (#f472b6) + Custom Text Colors", () => {
		// 1. Activate Pink Theme
		applyThemeToRoot(root, "pink", "#007aff");

		// 2. Customize text colors: Notch=Cyan, Battery=Green, Shelf=Yellow, Urgency=Red
		applyNotchTextColorsToRoot(root, "#00E5FF", "#32D74B", "#FBBF24", "#FF453A", storage);

		// Verify theme accent and glow
		assert.equal(root.style.getPropertyValue("--bloom-accent"), "#f472b6", "Border theme is pink");
		assert.equal(
			root.style.getPropertyValue("--bloom-accent-soft"),
			"rgba(244, 114, 182, 0.28)",
			"Glow is pink"
		);

		// Verify independent text colors
		assert.equal(
			root.style.getPropertyValue("--yuki-notch-text-color"),
			"#00E5FF",
			"Notch text is Cyan"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-battery-text-color"),
			"#32D74B",
			"Battery text is Green"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-shelf-text-color"),
			"#FBBF24",
			"Shelf text is Yellow"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-urgency-text-color"),
			"#FF453A",
			"Urgency text is Red"
		);

		// 3. Switch Theme to Light Mode: Text colors must NOT reset!
		applyThemeToRoot(root, "light", "#007aff");

		assert.equal(
			root.style.getPropertyValue("--bloom-accent"),
			"#007aff",
			"Theme accent changed to blue"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-notch-text-color"),
			"#00E5FF",
			"Notch text color preserved"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-battery-text-color"),
			"#32D74B",
			"Battery text color preserved"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-shelf-text-color"),
			"#FBBF24",
			"Shelf text color preserved"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-urgency-text-color"),
			"#FF453A",
			"Urgency text color preserved"
		);

		// 4. Reset Battery to Auto (empty string)
		applyNotchTextColorsToRoot(root, "#00E5FF", "", "#FBBF24", "#FF453A", storage);
		assert.equal(
			root.style.hasProperty("--yuki-battery-text-color"),
			false,
			"Battery text reset to fallback"
		);
		assert.equal(
			root.style.getPropertyValue("--yuki-notch-text-color"),
			"#00E5FF",
			"Notch text still custom"
		);
	});

	await t.test(
		"4.2: Concurrency Fuzzing: 1,000 rapid randomized mutations of Theme + Text Colors",
		() => {
			const modes = ["dark", "light", "pink", "custom", "adaptive"];
			const textPalettes = [
				"",
				"#FFFFFF",
				"#F472B6",
				"#00E5FF",
				"#32D74B",
				"#FBBF24",
				"#FF453A",
				"#123456",
				"#ABCDEF",
				"#abcdef",
				"   "
			];

			let currentNotch = "";
			let currentBattery = "";
			let currentShelf = "";
			let currentUrgency = "";

			for (let i = 0; i < 1000; i++) {
				const mode = modes[i % modes.length];
				const customThemeHex = textPalettes[i % textPalettes.length] || "#3b82f6";
				const opacity = 0.5 + (i % 10) * 0.05;

				// Randomly change 1 or more text colors
				const changeTarget = i % 5;
				if (changeTarget === 0) {
					currentNotch = textPalettes[(i * 3) % textPalettes.length];
				} else if (changeTarget === 1) {
					currentBattery = textPalettes[(i * 5) % textPalettes.length];
				} else if (changeTarget === 2) {
					currentShelf = textPalettes[(i * 7) % textPalettes.length];
				} else if (changeTarget === 3) {
					currentUrgency = textPalettes[(i * 11) % textPalettes.length];
				} else {
					// Change all
					currentNotch = textPalettes[i % textPalettes.length];
					currentBattery = textPalettes[(i + 1) % textPalettes.length];
					currentShelf = textPalettes[(i + 2) % textPalettes.length];
					currentUrgency = textPalettes[(i + 3) % textPalettes.length];
				}

				// Apply theme and text colors
				applyThemeToRoot(
					root,
					mode,
					customThemeHex.startsWith("#") ? customThemeHex : "#007aff",
					opacity
				);
				applyNotchTextColorsToRoot(
					root,
					currentNotch,
					currentBattery,
					currentShelf,
					currentUrgency,
					storage
				);

				// Verify Invariants:
				// Invariant 1: Theme classes valid
				assert.ok(root.classList.contains(`theme-${mode}`), `Step ${i}: Missing theme-${mode}`);

				// Invariant 2: Text properties match expectation
				const checkProperty = (val, propName) => {
					if (val && val.trim()) {
						assert.equal(
							root.style.getPropertyValue(propName),
							val.trim(),
							`Step ${i}: ${propName} mismatch`
						);
					} else {
						assert.equal(
							root.style.hasProperty(propName),
							false,
							`Step ${i}: ${propName} should be removed`
						);
					}
				};

				checkProperty(currentNotch, "--yuki-notch-text-color");
				checkProperty(currentBattery, "--yuki-battery-text-color");
				checkProperty(currentShelf, "--yuki-shelf-text-color");
				checkProperty(currentUrgency, "--yuki-urgency-text-color");
			}
		}
	);
});

// ============================================================================
// SUITE 5: Cross-Window Event Propagation & Value Conversion Stress
// ============================================================================

test("Challenger Suite 5: Cross-Window Event Propagation & Value Conversion", async (t) => {
	// convertSettingValue logic from useSettingsSync.ts
	function convertSettingValue(value) {
		if (value === "true") return true;
		if (value === "false") return false;
		if (typeof value === "string" && value.trim() !== "" && !isNaN(Number(value)))
			return Number(value);
		return value;
	}

	await t.test("5.1: Hex color values are never corrupted by convertSettingValue", () => {
		const hexSamples = [
			"#FFFFFF",
			"#000000",
			"#F472B6",
			"#00E5FF",
			"#32D74B",
			"#FBBF24",
			"#FF453A",
			"#123456",
			"#abcdef",
			"#ABCDEF",
			"#1A2B3C",
			"#007aff",
			""
		];

		for (const hex of hexSamples) {
			const converted = convertSettingValue(hex);
			assert.equal(converted, hex, `Hex ${hex} must remain unchanged as string`);
			assert.equal(typeof converted, "string", `Hex ${hex} type must remain string`);
		}
	});

	await t.test("5.2: Simulated Cross-Window Event Dispatcher for settings-changed", () => {
		const root = new MockDocumentRoot();
		const storage = new MockLocalStorage();

		const bloomThemeKeys = [
			"bloom-theme-mode",
			"bloom-theme-color",
			"bloom-theme-opacity",
			"bloom-theme-saturation",
			"bloom-theme-brightness",
			"bloom-notch-text-color",
			"bloom-battery-text-color",
			"bloom-shelf-text-color",
			"bloom-urgency-text-color"
		];

		function handleSettingsChangedEvent(payload) {
			const { key, value } = payload;
			if (bloomThemeKeys.includes(key)) {
				if (value !== null && value !== undefined) {
					storage.setItem(key, String(value));
				} else {
					storage.removeItem(key);
				}

				// Apply theme from storage
				const mode = storage.getItem("bloom-theme-mode") || "dark";
				const color = storage.getItem("bloom-theme-color") || "#007aff";
				const op = parseFloat(storage.getItem("bloom-theme-opacity") || "0.8");
				const sat = parseFloat(storage.getItem("bloom-theme-saturation") || "0.5");
				const bri = parseFloat(storage.getItem("bloom-theme-brightness") || "0.15");
				applyThemeToRoot(root, mode, color, op, sat, bri);

				const notchColor = storage.getItem("bloom-notch-text-color");
				const batteryColor = storage.getItem("bloom-battery-text-color");
				const shelfColor = storage.getItem("bloom-shelf-text-color");
				const urgencyColor = storage.getItem("bloom-urgency-text-color");
				applyNotchTextColorsToRoot(root, notchColor, batteryColor, shelfColor, urgencyColor);
			}
		}

		// 1. Initial State
		handleSettingsChangedEvent({ key: "bloom-theme-mode", value: "pink" });
		assert.equal(root.style.getPropertyValue("--bloom-accent"), "#f472b6");

		// 2. Battery text color changed in Settings window
		handleSettingsChangedEvent({ key: "bloom-battery-text-color", value: "#00E5FF" });
		assert.equal(root.style.getPropertyValue("--yuki-battery-text-color"), "#00E5FF");
		assert.equal(storage.getItem("bloom-battery-text-color"), "#00E5FF");

		// 3. Notch text color changed
		handleSettingsChangedEvent({ key: "bloom-notch-text-color", value: "#FBBF24" });
		assert.equal(root.style.getPropertyValue("--yuki-notch-text-color"), "#FBBF24");

		// 4. Battery text color reset to empty string
		handleSettingsChangedEvent({ key: "bloom-battery-text-color", value: "" });
		assert.equal(
			root.style.hasProperty("--yuki-battery-text-color"),
			false,
			"Battery property removed on reset"
		);

		// 5. External change simulation (file edited)
		handleSettingsChangedEvent({ key: "bloom-theme-mode", value: "light" });
		assert.equal(root.style.getPropertyValue("--bloom-accent"), "#007aff");
		assert.equal(root.classList.contains("theme-light"), true);
		// Notch text still customized
		assert.equal(root.style.getPropertyValue("--yuki-notch-text-color"), "#FBBF24");
	});
});
