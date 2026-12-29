import React, { useState, useEffect } from "react";
import { Play, Square, Clock } from "lucide-react";
import {
	focusEngine,
	getActiveFocusSession,
	getPrayerAwareSuggestion,
	PrayerAwareSuggestion,
	ActiveFocusSession
} from "../../services/focusEngine";

interface StartFocusButtonProps {
	taskId: string | number;
	taskTitle: string;
	size?: number;
	style?: React.CSSProperties;
	className?: string;
}

export const StartFocusButton: React.FC<StartFocusButtonProps> = ({
	taskId,
	taskTitle,
	size = 12,
	style,
	className = ""
}) => {
	const [activeSession, setActiveSession] = useState<ActiveFocusSession | null>(
		getActiveFocusSession
	);
	const [suggestion, setSuggestion] = useState<PrayerAwareSuggestion | null>(null);
	const [showPrompt, setShowPrompt] = useState(false);

	useEffect(() => {
		const handler = (e: any) => {
			setActiveSession(e.detail || null);
		};
		window.addEventListener("yuki-focus-session-updated", handler);
		return () => window.removeEventListener("yuki-focus-session-updated", handler);
	}, []);

	const isThisTaskActive =
		activeSession && String(activeSession.taskId) === String(taskId) && activeSession.isRunning;

	const handleClick = (e: React.MouseEvent) => {
		e.stopPropagation();
		if (isThisTaskActive) {
			focusEngine.stopFocus();
			return;
		}

		// Check Prayer-Aware duration recommendation
		const prayerSugg = getPrayerAwareSuggestion(25);
		if (prayerSugg) {
			setSuggestion(prayerSugg);
			setShowPrompt(true);
		} else {
			focusEngine.startFocus(taskId, taskTitle, 25, true);
		}
	};

	const applyDuration = (mins: number, e: React.MouseEvent) => {
		e.stopPropagation();
		setShowPrompt(false);
		focusEngine.startFocus(taskId, taskTitle, mins, true);
	};

	return (
		<div
			style={{ position: "relative", display: "inline-flex", alignItems: "center" }}
			onClick={(e) => e.stopPropagation()}
		>
			<button
				type="button"
				onClick={handleClick}
				className={`yuki-start-focus-btn ${isThisTaskActive ? "is-active" : ""} ${className}`}
				title={isThisTaskActive ? "Hentikan Fokus" : "Mulai Sesi Fokus (Pomodoro)"}
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					width: `${size + 10}px`,
					height: `${size + 10}px`,
					borderRadius: "6px",
					border: "none",
					cursor: "pointer",
					backgroundColor: isThisTaskActive ? "rgba(239, 68, 68, 0.2)" : "rgba(56, 189, 248, 0.15)",
					color: isThisTaskActive ? "#ef4444" : "#38bdf8",
					transition: "all 0.2s ease",
					padding: 0,
					...style
				}}
			>
				{isThisTaskActive ? (
					<Square size={size} fill="currentColor" />
				) : (
					<Play size={size} fill="currentColor" />
				)}
			</button>

			{/* Prayer-Aware Duration Modal/Popover */}
			{showPrompt && suggestion && (
				<div
					style={{
						position: "absolute",
						bottom: "100%",
						left: "50%",
						transform: "translateX(-50%)",
						marginBottom: "8px",
						width: "240px",
						backgroundColor: "rgba(15, 23, 42, 0.98)",
						backdropFilter: "blur(16px)",
						border: "1px solid rgba(56, 189, 248, 0.4)",
						borderRadius: "12px",
						padding: "10px 12px",
						boxShadow: "0 8px 24px rgba(0, 0, 0, 0.6)",
						zIndex: 9999,
						color: "#f8fafc",
						display: "flex",
						flexDirection: "column",
						gap: "8px",
						fontSize: "11px"
					}}
				>
					<div style={{ display: "flex", alignItems: "flex-start", gap: "6px" }}>
						<Clock size={14} color="#38bdf8" style={{ flexShrink: 0, marginTop: "1px" }} />
						<span style={{ lineHeight: 1.35, color: "rgba(255, 255, 255, 0.9)" }}>
							Waktu <b>{suggestion.nextPrayerName}</b> tiba dalam{" "}
							<b>{suggestion.minutesToPrayer}m</b>.
						</span>
					</div>

					<div style={{ fontSize: "10px", color: "rgba(255, 255, 255, 0.6)" }}>
						Rekomendasi: selesaikan fokus 3 menit sebelum adzan.
					</div>

					<div style={{ display: "flex", gap: "6px", marginTop: "2px" }}>
						<button
							type="button"
							onClick={(e) => applyDuration(suggestion.suggestedDurationMins, e)}
							style={{
								flex: 1,
								padding: "5px 6px",
								borderRadius: "6px",
								backgroundColor: "#0284c7",
								color: "#ffffff",
								border: "none",
								fontWeight: 600,
								fontSize: "10px",
								cursor: "pointer"
							}}
						>
							{suggestion.suggestedDurationMins} Menit
						</button>
						<button
							type="button"
							onClick={(e) => applyDuration(25, e)}
							style={{
								padding: "5px 8px",
								borderRadius: "6px",
								backgroundColor: "rgba(255, 255, 255, 0.1)",
								color: "rgba(255, 255, 255, 0.8)",
								border: "none",
								fontSize: "10px",
								cursor: "pointer"
							}}
						>
							Tetap 25m
						</button>
						<button
							type="button"
							onClick={(e) => {
								e.stopPropagation();
								setShowPrompt(false);
							}}
							style={{
								padding: "5px 6px",
								background: "transparent",
								color: "rgba(255, 255, 255, 0.4)",
								border: "none",
								fontSize: "10px",
								cursor: "pointer"
							}}
						>
							Batal
						</button>
					</div>
				</div>
			)}
		</div>
	);
};
