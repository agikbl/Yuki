import React, { useEffect, useState, useMemo } from "react";
import {
	calculatePrayerTimes,
	calculateSkyState,
	getPrayerConfigFromStorage,
	PrayerSchedule,
	SkyState
} from "../services/prayerService";
import "./PrayerSkyBanner.css";

interface PrayerSkyBannerProps {
	compact?: boolean;
	className?: string;
}

export const PrayerSkyBanner: React.FC<PrayerSkyBannerProps> = ({
	compact = false,
	className = ""
}) => {
	const [schedule, setSchedule] = useState<PrayerSchedule>(() => {
		const cfg = getPrayerConfigFromStorage();
		return calculatePrayerTimes(new Date(), cfg);
	});

	const [skyState, setSkyState] = useState<SkyState>(() => {
		const cfg = getPrayerConfigFromStorage();
		return calculateSkyState(new Date(), cfg);
	});

	useEffect(() => {
		const update = () => {
			const now = new Date();
			const cfg = getPrayerConfigFromStorage();
			setSchedule(calculatePrayerTimes(now, cfg));
			setSkyState(calculateSkyState(now, cfg));
		};

		update();
		const interval = setInterval(update, compact ? 30000 : 5000);
		return () => clearInterval(interval);
	}, [compact]);

	// Generate deterministic stars for night phases
	const stars = useMemo(() => {
		const starCount = 36;
		const items = [];
		for (let i = 0; i < starCount; i++) {
			const top = (i * 29) % 85;
			const left = (i * 37) % 96;
			const size = (i % 3) + 1.2;
			const delay = (i % 5) * 0.7;
			const duration = 2.5 + (i % 4) * 0.8;
			items.push({ top, left, size, delay, duration });
		}
		return items;
	}, []);

	const timelineItems = useMemo(() => {
		return [
			{ key: "imsak", label: "Imsak", time: schedule.imsak },
			{ key: "fajr", label: "Subuh", time: schedule.fajr },
			{ key: "sunrise", label: "Terbit", time: schedule.sunrise },
			{ key: "dhuha", label: "Dhuha", time: schedule.dhuha },
			{ key: "dhuhr", label: "Zuhur", time: schedule.dhuhr },
			{ key: "asr", label: "Ashar", time: schedule.asr },
			{ key: "maghrib", label: "Maghrib", time: schedule.maghrib },
			{ key: "isha", label: "Isya", time: schedule.isha }
		];
	}, [schedule]);

	// The body has to sit ON the dashed arc, not float beside it. The arc is the
	// quadratic Bézier `M 6,58 Q 50,14 94,58`; its control point is the exact
	// horizontal midpoint of the two anchors, so x is linear in t (x = 6 + 88t)
	// and the y that lands on the curve is 58 - 88t + 88t². Deriving both from one
	// t keeps the sun/moon glued to the arc at every hour — the old code fed a
	// separate parabola into `top`, which inverted the vertical motion.
	const isNight = skyState.phase === "qiyam" || skyState.phase === "isya";
	const celestialX = Math.max(6, Math.min(94, (isNight ? skyState.moonX : skyState.sunX) * 100));
	const arcT = (celestialX - 6) / 88;
	const celestialY = 58 - 88 * arcT + 88 * arcT * arcT;

	const countdownText = useMemo(() => {
		const mins = schedule.nextPrayer.minutesRemaining;
		if (mins <= 0) return "Waktu Shalat Masuk";
		if (mins < 60) return `${mins}m lagi`;
		const h = Math.floor(mins / 60);
		const m = mins % 60;
		return `${h}j ${m}m lagi`;
	}, [schedule]);

	return (
		<div
			className={`prayer-sky-banner prayer-sky-phase-${skyState.phase} ${
				compact ? "compact" : ""
			} ${className}`}
		>
			{/* Background Stars (Visible in Night & Twilight) */}
			{(skyState.phase === "qiyam" || skyState.phase === "isya" || skyState.phase === "subuh") && (
				<div className="prayer-sky-stars">
					{stars.map((s, idx) => (
						<div
							key={idx}
							className="prayer-sky-star"
							style={{
								top: `${s.top}%`,
								left: `${s.left}%`,
								width: `${s.size}px`,
								height: `${s.size}px`,
								animationDelay: `${s.delay}s`,
								animationDuration: `${s.duration}s`,
								opacity: skyState.phase === "subuh" ? 0.35 : 0.8
							}}
						/>
					))}
				</div>
			)}

			{/* SVG Celestial Trajectory Arc - Elevated and prominent */}
			<svg className="prayer-sky-arc-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
				<path
					d="M 6,58 Q 50,14 94,58"
					fill="none"
					stroke="rgba(255, 255, 255, 0.35)"
					strokeWidth="1.2"
					strokeDasharray="2.5, 2.5"
				/>
			</svg>

			{/* Celestial Body: Sun or Moon */}
			{isNight ? (
				<div
					className="prayer-sky-moon"
					style={{
						left: `${celestialX}%`,
						top: `${celestialY}%`
					}}
					title={`Fase Bulan: ${Math.round(skyState.moonFraction * 100)}%`}
				>
					{/* Procedural Moon Crescent Graphic */}
					<div
						className="prayer-sky-moon-shadow"
						style={{
							transform: `scaleX(${Math.max(0.1, 1 - skyState.moonFraction * 1.8)})`
						}}
					/>
				</div>
			) : (
				<div
					className="prayer-sky-sun"
					style={{
						left: `${celestialX}%`,
						top: `${celestialY}%`
					}}
					title={`Ketinggian Matahari: ${skyState.altitudeDegrees.toFixed(1)}°`}
				/>
			)}

			{/* Top Header Information */}
			<div className="prayer-sky-header">
				<div className="prayer-sky-title-area">
					<span className="prayer-sky-city">{schedule.cityName}</span>
					<span className="prayer-sky-phase-label">{skyState.phaseDescription}</span>
				</div>
				<div className="prayer-sky-next-badge">
					<span className="prayer-sky-next-name">{schedule.nextPrayer.name}</span>
					<span className="prayer-sky-countdown">{countdownText}</span>
				</div>
			</div>

			{/* Minimalist Horizon Line */}
			<div className="prayer-sky-horizon" />

			{/* Horizontal Prayer Time Chips */}
			{!compact && (
				<div className="prayer-sky-timeline">
					{timelineItems.map((item) => {
						const isNext = schedule.nextPrayer.name.toLowerCase() === item.label.toLowerCase();
						return (
							<div key={item.key} className={`prayer-sky-chip ${isNext ? "is-next" : ""}`}>
								<span className="prayer-chip-label">{item.label}</span>
								<span className="prayer-chip-time">{item.time}</span>
							</div>
						);
					})}
				</div>
			)}
		</div>
	);
};
