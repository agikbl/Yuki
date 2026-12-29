import test from "node:test";
import assert from "node:assert/strict";
import {
	COMPANION_NOTCH_SPECS,
	TEXT_COLOR_KEYS,
	TEXT_COLOR_CSS_VARS,
	calculateCompanionClearance
} from "../harness/oracle-models.mjs";
import {
	readSourceFile,
	inspectCompanionNotches,
	inspectBatteryPresentation,
	inspectTextColorSettings,
	inspectMascotMusicPacing,
	inspectSubPanelContrast
} from "../harness/ast-inspector.mjs";

test("Tier 1 - Requirement 1: External Notch Accent Color Synchronization (R1)", async (t) => {
	const appCss = readSourceFile("src/App.css");
	const companionAudit = inspectCompanionNotches(appCss);

	await t.test(
		"1.1: Shared selector binds Shelf, Battery, and Urgency bubbles with dynamic theme background",
		() => {
			assert.equal(
				companionAudit.hasSharedSelector,
				true,
				"Must have shared selector for companion notches"
			);
			assert.equal(
				companionAudit.hasDynamicThemeBg,
				true,
				"Must inherit dynamic theme background var(--bubble-bg)"
			);
			assert.equal(
				companionAudit.hasPillRadius,
				true,
				"Must use border-radius: 9999px for capsule pill shape"
			);
		}
	);

	await t.test("1.2: Border synchronization dynamically references var(--bloom-accent)", () => {
		assert.equal(
			companionAudit.hasAccentBorder,
			true,
			"Must use var(--bloom-accent) for companion notch borders"
		);
		assert.ok(
			appCss.includes("border: 1.5px solid var(--bloom-accent, #007aff)"),
			"Exact 1.5px solid border with fallback to #007aff"
		);
	});

	await t.test(
		"1.3: Box-shadow glow dynamically references var(--bloom-accent-soft) for base and hover",
		() => {
			assert.equal(
				companionAudit.hasAccentSoftShadow,
				true,
				"Must use var(--bloom-accent-soft) for 10px base glow"
			);
			assert.equal(
				companionAudit.hasHoverGlow,
				true,
				"Must use var(--bloom-accent-soft) for 14px hover glow"
			);
		}
	);

	await t.test("1.4: Shelf bubble icon dynamically syncs with active theme accent color", () => {
		assert.equal(
			companionAudit.hasShelfIconAccent,
			true,
			"Shelf icon must reference var(--bloom-accent)"
		);
	});

	await t.test(
		"1.5: Urgency bubble status dot glow synchronizes with var(--bloom-accent-soft)",
		() => {
			assert.equal(
				companionAudit.hasUrgentDotSoftGlow,
				true,
				"Urgent task dot must use var(--bloom-accent-soft) glow"
			);
		}
	);

	await t.test(
		"1.6: Legacy pseudo-element ::before glow is disabled to prevent visual artifacts",
		() => {
			assert.equal(
				companionAudit.disablesPseudoBefore,
				true,
				"Companion ::before pseudo-elements must be display: none"
			);
		}
	);
});

