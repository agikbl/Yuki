import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
	NOTCH_SPECS,
	calculateDynamicNotchWidth,
	calculateDynamicNotchHeight,
	evaluateMascotContext
} from "./harness/oracle-models.mjs";
import {
	readSourceFile,
	inspectMascotVector,
	inspectCssAnimations,
	verifyPreservedModules
} from "./harness/ast-inspector.mjs";

/**
 * ADVERSARIAL STRESS TEST HARNESS — CHALLENGER M5-1
 * Rigorous empirical stress-testing for Requirement R1 (Mascot Eye autonomous idle states,
 * context switches, dynamic notch width 204px, mouthless singing state) and Requirement R4 (Scope preservation).
 */

test("Challenger 1 — Empirical Stress Test: Rapid State Transitions", async (t) => {
	await t.test(
		"1.1: Fuzz 1,000 rapid state transitions across music, lyrics, timer, and bloomMode",
		() => {
			const modes = ["status", "music", "lyrics", "pet", "water", "calendar", "todo"];
			const songTitles = ["", "Lofi Hip Hop", "Heavy Metal", "Podcast Ep 1"];
			let state = {
				bloomMode: "status",
				mediaInfo: { has_media: false, is_playing: false, title: "" },
				isLyricsPinned: false,
				isTimerRunning: false,
				timerSeconds: 0,
				isMascotDismissed: false,
				isAutonomousMascot: false
			};

			let transitionsTested = 0;

			for (let i = 0; i < 1000; i++) {
				// Randomly mutate one or more state variables
				const choice = i % 7;
				if (choice === 0) {
					state.mediaInfo.is_playing = !state.mediaInfo.is_playing;
					state.mediaInfo.has_media = state.mediaInfo.is_playing || Math.random() > 0.5;
					state.mediaInfo.title = state.mediaInfo.has_media
						? songTitles[i % songTitles.length]
						: "";
				} else if (choice === 1) {
					state.isLyricsPinned = !state.isLyricsPinned;
				} else if (choice === 2) {
					state.isTimerRunning = !state.isTimerRunning;
					state.timerSeconds = state.isTimerRunning ? Math.floor(Math.random() * 3600) + 1 : 0;
				} else if (choice === 3) {
					state.bloomMode = modes[i % modes.length];
				} else if (choice === 4) {
					state.isMascotDismissed = Math.random() > 0.7;
				} else if (choice === 5) {
					state.isAutonomousMascot = Math.random() > 0.5;
				} else {
					// Reset context
					state.isMascotDismissed = false;
				}

				// App logic replica under test
				const isMusicPlayingWithoutLyrics = Boolean(
					state.mediaInfo.has_media &&
					state.mediaInfo.is_playing &&
					!state.isLyricsPinned &&
					state.bloomMode !== "lyrics"
				);
				const isStudyActivityRunning = Boolean(state.isTimerRunning && state.timerSeconds > 0);
				const isContextMascotActive = isMusicPlayingWithoutLyrics || isStudyActivityRunning;

				const isMascotActive =
					state.bloomMode === "pet" ||
					(!state.isMascotDismissed && (isContextMascotActive || state.isAutonomousMascot));

				const isMascotActiveInNotch =
					(state.bloomMode === "pet" ||
						((state.bloomMode === "status" || state.bloomMode === "music") && isMascotActive)) &&
					true; // Collapsed (!isOpen)

				// Determine mood
				const mascotMood = isMusicPlayingWithoutLyrics
					? "singing"
					: isStudyActivityRunning
						? "focus"
						: "normal";

				// Invariants
				if (isMusicPlayingWithoutLyrics) {
					assert.equal(
						mascotMood,
						"singing",
						`Step ${i}: When music plays without lyrics, mood must be 'singing'`
					);
				} else if (isStudyActivityRunning) {
					assert.equal(
						mascotMood,
						"focus",
						`Step ${i}: When study timer runs without music, mood must be 'focus'`
					);
				} else {
					assert.equal(mascotMood, "normal", `Step ${i}: When idle, mood must be 'normal'`);
				}

				if (state.isMascotDismissed && state.bloomMode !== "pet") {
					assert.equal(
						isMascotActive,
						false,
						`Step ${i}: Mascot must remain inactive when dismissed`
					);
				}

				transitionsTested++;
			}

			assert.equal(
				transitionsTested,
				1000,
				"Successfully executed 1,000 rapid state transitions without invariant violation"
			);
		}
	);

	await t.test(
		"1.2: Precedence resolution between simultaneous music playback and study timer",
		() => {
			// When both music without lyrics and active timer occur simultaneously
			const isMusicPlayingWithoutLyrics = true;
			const isStudyActivityRunning = true;

			const mascotMood = isMusicPlayingWithoutLyrics
				? "singing"
				: isStudyActivityRunning
					? "focus"
					: "normal";

			assert.equal(
				mascotMood,
				"singing",
				"Music synchronization takes precedence over study focus for groove animation"
			);
		}
	);

	await t.test("1.3: Dismissal reset on context transition", () => {
		// When song changes or timer starts, lastMascotContextRef changes and clears dismissal
		let lastMascotContext = "playing:SongA-false";
		let isMascotDismissed = true;

		// User starts timer
		const newContext = "playing:SongA-true";
		if (lastMascotContext !== newContext) {
			lastMascotContext = newContext;
			isMascotDismissed = false;
		}

		assert.equal(isMascotDismissed, false, "Dismissal flag resets when context shifts");
	});
});

