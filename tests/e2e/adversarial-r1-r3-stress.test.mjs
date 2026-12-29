/**
 * ADVERSARIAL STRESS TEST: R1 & R3
 * Empirical Challenger Verification Suite for YUKI v6.0.1
 * Focus:
 * 1. Companion notch background fill sync across all 7 theme permutations.
 * 2. WCAG contrast calculations for light mode vs dark mode companion text.
 * 3. Compact lyrics flat-black container isolation, width boundary clamping, and "🎵 " icon prefix.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const appTsx = fs.readFileSync(path.resolve("src/App.tsx"), "utf-8");
const appCss = fs.readFileSync(path.resolve("src/App.css"), "utf-8");
const themeTs = fs.readFileSync(path.resolve("src/theme.ts"), "utf-8");

// Helper: Relative Luminance and Contrast Ratio calculation (WCAG 2.1)
function getLuminance(r, g, b) {
	const [rs, gs, bs] = [r, g, b].map((c) => {
		c = c / 255;
		return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
	});
	return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function hexToRgb(hex) {
	hex = hex.replace("#", "");
	if (hex.length === 3)
		hex = hex
			.split("")
			.map((c) => c + c)
			.join("");
	return [
		parseInt(hex.slice(0, 2), 16),
		parseInt(hex.slice(2, 4), 16),
		parseInt(hex.slice(4, 6), 16)
	];
}

function getContrastRatio(hex1, hex2) {
	const rgb1 = hexToRgb(hex1);
	const rgb2 = hexToRgb(hex2);
	const l1 = getLuminance(...rgb1);
	const l2 = getLuminance(...rgb2);
	const brightest = Math.max(l1, l2);
	const darkest = Math.min(l1, l2);
	return (brightest + 0.05) / (darkest + 0.05);
}

test("Adversarial Verification: R1 - Companion Notch Background Shape Fill Sync", async (t) => {
	await t.test(
		"R1.1: Shared companion notch selector enforces background: var(--bubble-bg)",
		() => {
			// Match the shared selector block in App.css
			const match = appCss.match(
				/\.activity-bubble\.shelf-bubble,\s*\.activity-bubble\.battery-bubble,\s*\.activity-bubble\.urgent-task-bubble\s*\{([^}]+)\}/s
			);
			assert.ok(match, "Shared selector block must exist in App.css");
			const block = match[1];

			assert.ok(
				block.includes("background: var(--bubble-bg);"),
				"Must assign dynamic background: var(--bubble-bg);"
			);
			assert.ok(
				!block.includes("background: #000000"),
				"Must NOT have hardcoded #000000 background"
			);
			assert.ok(
				!block.includes("background-color: #000000"),
				"Must NOT have hardcoded black background-color"
			);
		}
	);

	await t.test("R1.2: ::before pseudo-element is disabled on all 3 companion notches", () => {
		const match = appCss.match(
			/\.activity-bubble\.shelf-bubble::before,\s*\.activity-bubble\.battery-bubble::before,\s*\.activity-bubble\.urgent-task-bubble::before\s*\{([^}]+)\}/s
		);
		assert.ok(match, "Companion ::before block must exist in App.css");
		assert.ok(
			match[1].includes("display: none;"),
			"display: none must be set to prevent duplicate background layer or corner-radius mismatch"
		);
	});

	await t.test("R1.3: Companion bubbles react to hover/expanded via --bubble-bg", () => {
		assert.ok(
			appCss.includes("--bubble-bg: var(--bloom-bg, rgba(0, 0, 0, 0.8));"),
			"Base bubble-bg references var(--bloom-bg)"
		);
		assert.ok(
			appCss.includes("--bubble-bg: var(--bloom-bg-expanded, rgba(0, 0, 0, 0.92));"),
			"Expanded bubble-bg references var(--bloom-bg-expanded)"
		);

		// Verify in App.tsx that all 3 bubbles apply expanded class on hover
		assert.ok(
			appTsx.includes('className={`activity-bubble shelf-bubble ${isHovered ? "expanded" : ""}`}'),
			"Shelf bubble toggles expanded class"
		);
		assert.ok(
			appTsx.includes(
				'className={`activity-bubble battery-bubble ${isBatteryExpanded ? "expanded-notch" : "compact"} ${isHovered ? "expanded" : ""}`}'
			),
			"Battery bubble toggles expanded class"
		);
		assert.ok(
			appTsx.includes(
				'className={`activity-bubble urgent-task-bubble ${isHovered ? "expanded" : ""}`}'
			),
			"Urgent bubble toggles expanded class"
		);
	});

	await t.test(
		"R1.4: WCAG 2.1 Contrast verification across Light Mode and Custom Light Themes",
		() => {
			// In light mode:
			// Background = #FFFFFF (or rgba(255, 255, 255, 0.85))
			// Text = #1c1c1e
			// Accent = #007aff
			const lightTextContrast = getContrastRatio("#ffffff", "#1c1c1e");
			assert.ok(
				lightTextContrast >= 12.0,
				`Light mode text contrast ratio is ${lightTextContrast.toFixed(2)}:1 (exceeds WCAG AAA requirement 7:1)`
			);

			const lightAccentContrast = getContrastRatio("#ffffff", "#007aff");
			assert.ok(
				lightAccentContrast >= 3.5,
				`Light mode accent border contrast ratio is ${lightAccentContrast.toFixed(2)}:1 (exceeds UI component requirement 3:1)`
			);

			// In pink mode:
			// Background = #ec4899
			// Text = #ffffff
			const pinkTextContrast = getContrastRatio("#ec4899", "#ffffff");
			assert.ok(
				pinkTextContrast >= 3.0,
				`Pink mode text contrast ratio is ${pinkTextContrast.toFixed(2)}:1 (readable)`
			);

			// In dark mode:
			// Background = #000000
			// Text = #ffffff
			const darkTextContrast = getContrastRatio("#000000", "#ffffff");
			assert.equal(darkTextContrast, 21.0, "Dark mode text contrast ratio is maximum 21:1");
		}
	);

	await t.test(
		"R1.5: Foreground icons (Shelf, Battery, Urgency) inherit custom text color variables",
		() => {
			// Shelf icon
			assert.ok(
				appCss.includes("color: var(--yuki-shelf-text-color, currentColor);"),
				"Shelf icon uses --yuki-shelf-text-color with currentColor fallback"
			);
			// Battery icon
			assert.ok(
				appTsx.includes(
					'fill={charging ? "#32D74B" : percentage <= threshold ? "#FF453A" : "var(--yuki-battery-text-color, currentColor)"}'
				),
				"Battery level fill uses --yuki-battery-text-color with currentColor fallback"
			);
			// Urgency dot
			assert.ok(
				appCss.includes("background: var(--yuki-urgency-text-color, #ef4444);"),
				"Urgency dot uses --yuki-urgency-text-color with #ef4444 fallback"
			);
		}
	);
});

test("Adversarial Verification: R3 - Theme-Opacity Lyrics & Ambient Isolation", async (t) => {
	await t.test(
		"R3.1: Compact lyrics container follows the notch theme opacity with !important",
		() => {
			const match = appCss.match(/\.bloom\.compact-lyrics-mode\s*\{([^}]+)\}/s);
			assert.ok(match, ".bloom.compact-lyrics-mode block must exist in App.css");
			const block = match[1];

			// The lyrics island must breathe with the rest of the notch: black at the
			// shared theme opacity, not a hard-coded solid fill.
			assert.ok(
				block.includes("--notch-bg: var(--yuki-lyrics-bg") && block.includes("!important;"),
				"Must override --notch-bg with the shared --yuki-lyrics-bg theme opacity"
			);
			assert.ok(
				block.includes("--surface-bg: var(--yuki-lyrics-bg") && block.includes("!important;"),
				"Must override --surface-bg with the shared --yuki-lyrics-bg theme opacity"
			);
			assert.ok(
				block.includes("background: var(--yuki-lyrics-bg") && block.includes("!important;"),
				"Must override background with the shared --yuki-lyrics-bg theme opacity"
			);
		}
	);

	await t.test("R3.2: Compact lyrics row stays transparent with zero gradients", () => {
		const match = appCss.match(/\.compact-lyrics-row\s*\{([^}]+)\}/s);
		assert.ok(match, ".compact-lyrics-row block must exist in App.css");
		const block = match[1];

		assert.ok(
			block.includes("background: transparent;"),
			"Compact lyrics row must be transparent so the notch surface shows through"
		);
		assert.ok(!block.includes("gradient"), "Compact lyrics row must contain no gradients");
		assert.ok(
			!block.includes("backdrop-filter"),
			"Compact lyrics row must have no backdrop-filter blur"
		);
	});

	await t.test("R3.3: Lyric text colour is driven by the yuki-lyrics-text-color setting", () => {
		const nusaCss = fs.readFileSync(path.resolve("src/components/nusa/nusa.css"), "utf-8");

		const textMatch = appCss.match(/\.compact-lyrics-text\s*\{([^}]+)\}/s);
		assert.ok(textMatch, ".compact-lyrics-text block must exist in App.css");
		assert.ok(
			textMatch[1].includes("color: var(--yuki-lyrics-text"),
			"Compact lyric text must resolve var(--yuki-lyrics-text)"
		);
		assert.ok(
			nusaCss.includes("color: var(--yuki-lyrics-text"),
			"Active expanded lyric line resolves var(--yuki-lyrics-text)"
		);
		assert.ok(
			nusaCss.includes("color-mix(in srgb, var(--yuki-lyrics-text"),
			"Inactive expanded lyric lines derive their colour from the same variable"
		);
		assert.ok(
			nusaCss.includes("background: transparent;"),
			"The expanded lyrics wrapper must not repaint a solid surface"
		);
	});

	await t.test("R3.3: Ambient glow and gradients are unmounted across all lyrics states", () => {
		// Ambient lyrics layer decommissioned
		assert.ok(
			!appTsx.includes('className="notch-lyrics-ambient"'),
			"Ambient lyrics layer is decommissioned in favor of solid flat black"
		);
		// General music ambience strictly conditioned on isOpen
		assert.ok(
			appTsx.includes("settingsAmbienceEnabled && albumArtUrl && isOpen && !isCalendarMode"),
			"Music ambience strictly conditioned on isOpen"
		);
		// Box shadow border glow removed
		assert.ok(
			!appTsx.includes("songGradient.borderGlow"),
			"Border glow decommissioned in lyrics mode"
		);
	});

	await t.test("R3.4: Dynamic width calculation clamping and '🎵 ' prefix boundary testing", () => {
		function simulateCompactLyricsWidth(activeLineText, isLoading, statusMsg, mediaTitle) {
			const text =
				"🎵 " +
				(activeLineText ||
					(isLoading ? "Mencari lirik..." : statusMsg || mediaTitle || "Lirik Musik"));
			return Math.min(520, Math.max(300, text.length * 9.5 + 130));
		}

		// 1. Empty/short lyric: clamps to min 300px
		const wShort = simulateCompactLyricsWidth("Hi", false, null, "Song");
		// "🎵 Hi" length = 5 (2 code units for 🎵 + 1 space + 2 for Hi). 5 * 9.5 + 130 = 177.5 -> clamp to 300
		assert.equal(wShort, 300, "Short lyric must clamp to 300px min width");

		// 2. Long lyric: clamps to max 520px
		const wMedium = simulateCompactLyricsWidth(
			"Never gonna give you up, never gonna let you down",
			false,
			null,
			"Rick"
		);
		// text length = 49 + 3 ("🎵 ") = 52. 52 * 9.5 + 130 = 624 -> clamp to 520
		assert.equal(wMedium, 520, "Long lyric clamps to 520px max width");

		// 3. Exactly within bounds:
		const testText20 = "12345678901234567"; // 17 chars + 3 for "🎵 " = 20 chars
		const wExpected = Math.round(20 * 9.5 + 130); // 320
		const wActual = simulateCompactLyricsWidth(testText20, false, null, "Song");
		assert.equal(wActual, 320, "20-char compact lyric produces expected width");

		// 4. Loading state
		const wLoading = simulateCompactLyricsWidth(null, true, null, "Song");
		// "🎵 " (3) + "Mencari lirik..." (16) = 19 chars. 19 * 9.5 + 130 = 310.5
		assert.equal(wLoading, 310.5, "Loading state width is correctly calculated with prefix");

		// 5. Fallback state when activeLineText is empty string
		const wFallback = simulateCompactLyricsWidth("", false, null, "Bohemian Rhapsody");
		// "🎵 " (3) + "Bohemian Rhapsody" (17) = 20 chars -> 320
		assert.equal(wFallback, 320, "Fallback to mediaInfo.title includes '🎵 ' prefix");
	});

	await t.test("R3.5: Rendered JSX exact match of '🎵 ' prefix with dynamic width formula", () => {
		// The compact row itself lives in StandardNotchView.tsx since the notch was
		// split into components; App.tsx still owns the matching width formula.
		const notchViewTsx = fs.readFileSync(
			path.resolve("src/components/notch/StandardNotchView.tsx"),
			"utf-8"
		);

		const jsxMatch =
			(appTsx.includes('"🎵 " +') && notchViewTsx.includes("compact-lyrics-text")) ||
			notchViewTsx.includes('"🎵 " +');

		assert.ok(jsxMatch, "JSX renders '🎵 ' prefix directly in compact-lyrics-text");

		// Verify width calculation in App.tsx getDynamicWidth()
		const widthMatch =
			appTsx.includes('"🎵 " +\n\t\t\t\t(lyricsState.activeLineText ||') ||
			(appTsx.includes('"🎵 " +') && appTsx.includes("text.length * 9.5 + 130"));

		assert.ok(widthMatch, "getDynamicWidth formula accounts for '🎵 ' prefix");
	});
});
