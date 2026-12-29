import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = path.resolve(".");

export function readSourceFile(relativePath) {
	const fullPath = path.join(ROOT_DIR, relativePath);
	if (!fs.existsSync(fullPath)) {
		throw new Error(`File does not exist: ${fullPath}`);
	}
	return fs.readFileSync(fullPath, "utf-8");
}

export function fileExists(relativePath) {
	return fs.existsSync(path.join(ROOT_DIR, relativePath));
}

/**
 * Validates SVG vector anatomy of MascotEyes.
 */
export function inspectMascotVector(sourceCode) {
	const hasLeftCapsule =
		sourceCode.includes('x="17"') &&
		sourceCode.includes('y="4.5"') &&
		sourceCode.includes('width="14"') &&
		sourceCode.includes('height="16"');

	const hasRightCapsule =
		sourceCode.includes('x="45"') &&
		sourceCode.includes('y="4.5"') &&
		sourceCode.includes('width="14"') &&
		sourceCode.includes('height="16"');

	const hasHappyArc = sourceCode.includes("yuki-happy-arc") || sourceCode.includes("Q 24 5 32");
	const hasSleepArc = sourceCode.includes("yuki-sleep-arc") || sourceCode.includes("Q 24 16 32");

	// Mouthless integrity: MUST NOT contain mouth vectors or mouth props
	const mouthRegex = /<path[^>]+(?:mouth|lip|smile-mouth)[^>]*>/i;
	const hasMouthElement = mouthRegex.test(sourceCode);

	return {
		hasLeftCapsule,
		hasRightCapsule,
		hasHappyArc,
		hasSleepArc,
		hasMouthElement
	};
}

/**
 * Checks CSS file for singing animation keyframes and GPU compositing.
 */
export function inspectCssAnimations(cssCode) {
	const hasSingingGroove = cssCode.includes("yukiSingingGroove");
	const hasSingingArc = cssCode.includes("yukiSingingArc");

	// Check that animation properties only use transform and opacity (no width/height/top reflows)
	const singingKeyframeMatch = cssCode.match(/@keyframes\s+yukiSingingGroove\s*\{([^}]+)\}/s);
	let usesOnlyGpuProperties = true;

	if (singingKeyframeMatch) {
		const body = singingKeyframeMatch[1];
		if (
			body.includes("width:") ||
			body.includes("height:") ||
			body.includes("margin-top:") ||
			body.includes("top:")
		) {
			usesOnlyGpuProperties = false;
		}
	}

	return {
		hasSingingGroove,
		hasSingingArc,
		usesOnlyGpuProperties
	};
}

/**
 * Inspects urgent task bubble styling and Win32 bounds inclusion.
 */