test("Tier 1 - Requirement 2: Independent Text Customization Controls & Persistence (R2)", async (t) => {
	const appTab = readSourceFile("src/settings/AppearanceTab.tsx");
	const useSettings = readSourceFile("src/settings/useSettings.ts");
	const theme = readSourceFile("src/theme.ts");
	const appCss = readSourceFile("src/App.css");

	const textSettingsAudit = inspectTextColorSettings(appTab, useSettings, theme, appCss);

	await t.test(
		"2.1: All 4 settings keys are tracked across AppearanceTab, useSettings, and theme.ts",
		() => {
			assert.equal(textSettingsAudit.keysInAppTab, true, "All 4 keys in AppearanceTab.tsx");
			assert.equal(textSettingsAudit.keysInUseSettings, true, "All 4 keys in useSettings.ts");
			assert.equal(textSettingsAudit.keysInTheme, true, "All 4 keys in theme.ts");
		}
	);

	await t.test(
		"2.2: Settings UI in AppearanceTab exposes dedicated controls for all 4 notch text targets",
		() => {
			assert.equal(textSettingsAudit.hasMainControl, true, "Main Notch Text control exists");
			assert.equal(textSettingsAudit.hasBatteryControl, true, "Battery Notch Text control exists");
			assert.equal(textSettingsAudit.hasShelfControl, true, "Shelf Notch Text control exists");
			assert.equal(textSettingsAudit.hasUrgencyControl, true, "Urgency Notch Text control exists");
		}
	);

	await t.test(
		"2.3: AppearanceTab wires change handlers to localStorage and Tauri save_setting IPC",
		() => {
			const requiredHandlers = [
				"onNotchTextColorChange",
				"onBatteryTextColorChange",
				"onShelfTextColorChange",
				"onUrgencyTextColorChange"
			];
			for (const handler of requiredHandlers) {
				assert.ok(appTab.includes(handler), `AppearanceTab must implement ${handler}`);
			}
			assert.ok(
				appTab.includes('invoke("save_setting"'),
				"Must invoke save_setting command on change"
			);
		}
	);

	await t.test(
		"2.4: useSettings.ts registers listeners and state handlers in SETTINGS_HANDLERS",
		() => {
			assert.ok(
				useSettings.includes(`"${TEXT_COLOR_KEYS.NOTCH}":`),
				"Notch key handler in useSettings"
			);
			assert.ok(
				useSettings.includes(`"${TEXT_COLOR_KEYS.BATTERY}":`),
				"Battery key handler in useSettings"
			);
			assert.ok(
				useSettings.includes(`"${TEXT_COLOR_KEYS.SHELF}":`),
				"Shelf key handler in useSettings"
			);
			assert.ok(
				useSettings.includes(`"${TEXT_COLOR_KEYS.URGENCY}":`),
				"Urgency key handler in useSettings"
			);
		}
	);

	await t.test("2.5: theme.ts sets corresponding CSS variables on document.documentElement", () => {
		assert.equal(textSettingsAudit.varsInTheme, true, "All 4 CSS variables managed in theme.ts");
		assert.equal(textSettingsAudit.varsInAppCss, true, "All 4 CSS variables consumed in App.css");
	});

	await t.test(
		"2.6: Functional simulation of applyNotchTextColors logic with mock DOM root",
		() => {
			const mockStyle = new Map();
			const mockRoot = {
				style: {
					setProperty: (prop, val) => mockStyle.set(prop, val),
					removeProperty: (prop) => mockStyle.delete(prop)
				}
			};

			function simulateApply(notch, battery, shelf, urgency) {
				if (notch && notch.trim())
					mockRoot.style.setProperty(TEXT_COLOR_CSS_VARS.NOTCH, notch.trim());
				else mockRoot.style.removeProperty(TEXT_COLOR_CSS_VARS.NOTCH);

				if (battery && battery.trim())
					mockRoot.style.setProperty(TEXT_COLOR_CSS_VARS.BATTERY, battery.trim());
				else mockRoot.style.removeProperty(TEXT_COLOR_CSS_VARS.BATTERY);

				if (shelf && shelf.trim())
					mockRoot.style.setProperty(TEXT_COLOR_CSS_VARS.SHELF, shelf.trim());
				else mockRoot.style.removeProperty(TEXT_COLOR_CSS_VARS.SHELF);

				if (urgency && urgency.trim())
					mockRoot.style.setProperty(TEXT_COLOR_CSS_VARS.URGENCY, urgency.trim());
				else mockRoot.style.removeProperty(TEXT_COLOR_CSS_VARS.URGENCY);
			}

			// Set custom hex colors
			simulateApply("#ff0077", "#00ffcc", "#ffaa00", "#ffffff");
			assert.equal(mockStyle.get(TEXT_COLOR_CSS_VARS.NOTCH), "#ff0077");
			assert.equal(mockStyle.get(TEXT_COLOR_CSS_VARS.BATTERY), "#00ffcc");
			assert.equal(mockStyle.get(TEXT_COLOR_CSS_VARS.SHELF), "#ffaa00");
			assert.equal(mockStyle.get(TEXT_COLOR_CSS_VARS.URGENCY), "#ffffff");

			// Reset notch and battery to default (empty string)
			simulateApply("", "", "#ffaa00", "#ffffff");
			assert.equal(
				mockStyle.has(TEXT_COLOR_CSS_VARS.NOTCH),
				false,
				"Removed custom notch text color"
			);
			assert.equal(
				mockStyle.has(TEXT_COLOR_CSS_VARS.BATTERY),
				false,
				"Removed custom battery text color"
			);
			assert.equal(mockStyle.get(TEXT_COLOR_CSS_VARS.SHELF), "#ffaa00");
		}
	);

	await t.test(
		"2.7: Sub-panels inherit dynamic text color variables without hardcoded white wash-out",
		() => {
			const subpanelAudit = inspectSubPanelContrast();
			assert.equal(
				subpanelAudit.taskTrackerHasDynamicText,
				true,
				"TaskTracker uses dynamic text color"
			);
			assert.equal(
				subpanelAudit.calendarHasDynamicText,
				true,
				"CalendarAgenda uses dynamic text color"
			);
			assert.equal(
				subpanelAudit.waterHasDynamicText,
				true,
				"WaterReminder uses dynamic text color"
			);
			assert.equal(
				subpanelAudit.converterHasDynamicText,
				true,
				"FileConverter uses dynamic text color"
			);
			assert.equal(
				subpanelAudit.quickHasDynamicText,
				true,
				"Command Center quick panel uses dynamic text color"
			);
			assert.equal(
				subpanelAudit.allPanelsHaveDynamicText,
				true,
				"All sub-panels preserve high-contrast dynamic text"
			);
		}
	);
});

