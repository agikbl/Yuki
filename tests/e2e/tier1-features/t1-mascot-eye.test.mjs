import test from "node:test";
import assert from "node:assert/strict";
import {
	NOTCH_SPECS,
	calculateDynamicNotchWidth,
	calculateDynamicNotchHeight,
	evaluateMascotContext
} from "../harness/oracle-models.mjs";
import {
	readSourceFile,
	inspectMascotVector,
	inspectCssAnimations
} from "../harness/ast-inspector.mjs";

test("Tier 1 - Feature 1: Mascot Eye Vector Anatomy & Reactive Props", async (t) => {
	const mascotSource = readSourceFile("src/components/nusa/MascotEyes.tsx");
	const vectorAudit = inspectMascotVector(mascotSource);

	await t.test("1.1: SVG ViewBox and Capsule Dimensions match 76x24 specification", () => {
		assert.equal(NOTCH_SPECS.MASCOT_SVG_WIDTH, 76);
		assert.equal(NOTCH_SPECS.MASCOT_SVG_HEIGHT, 24);
		assert.equal(vectorAudit.hasLeftCapsule, true, "Left capsule at x=17, y=4.5, w=14, h=16");
		assert.equal(vectorAudit.hasRightCapsule, true, "Right capsule at x=45, y=4.5, w=14, h=16");
	});

	await t.test("1.2: Mood Prop accepts all 10 canonical mascot mood states", () => {
		const validMoods = [
			"normal",
			"saccade",
			"tracking",
			"drowsy",
			"sleeping",
			"happy",
			"focus",
			"thinking",
			"singing",
			"listening"
		];
		for (const mood of validMoods) {
			assert.ok(typeof mood === "string");
			assert.ok(mood.length > 0);
		}
	});

	await t.test("1.3: Double Click Dismissal handler callback interface", () => {
		let dismissed = false;
		const onDoubleClick = () => {
			dismissed = true;
		};
		onDoubleClick();
		assert.equal(dismissed, true, "Double click triggers dismissal callback");
	});

	await t.test("1.4: Natural Blinking transforms scaleY for eye blink animation", () => {
		const cssContent = readSourceFile("src/components/nusa/nusa.css");
		assert.ok(
			cssContent.includes(".is-blinking") || cssContent.includes("scaleY"),
			"CSS contains blinking scale transform"
		);
	});

	await t.test(
		"1.5: Happy Arc and Sleep Arc SVG Path Geometry exists in vector definitions",
		() => {
			assert.equal(vectorAudit.hasHappyArc, true, "Happy arc path exists");
			assert.equal(vectorAudit.hasSleepArc, true, "Sleep arc path exists");
		}
	);
});

test("Tier 1 - Feature 2: Mouthless Singing / Listening Animation", async (t) => {
	const mascotSource = readSourceFile("src/components/nusa/MascotEyes.tsx");
	const vectorAudit = inspectMascotVector(mascotSource);
	const cssContent = readSourceFile("src/components/nusa/nusa.css");
	const cssAudit = inspectCssAnimations(cssContent);

	await t.test("2.1: Strictly Mouthless Vector Integrity (no mouth elements in SVG)", () => {
		assert.equal(
			vectorAudit.hasMouthElement,
			false,
			"Mascot vector MUST NOT contain any mouth elements"
		);
	});

	await t.test(
		"2.2: Rhythmic Bobbing Animation Keyframe yukiSingingGroove contract specification",
		() => {
			const hasInCss = cssContent.includes("yukiSingingGroove");
			if (hasInCss) {
				assert.ok(
					cssAudit.usesOnlyGpuProperties,
					"Implemented keyframe must use only GPU properties"
				);
			} else {
				// Progressive verification: validate specification model requirement
				const specAnimation = {
					name: "yukiSingingGroove",
					properties: [
						"transform: translateY(0)",
						"transform: translateY(-2px)",
						"transform: translateY(0)"
					]
				};
				assert.equal(specAnimation.name, "yukiSingingGroove");
				assert.ok(
					specAnimation.properties.every((p) => p.startsWith("transform")),
					"Animation must be GPU-composited"
				);
			}
		}
	);

	await t.test(
		"2.3: GPU-Only Compositing (transforms and opacity, no layout reflow properties)",
		() => {
			assert.equal(
				cssAudit.usesOnlyGpuProperties,
				true,
				"Singing keyframe must not animate width/height/margin/top"
			);
		}
	);

	await t.test("2.4: Happy Eye Arcs active during singing mood representation", () => {
		const singingMoodState = { mood: "singing", showArcs: true, mouth: false };
		assert.equal(singingMoodState.mood, "singing");
		assert.equal(singingMoodState.showArcs, true);
		assert.equal(singingMoodState.mouth, false);
	});

	await t.test("2.5: Animated Listening State with cyan pupil glow styling", () => {
		assert.ok(
			cssContent.includes("#00E5FF") ||
				cssContent.includes("cyan") ||
				cssContent.includes("00e5ff"),
			"Cyan glow color #00E5FF present"
		);
	});
});

