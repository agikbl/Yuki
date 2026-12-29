import React, { useState, useEffect, useRef, useCallback } from "react";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { resolveMascotEyeColor } from "../../theme";
import "./nusa.css";

export type MusicMood =
	| "music-bounce"
	| "music-vibe"
	| "music-pulse"
	| "music-wave"
	| "music-equalizer"
	| "music-half-closed"
	| "music-sparkle"
	| "music-headbang"
	| "music-sway"
	| "music-blink-sync";

export type IdleMood =
	| "idle-breathe"
	| "idle-look-around"
	| "idle-drowsy"
	| "idle-sleep"
	| "idle-curious"
	| "idle-thinking"
	| "idle-happy-hop"
	| "idle-focus"
	| "idle-glance-side"
	| "idle-wink";

export type MascotMood =
	| "normal"
	| "saccade"
	| "tracking"
	| "drowsy"
	| "sleeping"
	| "happy"
	| "focus"
	| "thinking"
	| "singing"
	| "listening"
	| MusicMood
	| IdleMood;

export const MUSIC_MOODS: MusicMood[] = [
	"music-bounce",
	"music-vibe",
	"music-pulse",
	"music-wave",
	"music-equalizer",
	"music-half-closed",
	"music-sparkle",
	"music-headbang",
	"music-sway",
	"music-blink-sync"
];

export const IDLE_MOODS: IdleMood[] = [
	"idle-breathe",
	"idle-look-around",
	"idle-drowsy",
	"idle-sleep",
	"idle-curious",
	"idle-thinking",
	"idle-happy-hop",
	"idle-focus",
	"idle-glance-side",
	"idle-wink"
];

export interface MascotEyesProps {
	mood?: MascotMood;
	initialMood?: MascotMood;
	interactive?: boolean;
	onWake?: () => void;
	onClick?: () => void;
	onDoubleClick?: () => void;
}