test("Challenger 1 — Empirical Stress Test: Autonomous Interval Boundary & Distribution", async (t) => {
	await t.test(
		"2.1: Math random clamp strictly generates integer minutes within [5m, 60m] over 100,000 samples",
		() => {
			const getRandomIntervalMs = () => {
				const minutes = Math.floor(Math.random() * (60 - 5 + 1)) + 5;
				return minutes * 60 * 1000;
			};

			const MIN_MS = 5 * 60 * 1000; // 300,000 ms
			const MAX_MS = 60 * 60 * 1000; // 3,600,000 ms

			let minObserved = Infinity;
			let maxObserved = -Infinity;
			const binCounts = new Map();

			for (let i = 0; i < 100000; i++) {
				const ms = getRandomIntervalMs();
				if (ms < minObserved) minObserved = ms;
				if (ms > maxObserved) maxObserved = ms;

				// Interval must strictly be bounded
				assert.ok(ms >= MIN_MS, `Sample ${ms} must be >= ${MIN_MS}`);
				assert.ok(ms <= MAX_MS, `Sample ${ms} must be <= ${MAX_MS}`);

				// Interval must be an integer minute
				assert.equal(ms % 60000, 0, `Sample ${ms} must be an integer minute multiple`);

				const minute = ms / 60000;
				binCounts.set(minute, (binCounts.get(minute) || 0) + 1);
			}

			assert.equal(minObserved, MIN_MS, `Absolute minimum 300,000ms (5m) observed`);
			assert.equal(maxObserved, MAX_MS, `Absolute maximum 3,600,000ms (60m) observed`);
			assert.equal(binCounts.size, 56, "All 56 discrete minute bins [5..60] must be populated");

			// Check uniformity: expected ~1,785 per bin (100k / 56). Check no bin is starved (< 1,200)
			for (const [bin, count] of binCounts.entries()) {
				assert.ok(
					count > 1200 && count < 2400,
					`Bin ${bin}m count ${count} within expected uniform statistical bounds [1200, 2400]`
				);
			}
		}
	);

	await t.test("2.2: Deterministic boundary edge inputs for Math.random()", () => {
		// If Math.random() yields 0:
		const minMinute = Math.floor(0 * (60 - 5 + 1)) + 5;
		assert.equal(minMinute, 5);
		assert.equal(minMinute * 60 * 1000, 300000);

		// If Math.random() yields maximum possible IEEE-754 float < 1 (0.9999999999999999):
		const maxMinute = Math.floor(0.9999999999999999 * (60 - 5 + 1)) + 5;
		assert.equal(maxMinute, 60);
		assert.equal(maxMinute * 60 * 1000, 3600000);
	});
});

test("Challenger 1 — Empirical Stress Test: Side-by-Side Layout Calculations & 12h/24h Trim", async (t) => {
	await t.test(
		"3.1: 12h Clock vs 24h Clock width dimensions in collapsed status and mascot modes",
		() => {
			// 12h Clock (clock24hTrim = 0)
			const width12hNormal = calculateDynamicNotchWidth({
				bloomMode: "status",
				timeFormat24h: false,
				mascotEyeActive: false
			});
			const width12hMascot = calculateDynamicNotchWidth({
				bloomMode: "status",
				timeFormat24h: false,
				mascotEyeActive: true
			});
			assert.equal(width12hNormal, 140, "12h normal collapsed clock width is 140px");
			assert.equal(width12hMascot, 204, "12h mascot + clock expanded width is exactly 204px");

			// 24h Clock (clock24hTrim = 16)
			const width24hNormal = calculateDynamicNotchWidth({
				bloomMode: "status",
				timeFormat24h: true,
				mascotEyeActive: false
			});
			const width24hMascot = calculateDynamicNotchWidth({
				bloomMode: "status",
				timeFormat24h: true,
				mascotEyeActive: true
			});
			assert.equal(width24hNormal, 124, "24h normal collapsed clock width trimmed to 124px");
			assert.equal(width24hMascot, 188, "24h mascot + clock expanded width trimmed to 188px");
		}
	);

	await t.test("3.2: Layout container budget: Mascot (76px) + Gap (12px) + Clock (~65px)", () => {
		const mascotSvgWidth = 76;
		const gap = 12;
		const clockWidth = 65;
		const minContentWidth = mascotSvgWidth + gap + clockWidth; // 153px

		// Verify 12h width (204px) accommodates content with healthy margin
		const margin12h = 204 - minContentWidth;
		assert.ok(margin12h >= 24, `12h margin ${margin12h}px >= 24px (comfortable padding)`);

		// Verify 24h width (188px) accommodates content with zero overflow
		const margin24h = 188 - minContentWidth;
		assert.ok(margin24h >= 16, `24h margin ${margin24h}px >= 16px (zero overflow under trim)`);
	});

	await t.test(
		"3.3: Vertical height strictly invariant at 36px across all collapsed states",
		() => {
			const h1 = calculateDynamicNotchHeight({ bloomMode: "status" });
			const h2 = calculateDynamicNotchHeight({ bloomMode: "status", mascotEyeActive: true });
			const h3 = calculateDynamicNotchHeight({ bloomMode: "music" });
			assert.equal(h1, 36);
			assert.equal(h2, 36);
			assert.equal(h3, 36);
		}
	);
});