export function inspectUrgentBubble(appTsxCode, appCssCode) {
	const hasUrgentBubbleRef = appTsxCode.includes("urgentBubbleRef");
	const includesInUpdateRect =
		appTsxCode.includes("urgentBubbleRef.current") && appTsxCode.includes("update_notch_rect");

	const hasPureBlackBg =
		appCssCode.includes(".urgent-task-bubble") &&
		(appCssCode.includes("#000000") ||
			appCssCode.includes("background: #000") ||
			appCssCode.includes("background-color: #000000"));

	const hasNoGradient = !/\.urgent-task-bubble[^{]*\{[^}]*linear-gradient/s.test(appCssCode);

	return {
		hasUrgentBubbleRef,
		includesInUpdateRect,
		hasPureBlackBg,
		hasNoGradient
	};
}

/**
 * Verifies preserved modules are intact.
 */
export function verifyPreservedModules() {
	const requiredFiles = [
		"src/Dock.tsx",
		"src/Overlay.tsx",
		"src/Settings.tsx",
		"src/components/nusa/ShelfPanel.tsx",
		"src/components/nusa/WaterReminder.tsx",
		"src/components/nusa/FileConverter.tsx",
		"src/components/QuickPanel.css",
		"src/components/nusa/ShelfGulpCanvas.tsx"
	];

	const results = {};
	for (const rel of requiredFiles) {
		results[rel] = fileExists(rel);
	}
	return results;
}

/**
 * Inspects companion notch styling in App.css for accent synchronization (R1).
 */
export function inspectCompanionNotches(appCssCode) {
	const hasSharedSelector =
		appCssCode.includes(".activity-bubble.shelf-bubble,") &&
		appCssCode.includes(".activity-bubble.battery-bubble,") &&
		appCssCode.includes(".activity-bubble.urgent-task-bubble");

	const hasAccentBorder =
		appCssCode.includes("border: 1.5px solid var(--bloom-accent") ||
		appCssCode.includes("var(--bloom-accent, #007aff)");

	const hasAccentSoftShadow =
		appCssCode.includes("box-shadow: 0 0 10px var(--bloom-accent-soft") ||
		appCssCode.includes("var(--bloom-accent-soft, rgba(0, 122, 255, 0.2))");

	const hasHoverGlow =
		appCssCode.includes("box-shadow: 0 0 14px var(--bloom-accent-soft") ||
		appCssCode.includes("var(--bloom-accent-soft, rgba(0, 122, 255, 0.35))");

	const hasPureBlackBg =
		appCssCode.includes("background: #000000;") ||
		appCssCode.includes("background-color: #000000;");

	const hasDynamicThemeBg =
		appCssCode.includes("background: var(--bubble-bg);") ||
		appCssCode.includes("background-color: var(--bubble-bg);") ||
		appCssCode.includes("var(--bubble-bg)") ||
		appCssCode.includes("var(--bloom-bg");

	const hasPillRadius = appCssCode.includes("border-radius: 9999px;");

	const hasShelfIconAccent =
		appCssCode.includes(".activity-bubble.shelf-bubble svg,") &&
		appCssCode.includes("color: var(--bloom-accent");

	const hasUrgentDotSoftGlow =
		appCssCode.includes(".urgent-task-dot") && appCssCode.includes("var(--bloom-accent-soft");

	const disablesPseudoBefore =
		appCssCode.includes(".activity-bubble.shelf-bubble::before,") &&
		appCssCode.includes("display: none;");

	return {
		hasSharedSelector,
		hasAccentBorder,
		hasAccentSoftShadow,
		hasHoverGlow,
		hasPureBlackBg,
		hasDynamicThemeBg,
		hasThemeBg: hasDynamicThemeBg,
		hasPillRadius,
		hasShelfIconAccent,
		hasUrgentDotSoftGlow,
		disablesPseudoBefore
	};
}

/**
 * Inspects clean battery notch presentation (R3).
 */
export function inspectBatteryPresentation(appTsxCode, appCssCode) {
	const hasBatteryChartSvgInAppTsx = appTsxCode.includes("battery-chart-svg");
	const hasBatteryChartSvgInAppCss = appCssCode.includes("battery-chart-svg");

	const hasBatteryRingInCss = /\.battery[^{]*\{[^}]*(?:stroke|border)[^}]*#32D74B/i.test(
		appCssCode
	);

	const hasBatteryIconComponent = appTsxCode.includes("<BatteryIcon");
	const hasBatteryPercentText = appTsxCode.includes("battery-percent-text");

	const hasShelfMarginClearance =
		appTsxCode.includes("isConfig3 ? dynamicNotchHalf + 88 : dynamicNotchHalf + 8") ||
		appTsxCode.includes("dynamicNotchHalf + 88");

	const hasBatterySideConfig =
		appTsxCode.includes('batterySide: "left" | "right"') ||
		appTsxCode.includes("const batterySide");

	return {
		hasBatteryChartSvgInAppTsx,
		hasBatteryChartSvgInAppCss,
		hasBatteryRingInCss,
		hasBatteryIconComponent,
		hasBatteryPercentText,
		hasShelfMarginClearance,
		hasBatterySideConfig
	};
}

/**
 * Inspects independent text customization controls and persistence (R2).
 */
export function inspectTextColorSettings(appTabCode, useSettingsCode, themeCode, appCssCode) {
	const keys = [
		"bloom-notch-text-color",
		"bloom-battery-text-color",
		"bloom-shelf-text-color",
		"bloom-urgency-text-color"
	];

	const inAppTab = keys.every((k) => appTabCode.includes(k));
	const inUseSettings = keys.every((k) => useSettingsCode.includes(k));
	const inTheme = keys.every((k) => themeCode.includes(k));

	const cssVars = [
		"--yuki-notch-text-color",
		"--yuki-battery-text-color",
		"--yuki-shelf-text-color",
		"--yuki-urgency-text-color"
	];

	const varsInTheme = cssVars.every((v) => themeCode.includes(v));
	const varsInAppCss = cssVars.every((v) => appCssCode.includes(v));

	const hasMainControl = appTabCode.includes("Main Notch Text");
	const hasBatteryControl = appTabCode.includes("Battery Notch Text");
	const hasShelfControl = appTabCode.includes("Shelf Notch Text");
	const hasUrgencyControl = appTabCode.includes("Urgency Notch Text");

	return {
		keysInAppTab: inAppTab,
		keysInUseSettings: inUseSettings,
		keysInTheme: inTheme,
		varsInTheme,
		varsInAppCss,
		hasMainControl,
		hasBatteryControl,
		hasShelfControl,
		hasUrgencyControl
	};
}