export const MascotEyes: React.FC<MascotEyesProps> = ({
	mood: propMood,
	initialMood = "normal",
	interactive = true,
	onWake,
	onClick,
	onDoubleClick
}) => {
	const [mood, setMood] = useState<MascotMood>(propMood ?? initialMood);
	const [isBlinking, setIsBlinking] = useState(false);
	const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
	const [eyeColor, setEyeColor] = useState<string>(() => resolveMascotEyeColor());

	const containerRef = useRef<HTMLDivElement>(null);
	const lastActiveRef = useRef<number>(Date.now());
	const blinkTimerRef = useRef<NodeJS.Timeout | null>(null);
	const idleCheckTimerRef = useRef<NodeJS.Timeout | null>(null);
	const musicCycleTimerRef = useRef<NodeJS.Timeout | null>(null);
	const musicMoodIndexRef = useRef<number>(0);

	// Synchronize eye color with system settings
	useEffect(() => {
		let isMounted = true;
		setEyeColor(resolveMascotEyeColor());

		const unlistenPromise = listen<{ key: string; value: any }>("settings-changed", (event) => {
			if (!isMounted) return;
			if (
				event.payload.key === "yuki-mascot-eye-color-mode" ||
				event.payload.key === "yuki-mascot-eye-custom-color"
			) {
				setEyeColor(resolveMascotEyeColor());
			}
		});

		return () => {
			isMounted = false;
			unlistenPromise.then((unsub) => unsub());
		};
	}, []);

	// Synchronize controlled mood prop & manage music animation cycling
	useEffect(() => {
		if (propMood === undefined) return;

		if (propMood === "singing" || propMood === "listening") {
			// Cycle through all 10 music animation states during music playback
			setMood(MUSIC_MOODS[musicMoodIndexRef.current]);

			if (musicCycleTimerRef.current) clearInterval(musicCycleTimerRef.current);
			musicCycleTimerRef.current = setInterval(() => {
				musicMoodIndexRef.current = (musicMoodIndexRef.current + 1) % MUSIC_MOODS.length;
				setMood(MUSIC_MOODS[musicMoodIndexRef.current]);
			}, 60000);

			return () => {
				if (musicCycleTimerRef.current) {
					clearInterval(musicCycleTimerRef.current);
					musicCycleTimerRef.current = null;
				}
			};
		} else {
			// Direct mood specified (e.g. specific music mood or explicit idle mood)
			if (musicCycleTimerRef.current) {
				clearInterval(musicCycleTimerRef.current);
				musicCycleTimerRef.current = null;
			}
			setMood(propMood);
		}
	}, [propMood]);

	// 1. Natural Blinking Loop (every 3s - 5.5s)
	useEffect(() => {
		let isMounted = true;

		const scheduleNextBlink = () => {
			const delay = Math.random() * 2500 + 3000;
			blinkTimerRef.current = setTimeout(() => {
				if (!isMounted) return;
				const isClosedEyeMood =
					mood === "sleeping" ||
					mood === "idle-sleep" ||
					mood === "happy" ||
					mood === "idle-happy-hop" ||
					mood === "singing" ||
					mood === "listening" ||
					mood === "music-vibe" ||
					mood === "music-blink-sync";

				if (!isClosedEyeMood) {
					setIsBlinking(true);
					setTimeout(() => {
						if (isMounted) setIsBlinking(false);
					}, 120);
				}
				scheduleNextBlink();
			}, delay);
		};

		scheduleNextBlink();
		return () => {
			isMounted = false;
			if (blinkTimerRef.current) clearTimeout(blinkTimerRef.current);
		};
	}, [mood]);

	// 2. Autonomous Idle Behavior Scheduler (10 States)
	useEffect(() => {
		// Only run autonomous idle loop when not controlled by music or dedicated prop
		if (propMood !== undefined && propMood !== "normal" && propMood !== "idle-breathe") return;
		let isMounted = true;

		const checkIdleStatus = () => {
			const now = Date.now();
			const idleTime = now - lastActiveRef.current;

			if (idleTime > 90000) {
				// Deep sleep (>90s)
				if (mood !== "idle-sleep" && mood !== "sleeping") {
					setMood("idle-sleep");
				}
			} else if (idleTime > 45000) {
				// Drowsy (45s - 90s)
				if (
					mood !== "idle-drowsy" &&
					mood !== "drowsy" &&
					mood !== "idle-sleep" &&
					mood !== "sleeping"
				) {
					setMood("idle-drowsy");
				}
			} else if (idleTime > 10000) {
				// Random micro-activity (10s - 45s)
				if (mood === "normal" || mood === "idle-breathe") {
					const microBehaviors: IdleMood[] = [
						"idle-look-around",
						"idle-curious",
						"idle-thinking",
						"idle-glance-side",
						"idle-wink",
						"idle-focus"
					];
					const selected = microBehaviors[Math.floor(Math.random() * microBehaviors.length)];
					setMood(selected);

					setTimeout(() => {
						if (
							isMounted &&
							Date.now() - lastActiveRef.current >= 10000 &&
							Date.now() - lastActiveRef.current < 45000
						) {
							setMood("idle-breathe");
						}
					}, 2800);
				}
			} else {
				// Active respiration (<10s)
				if (
					mood !== "idle-breathe" &&
					mood !== "normal" &&
					!mood.startsWith("music-") &&
					mood !== "idle-happy-hop" &&
					mood !== "happy"
				) {
					setMood("idle-breathe");
				}
			}

			idleCheckTimerRef.current = setTimeout(checkIdleStatus, 4500);
		};

		idleCheckTimerRef.current = setTimeout(checkIdleStatus, 4500);
		return () => {
			isMounted = false;
			if (idleCheckTimerRef.current) clearTimeout(idleCheckTimerRef.current);
		};
	}, [mood, propMood]);

	// 3. Global Windows Cursor Tracking via Low-Level Win32 Hook
	useEffect(() => {
		let unlisten: UnlistenFn | null = null;
		let isMounted = true;

		listen<[number, number, number, number]>("global-cursor-pos", (event) => {
			if (!isMounted || !interactive) return;
			const [relX, relY, monW, monH] = event.payload;

			lastActiveRef.current = Date.now();

			// If sleeping or drowsy, wake up smoothly upon cursor movement anywhere on screen
			if (propMood === undefined || propMood === "normal" || propMood === "idle-breathe") {
				setMood((prev) => {
					if (
						prev === "sleeping" ||
						prev === "idle-sleep" ||
						prev === "drowsy" ||
						prev === "idle-drowsy"
					) {
						onWake?.();
						return "idle-breathe";
					}
					return prev;
				});
			}

			const isNonTrackingMood =
				mood === "sleeping" ||
				mood === "idle-sleep" ||
				mood === "happy" ||
				mood === "idle-happy-hop" ||
				mood === "singing" ||
				mood === "listening" ||
				mood === "music-headbang" ||
				mood === "music-bounce" ||
				mood === "music-wave" ||
				mood === "music-sway" ||
				mood === "music-vibe";

			if (isNonTrackingMood) return;

			// Primary Monitor center-top reference
			const widthSafe = monW > 0 ? monW : 1920;
			const heightSafe = monH > 0 ? monH : 1080;
			const centerX = widthSafe / 2;
			const centerY = 18; // Notch resting Y-level

			const normX = (relX - centerX) / (widthSafe / 2); // -1.0 to +1.0
			const normY = (relY - centerY) / heightSafe; // 0.0 to 1.0

			const maxMoveX = 5.0;
			const maxMoveY = 3.8;

			const clampedX = Math.max(-maxMoveX, Math.min(maxMoveX, normX * maxMoveX));
			const clampedY = Math.max(-1.0, Math.min(maxMoveY, normY * maxMoveY));

			setEyeOffset({
				x: Math.round(clampedX * 10) / 10,
				y: Math.round(clampedY * 10) / 10
			});
		})
			.then((unsub) => {
				if (isMounted) {
					unlisten = unsub;
				} else {
					unsub();
				}
			})
			.catch((err) => {
				console.warn("Global cursor listener not available:", err);
			});

		return () => {
			isMounted = false;
			if (unlisten) unlisten();
		};
	}, [interactive, mood, onWake, propMood]);

	// Local fallback tracking if mouse enters notch directly
	const handleLocalMouseMove = useCallback(
		(e: React.MouseEvent<HTMLDivElement>) => {
			if (!interactive) return;
			lastActiveRef.current = Date.now();
			if (
				(propMood === undefined || propMood === "normal" || propMood === "idle-breathe") &&
				(mood === "sleeping" ||
					mood === "idle-sleep" ||
					mood === "drowsy" ||
					mood === "idle-drowsy")
			) {
				setMood("idle-breathe");
				onWake?.();
			}

			const isNonTrackingMood =
				mood === "sleeping" ||
				mood === "idle-sleep" ||
				mood === "happy" ||
				mood === "idle-happy-hop" ||
				mood === "singing" ||
				mood === "listening" ||
				mood === "music-headbang" ||
				mood === "music-bounce" ||
				mood === "music-wave" ||
				mood === "music-sway" ||
				mood === "music-vibe";

			if (isNonTrackingMood) return;

			if (!containerRef.current) return;
			const rect = containerRef.current.getBoundingClientRect();
			const centerX = rect.left + rect.width / 2;
			const centerY = rect.top + rect.height / 2;

			const deltaX = (e.clientX - centerX) / (rect.width / 2);
			const deltaY = (e.clientY - centerY) / (rect.height / 2);

			const clampedX = Math.max(-5.0, Math.min(5.0, deltaX * 5.0));
			const clampedY = Math.max(-1.0, Math.min(3.8, deltaY * 3.8));

			setEyeOffset({
				x: Math.round(clampedX * 10) / 10,
				y: Math.round(clampedY * 10) / 10
			});
		},
		[interactive, mood, onWake, propMood]
	);

	const handleClick = useCallback(
		(e: React.MouseEvent) => {
			e.stopPropagation();
			lastActiveRef.current = Date.now();
			setMood("idle-happy-hop");
			onClick?.();
			setTimeout(() => {
				setMood("idle-breathe");
			}, 1800);
		},
		[onClick]
	);

	const isIntenseMusicMood =
		mood === "music-headbang" ||
		mood === "music-bounce" ||
		mood === "music-wave" ||
		mood === "music-sway";

	const effectiveOffset = isIntenseMusicMood ? { x: 0, y: 0 } : eyeOffset;
	const eyeTransform = `translate3d(${effectiveOffset.x.toFixed(1)}px, ${effectiveOffset.y.toFixed(1)}px, 0)`;

	return (
		<div
			ref={containerRef}
			className={`yuki-mascot-root mood-${mood} ${isBlinking ? "is-blinking" : ""}`}
			style={{ "--yuki-eye-color": eyeColor } as React.CSSProperties}
			onMouseMove={handleLocalMouseMove}
			onClick={handleClick}
			onDoubleClick={(e) => {
				e.stopPropagation();
				onDoubleClick?.();
			}}
			// Deliberately no `title` here: the WebView renders it as a native white
			// tooltip with the system font, which looked pasted onto the dark notch.
			// Screen readers get the same wording through aria-label instead.
			aria-label="Yuki Mascot Eyes — mengikuti kursor di seluruh layar"
		>
			{/* Floating Sleeping Zzz Particle */}
			{(mood === "sleeping" || mood === "idle-sleep") && <div className="zzz-particle">Zzz</div>}

			{/* Minimalist Cyber-Flat Vector Eyes (Zero mouth, 60 FPS GPU composited) */}
			<svg
				className="yuki-mascot-svg"
				viewBox="0 0 76 24"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
			>
				{/* Orbiting Thinking Sparks when processing */}
				{(mood === "thinking" || mood === "idle-thinking") && (
					<g className="orbital-ring">
						<circle cx="21" cy="4" r="1.2" fill="var(--yuki-eye-color, #00E5FF)" />
						<circle cx="55" cy="20" r="1.2" fill="var(--yuki-eye-color, #00E5FF)" />
					</g>
				)}

				{/* LEFT EYE */}
				<g className="yuki-eye left-eye">
					{/* Base Capsule */}
					<g className="yuki-eye-shape-group" style={{ transform: eyeTransform }}>
						<rect
							className="yuki-eye-capsule"
							x="17"
							y="4.5"
							width="14"
							height="16"
							rx="7"
							fill="var(--yuki-eye-color, #00E5FF)"
						/>
					</g>

					{/* Equalizer Bars (Left Eye) */}
					<g className="yuki-equalizer-bars">
						<rect
							className="yuki-eq-bar yuki-eq-bar-1"
							x="17.5"
							y="6"
							width="3"
							height="13"
							rx="1.5"
							fill="var(--yuki-eye-color, #00E5FF)"
						/>
						<rect
							className="yuki-eq-bar yuki-eq-bar-2"
							x="22.5"
							y="4"
							width="3"
							height="17"
							rx="1.5"
							fill="var(--yuki-eye-color, #00E5FF)"
						/>
						<rect
							className="yuki-eq-bar yuki-eq-bar-3"
							x="27.5"
							y="7.5"
							width="3"
							height="10"
							rx="1.5"
							fill="var(--yuki-eye-color, #00E5FF)"
						/>
					</g>

					{/* Starburst Sparkle (Left Eye) */}
					<path
						className="yuki-starburst"
						d="M 24 4.5 Q 24 12.5 17 12.5 Q 24 12.5 24 20.5 Q 24 12.5 31 12.5 Q 24 12.5 24 4.5 Z"
						fill="var(--yuki-eye-color, #00E5FF)"
					/>

					{/* Emotional Expressions (Happy / Sleep Arcs) */}
					<path
						className="yuki-happy-arc"
						d="M 16 13 Q 24 5 32 13"
						stroke="var(--yuki-eye-color, #00E5FF)"
						strokeWidth="2.6"
						strokeLinecap="round"
					/>
					<path
						className="yuki-sleep-arc"
						d="M 16 12 Q 24 16 32 12"
						stroke="var(--yuki-eye-color, #00E5FF)"
						strokeWidth="2.2"
						strokeLinecap="round"
					/>
				</g>

				{/* RIGHT EYE */}
				<g className="yuki-eye right-eye">
					{/* Base Capsule */}
					<g className="yuki-eye-shape-group" style={{ transform: eyeTransform }}>
						<rect
							className="yuki-eye-capsule"
							x="45"
							y="4.5"
							width="14"
							height="16"
							rx="7"
							fill="var(--yuki-eye-color, #00E5FF)"
						/>
					</g>

					{/* Equalizer Bars (Right Eye) */}
					<g className="yuki-equalizer-bars">
						<rect
							className="yuki-eq-bar yuki-eq-bar-1"
							x="45.5"
							y="7.5"
							width="3"
							height="10"
							rx="1.5"
							fill="var(--yuki-eye-color, #00E5FF)"
						/>
						<rect
							className="yuki-eq-bar yuki-eq-bar-2"
							x="50.5"
							y="4"
							width="3"
							height="17"
							rx="1.5"
							fill="var(--yuki-eye-color, #00E5FF)"
						/>
						<rect
							className="yuki-eq-bar yuki-eq-bar-3"
							x="55.5"
							y="6"
							width="3"
							height="13"
							rx="1.5"
							fill="var(--yuki-eye-color, #00E5FF)"
						/>
					</g>

					{/* Starburst Sparkle (Right Eye) */}
					<path
						className="yuki-starburst"
						d="M 52 4.5 Q 52 12.5 45 12.5 Q 52 12.5 52 20.5 Q 52 12.5 59 12.5 Q 52 12.5 52 4.5 Z"
						fill="var(--yuki-eye-color, #00E5FF)"
					/>

					{/* Emotional Expressions (Happy / Sleep Arcs) */}
					<path
						className="yuki-happy-arc"
						d="M 44 13 Q 52 5 60 13"
						stroke="var(--yuki-eye-color, #00E5FF)"
						strokeWidth="2.6"
						strokeLinecap="round"
					/>
					<path
						className="yuki-sleep-arc"
						d="M 44 12 Q 52 16 60 12"
						stroke="var(--yuki-eye-color, #00E5FF)"
						strokeWidth="2.2"
						strokeLinecap="round"
					/>
				</g>
			</svg>
		</div>
	);
};

export default MascotEyes;