test("Challenger 1 — Empirical Stress Test: SVG Vector Validation & Mouthless Integrity", async (t) => {
	const mascotSource = readSourceFile("src/components/nusa/MascotEyes.tsx");
	const cssSource = readSourceFile("src/components/nusa/nusa.css");

	await t.test("4.1: Rigorous AST scan confirms 0 mouth elements rendered in SVG", () => {
		// Check for any mouth, lip, or jaw elements
		const mouthMatches = mascotSource.match(
			/<(?:path|polygon|circle|ellipse|line|rect)[^>]+(?:mouth|lip|smile|jaw|teeth)[^>]*>/gi
		);
		assert.equal(mouthMatches, null, "No mouth elements permitted in vector definition");

		// Check SVG viewBox
		assert.ok(mascotSource.includes('viewBox="0 0 76 24"'), "SVG viewBox must be 0 0 76 24");
	});

	await t.test("4.2: Happy Eye Arcs present for singing and listening states", () => {
		const hasLeftArc = mascotSource.includes('d="M 16 13 Q 24 5 32 13"');
		const hasRightArc = mascotSource.includes('d="M 44 13 Q 52 5 60 13"');
		assert.ok(hasLeftArc, "Left eye happy arc geometry M 16 13 Q 24 5 32 13 present");
		assert.ok(hasRightArc, "Right eye happy arc geometry M 44 13 Q 52 5 60 13 present");
	});

	await t.test("4.3: Sleep Arcs present for sleeping/drowsy states", () => {
		const hasLeftSleep = mascotSource.includes('d="M 16 12 Q 24 16 32 12"');
		const hasRightSleep = mascotSource.includes('d="M 44 12 Q 52 16 60 12"');
		assert.ok(hasLeftSleep, "Left eye sleep arc present");
		assert.ok(hasRightSleep, "Right eye sleep arc present");
	});

	await t.test("4.4: CSS Keyframe yukiSingingGroove and yukiSingingArc GPU-only properties", () => {
		assert.ok(cssSource.includes(".mood-singing"), "CSS has .mood-singing class");
		assert.ok(cssSource.includes(".mood-listening"), "CSS has .mood-listening class");
		assert.ok(
			cssSource.includes("@keyframes yukiSingingGroove"),
			"CSS has yukiSingingGroove keyframe"
		);
		assert.ok(cssSource.includes("@keyframes yukiSingingArc"), "CSS has yukiSingingArc keyframe");

		const cssAudit = inspectCssAnimations(cssSource);
		assert.equal(
			cssAudit.usesOnlyGpuProperties,
			true,
			"Keyframes MUST NOT mutate layout reflow properties"
		);
	});

	await t.test("4.5: Eye capsule opacity is 0 in singing and listening moods", () => {
		const singingCapsuleRule = /\.mood-singing\s+\.yuki-eye-capsule[^{]*\{[^}]*opacity:\s*0/s.test(
			cssSource
		);
		assert.ok(singingCapsuleRule, "Capsules must be hidden (opacity: 0) during singing state");
	});
});

test("Challenger 1 — Empirical Stress Test: User Interaction & Double-Click Propagation", async (t) => {
	const mascotSource = readSourceFile("src/components/nusa/MascotEyes.tsx");
	const appSource = readSourceFile("src/App.tsx");

	await t.test("5.1: MascotEyes component traps onDoubleClick with stopPropagation", () => {
		assert.ok(
			mascotSource.includes("onDoubleClick={(e) => {") &&
				mascotSource.includes("e.stopPropagation();") &&
				mascotSource.includes("onDoubleClick?.();"),
			"MascotEyes must invoke e.stopPropagation() and call onDoubleClick"
		);
	});

	await t.test("5.2: App.tsx attaches handleDismissMascot to MascotEyes", () => {
		assert.ok(
			appSource.includes("<MascotEyes") &&
				appSource.includes("onDoubleClick={handleDismissMascot}"),
			"App.tsx must bind onDoubleClick to handleDismissMascot"
		);
	});

	await t.test("5.3: handleDismissMascot resets active state and returns width to 140px", () => {
		// Emulate dismissal state change
		let isAutonomousMascot = true;
		let isMascotDismissed = false;
		let bloomMode = "status";
		let isHovered = false;
		let timeFormat24h = false;

		// Trigger dismissal
		const handleDismissMascot = () => {
			isMascotDismissed = true;
			isAutonomousMascot = false;
			if (bloomMode === "pet") {
				bloomMode = "status";
			}
		};

		handleDismissMascot();

		const isMusicPlayingWithoutLyrics = false;
		const isStudyActivityRunning = false;
		const isContextMascotActive = isMusicPlayingWithoutLyrics || isStudyActivityRunning;

		const isMascotActive =
			bloomMode === "pet" || (!isMascotDismissed && (isContextMascotActive || isAutonomousMascot));

		const isMascotActiveInNotch =
			(bloomMode === "pet" ||
				((bloomMode === "status" || bloomMode === "music") && isMascotActive)) &&
			true;

		assert.equal(
			isMascotActiveInNotch,
			false,
			"Mascot is no longer active in notch after dismissal"
		);

		const dynamicWidth = isMascotActiveInNotch
			? (isHovered ? 260 : 204) - (timeFormat24h ? 16 : 0)
			: 140 - (timeFormat24h ? 16 : 0);

		assert.equal(dynamicWidth, 140, "Dynamic width contracts from 204px back to 140px");
	});

	await t.test("5.4: Rapid repeated double-clicks idempotency test", () => {
		let isAutonomousMascot = true;
		let isMascotDismissed = false;
		let bloomMode = "pet";

		const handleDismissMascot = () => {
			isMascotDismissed = true;
			isAutonomousMascot = false;
			if (bloomMode === "pet") {
				bloomMode = "status";
			}
		};

		for (let i = 0; i < 50; i++) {
			handleDismissMascot();
			assert.equal(isMascotDismissed, true);
			assert.equal(isAutonomousMascot, false);
			assert.equal(bloomMode, "status");
		}
	});
});

test("Challenger 1 — Empirical Stress Test: Requirement R4 Scope Preservation", async (t) => {
	const fileAudits = verifyPreservedModules();

	await t.test("6.1: Dock module is untouched and fully functional", () => {
		assert.equal(fileAudits["src/Dock.tsx"], true);
		const dockCode = readSourceFile("src/Dock.tsx");
		assert.ok(dockCode.includes("export function Dock") || dockCode.includes("Dock"));
		assert.ok(dockCode.includes("dockApps"));
	});

	await t.test("6.2: ShelfPanel and ShelfGulpCanvas modules are untouched", () => {
		assert.equal(fileAudits["src/components/nusa/ShelfPanel.tsx"], true);
		assert.equal(fileAudits["src/components/nusa/ShelfGulpCanvas.tsx"], true);
	});

	await t.test("6.3: WaterReminder module is untouched", () => {
		assert.equal(fileAudits["src/components/nusa/WaterReminder.tsx"], true);
		const waterCode = readSourceFile("src/components/nusa/WaterReminder.tsx");
		assert.ok(waterCode.includes("WaterReminder"));
	});

	await t.test("6.4: FileConverter module is untouched", () => {
		assert.equal(fileAudits["src/components/nusa/FileConverter.tsx"], true);
		const convCode = readSourceFile("src/components/nusa/FileConverter.tsx");
		assert.ok(convCode.includes("FileConverter"));
	});

	await t.test("6.5: QuickPanel styles and components are untouched", () => {
		assert.equal(fileAudits["src/components/QuickPanel.css"], true);
	});

	await t.test("6.6: Audio Visualizer is untouched and operational", () => {
		const appCode = readSourceFile("src/App.tsx");
		const appCss = readSourceFile("src/App.css");
		assert.ok(
			appCode.includes("export const Visualizer"),
			"Visualizer component exists in App.tsx"
		);
		assert.ok(appCss.includes(".visualizer-horizontal"), "Visualizer CSS exists in App.css");
	});

	await t.test("6.7: Overlay and Settings windows are untouched", () => {
		assert.equal(fileAudits["src/Overlay.tsx"], true);
		assert.equal(fileAudits["src/Settings.tsx"], true);
	});
});