/**
 * Inspects music mascot eye expression interval (R4).
 */
export function inspectMascotMusicPacing(mascotCode) {
	const has60sInterval =
		mascotCode.includes("60000") && /setInterval\s*\([^,]+,\s*60000\s*\)/s.test(mascotCode);

	const hasOld8500msInterval = mascotCode.includes("8500");

	return {
		has60sInterval,
		hasOld8500msInterval
	};
}

/**
 * Inspects compact single-line lyrics peek (R3).
 * Verifies flat black styling and musical note icon prefix.
 */
export function inspectCompactLyrics(appTsxCode, appCssCode) {
	const tsx = appTsxCode ?? readSourceFile("src/App.tsx");
	const css = appCssCode ?? readSourceFile("src/App.css");

	const hasMusicNotePrefix =
		tsx.includes('"🎵 "') ||
		tsx.includes("`🎵 ${") ||
		tsx.includes("🎵 ") ||
		tsx.includes('"🎵 " +');

	// Contract changed: the lyrics surface no longer paints solid #000000. It
	// follows the main notch theme opacity via --yuki-lyrics-bg so the island
	// keeps one consistent translucency.
	const hasThemeOpacityContainer =
		/\.bloom\.compact-lyrics-mode[^{]*\{[^}]*--notch-bg:\s*var\(--yuki-lyrics-bg/s.test(css) &&
		/\.bloom\.compact-lyrics-mode[^{]*\{[^}]*background:\s*var\(--yuki-lyrics-bg/s.test(css);

	const hasTransparentRow = /\.compact-lyrics-row[^{]*\{[^}]*background:\s*transparent/s.test(css);

	const hasThemedLyricText =
		/\.compact-lyrics-text[^{]*\{[^}]*color:\s*var\(--yuki-lyrics-text/s.test(css);

	const hasThemeOpacityCompact = hasThemeOpacityContainer && hasTransparentRow;

	return {
		hasMusicNotePrefix,
		hasThemeOpacityContainer,
		hasTransparentRow,
		hasThemedLyricText,
		hasThemeOpacityCompact
	};
}

/**
 * Inspects sub-panel text and icon contrast inheritance across panels (R2).
 */
export function inspectSubPanelContrast(
	taskTrackerCode,
	calendarCode,
	waterCode,
	converterCode,
	quickCode
) {
	const taskCode = taskTrackerCode ?? readSourceFile("src/components/nusa/nusa.css");
	const calCode = calendarCode ?? readSourceFile("src/components/nusa/CalendarAgenda.css");
	const watCode = waterCode ?? readSourceFile("src/components/nusa/nusa.css");
	const convCode = converterCode ?? readSourceFile("src/components/nusa/nusa_v4.css");
	const qkCode = quickCode ?? readSourceFile("src/App.css");

	const taskTrackerHasDynamicText =
		taskCode.includes("--yuki-notch-text-color") || taskCode.includes("--bloom-text");
	const calendarHasDynamicText =
		calCode.includes("--yuki-notch-text-color") || calCode.includes("--bloom-text");
	const waterHasDynamicText =
		watCode.includes("--yuki-notch-text-color") || watCode.includes("--bloom-text");
	const converterHasDynamicText =
		convCode.includes("--yuki-notch-text-color") || convCode.includes("--bloom-text");
	const quickHasDynamicText =
		qkCode.includes("--yuki-notch-text-color") || qkCode.includes("--bloom-text");

	return {
		taskTrackerHasDynamicText,
		calendarHasDynamicText,
		waterHasDynamicText,
		converterHasDynamicText,
		quickHasDynamicText,
		allPanelsHaveDynamicText:
			taskTrackerHasDynamicText &&
			calendarHasDynamicText &&
			waterHasDynamicText &&
			converterHasDynamicText &&
			quickHasDynamicText
	};
}