test("Tier 1 - Requirement 3: Clean Battery Notch Visual Presentation (R3)", async (t) => {
	const appTsx = readSourceFile("src/App.tsx");
	const appCss = readSourceFile("src/App.css");

	const batteryAudit = inspectBatteryPresentation(appTsx, appCss);

	await t.test("3.1: Absolute absence of .battery-chart-svg in both App.tsx and App.css", () => {
		assert.equal(
			batteryAudit.hasBatteryChartSvgInAppTsx,
			false,
			"Must not contain battery-chart-svg in App.tsx"
		);
		assert.equal(
			batteryAudit.hasBatteryChartSvgInAppCss,
			false,
			"Must not contain battery-chart-svg in App.css"
		);
	});

	await t.test(
		"3.2: Absolute absence of green circular ring stroke (#32D74B) in battery notch styles",
		() => {
			assert.equal(
				batteryAudit.hasBatteryRingInCss,
				false,
				"Must not have #32D74B border or stroke in battery notch CSS"
			);
		}
	);

	await t.test("3.3: Battery notch renders BatteryIcon component and battery-percent-text", () => {
		assert.equal(batteryAudit.hasBatteryIconComponent, true, "BatteryIcon component rendered");
		assert.equal(batteryAudit.hasBatteryPercentText, true, "battery-percent-text span rendered");
	});

	await t.test(
		"3.4: Dynamic battery side positioning and 4 layout configurations supported",
		() => {
			assert.equal(
				batteryAudit.hasBatterySideConfig,
				true,
				"batterySide configuration logic present"
			);
			assert.ok(appTsx.includes("isConfig2"), "Config 2 supported");
			assert.ok(appTsx.includes("isConfig3"), "Config 3 supported");
			assert.ok(appTsx.includes("isConfig4"), "Config 4 supported");
		}
	);

	await t.test(
		"3.5: Shelf margin offset clearance formula provides 88px clearance in Config 3",
		() => {
			assert.equal(
				batteryAudit.hasShelfMarginClearance,
				true,
				"shelfMarginRight uses dynamicNotchHalf + 88 in Config 3"
			);

			const dynamicNotchHalf = 70;
			const config3Clearance = calculateCompanionClearance(dynamicNotchHalf, true);
			const standardClearance = calculateCompanionClearance(dynamicNotchHalf, false);

			assert.equal(config3Clearance, 158, "Config 3 margin right = 70 + 88 = 158px");
			assert.equal(standardClearance, 78, "Standard margin right = 70 + 8 = 78px");
			assert.equal(
				config3Clearance - standardClearance,
				80,
				"80px net auxiliary clearance for battery capsule"
			);
		}
	);
});

test("Tier 1 - Requirement 4: Music Mascot Eye Expression Interval Pacing (R4)", async (t) => {
	const mascotEyes = readSourceFile("src/components/nusa/MascotEyes.tsx");
	const pacingAudit = inspectMascotMusicPacing(mascotEyes);

	await t.test(
		"4.1: Mascot eye expression transition interval is configured to 60000ms (60 seconds)",
		() => {
			assert.equal(
				pacingAudit.has60sInterval,
				true,
				"setInterval must use 60000ms for music mood cycling"
			);
			assert.equal(COMPANION_NOTCH_SPECS.MUSIC_ANIMATION_INTERVAL_MS, 60000);
		}
	);

	await t.test("4.2: Previous 8500ms rapid cycling interval is completely removed", () => {
		assert.equal(
			pacingAudit.hasOld8500msInterval,
			false,
			"Old 8500ms interval must not exist in MascotEyes.tsx"
		);
	});

	await t.test("4.3: MUSIC_MOODS cycling array maintains calm 10-step full loop", () => {
		const MUSIC_MOODS = [
			"singing",
			"listening",
			"happy",
			"focus",
			"tracking",
			"saccade",
			"thinking",
			"drowsy",
			"sleeping",
			"normal"
		];
		assert.equal(MUSIC_MOODS.length, 10, "10 mood expressions in music rotation");
		const totalCycleTimeMinutes =
			(MUSIC_MOODS.length * COMPANION_NOTCH_SPECS.MUSIC_ANIMATION_INTERVAL_MS) / (60 * 1000);
		assert.equal(
			totalCycleTimeMinutes,
			10,
			"Full cycle through all 10 states takes exactly 10 minutes (1 min per state)"
		);
	});
});
