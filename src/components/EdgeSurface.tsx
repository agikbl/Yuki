import { useState, useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { Volume2, VolumeX, Sun } from "lucide-react";
import "./EdgeSurface.css";

type Edge = "top" | "bottom" | "left" | "right";

interface EdgeSurfaceProps {
	/** The screen edge the surface hangs from. */
	edge: Edge;
	/** Show the concave flares that bridge the pill to the edge. */
	flares?: boolean;
	/** Suppress HUD when volume/brightness changed directly from inside notch or when notch is open. */
	suppressHud?: boolean;
}

interface HudState {
	type: "volume" | "brightness";
	value: number; // 0..100
	isMuted?: boolean;
}

/**
 * Background of a surface attached to a screen edge (the notch, the dock, the
 * volume and brightness overlays): the pill plus its two flares, drawn as one
 * layer. Render it as the first child of a positioned, isolated element that
 * sets `--surface-bg`; the pill takes that element's corner radii.
 * Also houses the Slim Edge-Hugging HUD for Volume and Brightness positioned always below the notch.
 */
export function EdgeSurface({ edge, flares = true, suppressHud = false }: EdgeSurfaceProps) {
	const [hud, setHud] = useState<HudState | null>(null);
	const timerRef = useRef<any>(null);
	const suppressRef = useRef(suppressHud);
	suppressRef.current = suppressHud;

	useEffect(() => {
		if (edge !== "top") return;

		const unlistenVol = listen<{ volume: number; is_muted: boolean }>("volume-change", (event) => {
			if (suppressRef.current) {
				setHud(null);
				return;
			}
			const percent = Math.round(event.payload.volume * 100);
			setHud({
				type: "volume",
				value: percent,
				isMuted: event.payload.is_muted
			});
			if (timerRef.current) clearTimeout(timerRef.current);
			timerRef.current = setTimeout(() => setHud(null), 1800);
		});

		const unlistenBright = listen<{ brightness: number }>("brightness-change", (event) => {
			if (suppressRef.current) {
				setHud(null);
				return;
			}
			setHud({
				type: "brightness",
				value: event.payload.brightness
			});
			if (timerRef.current) clearTimeout(timerRef.current);
			timerRef.current = setTimeout(() => setHud(null), 1800);
		});

		return () => {
			unlistenVol.then((fn) => fn());
			unlistenBright.then((fn) => fn());
			if (timerRef.current) clearTimeout(timerRef.current);
		};
	}, [edge]);

	// Clear HUD if suppressHud becomes true while HUD is active
	useEffect(() => {
		if (suppressHud && hud) {
			setHud(null);
		}
	}, [suppressHud, hud]);

	return (
		<>
			<div
				className={`edge-surface edge-surface--${edge}${flares ? " show-flares" : ""}`}
				aria-hidden="true"
			>
				<span className="edge-surface-flare edge-surface-flare--start" />
				<span className="edge-surface-flare edge-surface-flare--end" />
			</div>

			{/* Slim Edge-Hugging HUD (Volume / Brightness) - Always positioned strictly below the notch */}
			{edge === "top" && !suppressHud && hud && (
				<div
					className="edge-slim-hud"
					style={{
						position: "absolute",
						top: "calc(100% + 8px)",
						left: "50%",
						transform: "translateX(-50%)",
						display: "flex",
						alignItems: "center",
						gap: "6px",
						padding: "3px 10px",
						borderRadius: "10px",
						backgroundColor: "rgba(15, 23, 42, 0.92)",
						backdropFilter: "blur(14px)",
						border: "1px solid rgba(255, 255, 255, 0.15)",
						boxShadow: "0 6px 18px rgba(0, 0, 0, 0.45)",
						pointerEvents: "none",
						zIndex: 99999,
						whiteSpace: "nowrap",
						animation: "edgeHudSlideDown 0.2s cubic-bezier(0.16, 1, 0.3, 1)"
					}}
				>
					{hud.type === "volume" ? (
						hud.isMuted ? (
							<VolumeX size={11} color="#f87171" />
						) : (
							<Volume2 size={11} color="#38bdf8" />
						)
					) : (
						<Sun size={11} color="#fbbf24" />
					)}

					{/* Slim Progress Bar */}
					<div
						style={{
							width: "48px",
							height: "3px",
							backgroundColor: "rgba(255, 255, 255, 0.18)",
							borderRadius: "2px",
							overflow: "hidden"
						}}
					>
						<div
							style={{
								width: `${hud.isMuted ? 0 : Math.min(100, Math.max(0, hud.value))}%`,
								height: "100%",
								backgroundColor:
									hud.type === "volume" ? (hud.isMuted ? "#f87171" : "#38bdf8") : "#fbbf24",
								borderRadius: "2px",
								transition: "width 0.15s ease"
							}}
						/>
					</div>

					<span
						style={{ fontSize: "9px", fontFamily: "monospace", color: "#f8fafc", opacity: 0.9 }}
					>
						{hud.isMuted ? "Mute" : `${hud.value}%`}
					</span>
				</div>
			)}
		</>
	);
}