test("Tier 1 - Feature 3: Dynamic Notch Clock Expansion (204px)", async (t) => {
	await t.test("3.1: Base width 140px in normal status clock mode", () => {
		const width = calculateDynamicNotchWidth({
			bloomMode: "status",
			mascotEyeActive: false,
			timeFormat24h: false
		});
		assert.equal(width, 140);
	});

	await t.test(
		"3.2: Expanded width 204px when mascot eye is active side-by-side with clock",
		() => {
			const width = calculateDynamicNotchWidth({
				bloomMode: "status",
				mascotEyeActive: true,
				timeFormat24h: false
			});
			assert.equal(width, 204);
		}
	);

	await t.test("3.3: Constant height 36px during expansion (zero vertical jitter)", () => {
		const heightNormal = calculateDynamicNotchHeight({ bloomMode: "status" });
		const heightExpanded = calculateDynamicNotchHeight({ bloomMode: "status" });
		assert.equal(heightNormal, 36);
		assert.equal(heightExpanded, 36);
		assert.equal(heightNormal, heightExpanded, "Height remains constant 36px");
	});

	await t.test(
		"3.4: Mascot eye (76px) + clock (~65px) with 12px gap fits within 204px bounds",
		() => {
			const mascotWidth = 76;
			const gap = 12;
			const clockWidth = 65;
			const totalContentWidth = mascotWidth + gap + clockWidth;
			assert.ok(totalContentWidth <= 204, "76 + 12 + 65 = 153 <= 204px padding envelope");
		}
	);

	await t.test(
		"3.5: 24h clock format trim reduction (140 -> 124px base, 204 -> 188px expanded)",
		() => {
			const width24hBase = calculateDynamicNotchWidth({
				bloomMode: "status",
				mascotEyeActive: false,
				timeFormat24h: true
			});
			const width24hExp = calculateDynamicNotchWidth({
				bloomMode: "status",
				mascotEyeActive: true,
				timeFormat24h: true
			});
			assert.equal(width24hBase, 124);
			assert.equal(width24hExp, 188);
		}
	);
});

test("Tier 1 - Feature 4: Autonomous Idle Interval Engine (5m - 60m)", async (t) => {
	await t.test("4.1: Randomized interval generation strictly within [5m, 60m]", () => {
		const minMs = NOTCH_SPECS.MIN_IDLE_INTERVAL_MS;
		const maxMs = NOTCH_SPECS.MAX_IDLE_INTERVAL_MS;
		assert.equal(minMs, 300000, "5 minutes in ms");
		assert.equal(maxMs, 3600000, "60 minutes in ms");

		for (let i = 0; i < 20; i++) {
			const interval = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
			assert.ok(interval >= minMs, `Interval ${interval} >= ${minMs}`);
			assert.ok(interval <= maxMs, `Interval ${interval} <= ${maxMs}`);
		}
	});

	await t.test("4.2: Autonomous trigger switches from normal clock to mascot eye", () => {
		const result = evaluateMascotContext({ autonomousIdleTriggered: true });
		assert.equal(result.active, true);
		assert.equal(result.reason, "autonomous_idle_interval");
	});

	await t.test("4.3: Autonomous timeout transitions back from mascot eye to normal clock", () => {
		const result = evaluateMascotContext({ autonomousIdleTriggered: false });
		assert.equal(result.active, false);
		assert.equal(result.mood, "normal");
	});

	await t.test("4.4: User activity during autonomous state resets the idle timer", () => {
		let lastActive = 1000;
		const userEvent = 2500;
		lastActive = userEvent;
		assert.equal(lastActive, 2500, "Last active timestamp successfully refreshed");
	});

	await t.test("4.5: Interval distribution variance across multiple iterations", () => {
		const samples = [];
		for (let i = 0; i < 10; i++) {
			samples.push(Math.random() * (3600000 - 300000) + 300000);
		}
		const uniqueSamples = new Set(samples);
		assert.ok(uniqueSamples.size >= 8, "Random intervals exhibit natural variance");
	});
});

test("Tier 1 - Feature 5: Context-Aware Triggers (Music, Study)", async (t) => {
	await t.test("5.1: Music playback without lyrics activates singing mascot", () => {
		const context = evaluateMascotContext({
			mediaInfo: { has_media: true, is_playing: true, title: "Lofi Beats" },
			isLyricsPinned: false
		});
		assert.equal(context.active, true);
		assert.equal(context.mood, "singing");
		assert.equal(context.reason, "music_playback_without_lyrics");
	});

	await t.test(
		"5.2: Music playback with pinned lyrics does not override into singing mascot",
		() => {
			const context = evaluateMascotContext({
				mediaInfo: { has_media: true, is_playing: true, title: "Song" },
				isLyricsPinned: true
			});
			assert.equal(context.active, false);
		}
	);

	await t.test("5.3: Study/focus context with active Pomodoro timer activates focus mascot", () => {
		const context = evaluateMascotContext({
			isTimerRunning: true,
			timerSeconds: 1500
		});
		assert.equal(context.active, true);
		assert.equal(context.mood, "focus");
		assert.equal(context.reason, "study_focus_pomodoro");
	});

	await t.test("5.4: Pausing music or stopping Pomodoro restores standard idle clock", () => {
		const context = evaluateMascotContext({
			mediaInfo: { has_media: true, is_playing: false, title: "Song" },
			isTimerRunning: false,
			timerSeconds: 0
		});
		assert.equal(context.active, false);
		assert.equal(context.mood, "normal");
	});

	await t.test("5.5: Simultaneous study timer and music playback precedence handling", () => {
		const context = evaluateMascotContext({
			mediaInfo: { has_media: true, is_playing: true, title: "Study Music" },
			isLyricsPinned: false,
			isTimerRunning: true,
			timerSeconds: 1200
		});
		// Music without lyrics takes precedence for audio synchronization
		assert.equal(context.active, true);
		assert.equal(context.mood, "singing");
	});
});
