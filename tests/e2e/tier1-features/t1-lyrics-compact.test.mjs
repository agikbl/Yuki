import test from "node:test";
import assert from "node:assert/strict";
import { readSourceFile, inspectCompactLyrics } from "../harness/ast-inspector.mjs";

test("Tier 1 - Requirement 3: Flat Black Compact Lyrics Mode with Musical Note Icon (R3)", async (t) => {
	const appTsx = readSourceFile("src/App.tsx");
	const appCss = readSourceFile("src/App.css");
	const lyricsAudit = inspectCompactLyrics(appTsx, appCss);

	await t.test("3.1: AST inspector verifies compact lyrics music note prefix '🎵 '", () => {
		assert.equal(
			lyricsAudit.hasMusicNotePrefix,
			true,
			"Must prepend '🎵 ' icon to compact lyrics text"
		);
		assert.ok(
			appTsx.includes('{"🎵 " +') || appTsx.includes('"🎵 " +'),
			"JSX renders music note prefix before active line text"
		);
	});

	await t.test("3.2: Dynamic notch width calculation accounts for '🎵 ' prefix", () => {
		assert.ok(
			appTsx.includes('"🎵 " +') &&
				(appTsx.includes('bloomMode === "lyrics"') || appTsx.includes('yukiMode === "lyrics"')),
			"getDynamicWidth prepends '🎵 ' prefix when measuring compact lyrics string length"
		);
	});

	await t.test("3.3: Container .bloom.compact-lyrics-mode follows the notch theme opacity", () => {
		assert.equal(
			lyricsAudit.hasThemeOpacityContainer,
			true,
			"Container must paint --yuki-lyrics-bg (theme opacity), not solid #000000"
		);
		assert.ok(
			appCss.includes(".bloom.compact-lyrics-mode"),
			".bloom.compact-lyrics-mode CSS selector must exist"
		);
		assert.ok(
			appCss.includes("--notch-bg: var(--yuki-lyrics-bg") &&
				appCss.includes("background: var(--yuki-lyrics-bg"),
			"Lyrics surface is bound to the shared theme opacity variable"
		);
	});

	await t.test("3.4: Row .compact-lyrics-row stays transparent and lyric text is themeable", () => {
		assert.equal(lyricsAudit.hasTransparentRow, true, "Compact lyrics row must be transparent");
		assert.equal(
			lyricsAudit.hasThemedLyricText,
			true,
			"Compact lyric text must use var(--yuki-lyrics-text)"
		);
		assert.equal(
			lyricsAudit.hasThemeOpacityCompact,
			true,
			"Container and row are theme-opacity aware"
		);

		// Must not contain gradient backgrounds inside compact lyrics row definition
		const rowCssMatch = appCss.match(/\.compact-lyrics-row\s*\{([^}]+)\}/);
		assert.ok(rowCssMatch, ".compact-lyrics-row block exists in App.css");
		assert.ok(
			!rowCssMatch[1].includes("linear-gradient") && !rowCssMatch[1].includes("radial-gradient"),
			".compact-lyrics-row must not contain gradient backgrounds"
		);
	});

	await t.test(
		"3.5: Ambient song-adaptive glow is decommissioned for solid flat black styling",
		() => {
			assert.ok(
				!appTsx.includes('className="notch-lyrics-ambient"'),
				"Ambient glow layer must not be rendered in lyrics notch"
			);
		}
	);

	await t.test("3.6: Border glow box-shadow is removed for solid flat black styling", () => {
		assert.ok(
			!appTsx.includes("songGradient.borderGlow"),
			"songGradient.borderGlow is decommissioned in favor of solid flat black"
		);
	});
});
