import React, { useState, useEffect } from "react";

const STORAGE_KEY_DATE = "yuki_water_date";
const STORAGE_KEY_ML = "yuki_water_ml";
const STORAGE_KEY_INTERVAL = "yuki_water_interval";
const STORAGE_KEY_ENABLED = "yuki_water_enabled";
const STORAGE_KEY_LAST_REMIND = "yuki_water_last_remind";
const STORAGE_KEY_HISTORY = "yuki_water_history_7d";

// Backwards compatibility with nusa keys
const OLD_STORAGE_KEY_DATE = "nusa_water_date";
const OLD_STORAGE_KEY_ML = "nusa_water_ml";
const OLD_STORAGE_KEY_INTERVAL = "nusa_water_interval";
const OLD_STORAGE_KEY_ENABLED = "nusa_water_enabled";

const DAILY_GOAL_ML = 2000; // 2 Liters daily goal
const DEFAULT_INCREMENT_ML = 500; // 500 ml

export interface WaterDayLog {
	date: string;
	ml: number;
}

const getTodayString = () => new Date().toISOString().slice(0, 10);

export const getWaterHistory = (): WaterDayLog[] => {
	try {
		const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
};

export const getWaterData = () => {
	const savedDate =
		localStorage.getItem(STORAGE_KEY_DATE) || localStorage.getItem(OLD_STORAGE_KEY_DATE);
	const today = getTodayString();
	let ml = 0;
	if (savedDate !== today) {
		if (savedDate) {
			const prevRaw =
				localStorage.getItem(STORAGE_KEY_ML) || localStorage.getItem(OLD_STORAGE_KEY_ML);
			const prevMl = prevRaw ? parseInt(prevRaw, 10) : 0;
			if (prevMl > 0) {
				let history = getWaterHistory();
				history = history.filter((h) => h.date !== savedDate);
				history.push({ date: savedDate, ml: prevMl });
				if (history.length > 7) {
					history = history.slice(-7);
				}
				localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(history));
			}
		}
		// New day fresh start (00:00 midnight reset)
		ml = 0;
		localStorage.setItem(STORAGE_KEY_DATE, today);
		localStorage.setItem(STORAGE_KEY_ML, "0");
	} else {
		const raw = localStorage.getItem(STORAGE_KEY_ML) || localStorage.getItem(OLD_STORAGE_KEY_ML);
		if (raw) ml = parseInt(raw, 10);
	}
	const interval = parseInt(
		localStorage.getItem(STORAGE_KEY_INTERVAL) ||
			localStorage.getItem(OLD_STORAGE_KEY_INTERVAL) ||
			"60",
		10
	);
	const enabled =
		(localStorage.getItem(STORAGE_KEY_ENABLED) ?? localStorage.getItem(OLD_STORAGE_KEY_ENABLED)) !==
		"false";
	return { ml, interval, enabled };
};

export const checkWaterMidnightReset = () => {
	const savedDate = localStorage.getItem(STORAGE_KEY_DATE);
	const today = getTodayString();
	if (savedDate && savedDate !== today) {
		const data = getWaterData();
		window.dispatchEvent(new CustomEvent("yuki-water-updated", { detail: { ml: data.ml } }));
	}
};

export const saveWaterData = (ml: number) => {
	localStorage.setItem(STORAGE_KEY_DATE, getTodayString());
	localStorage.setItem(STORAGE_KEY_ML, String(ml));
	localStorage.setItem(STORAGE_KEY_LAST_REMIND, String(Date.now()));
	window.dispatchEvent(new CustomEvent("yuki-water-updated", { detail: { ml } }));
	window.dispatchEvent(new CustomEvent("nusa-water-updated", { detail: { ml } }));
};

/* ===== Mini Circular Progress Ring for the Main Notch Top Bar ===== */
interface MiniRingProps {
	size?: number;
	onClick?: (e: React.MouseEvent) => void;
}

export const WaterRingWidget: React.FC<MiniRingProps> = ({ size = 24, onClick }) => {
	const [currentMl, setCurrentMl] = useState<number>(() => getWaterData().ml);

	useEffect(() => {
		const handler = (e: any) => {
			if (e.detail?.ml !== undefined) {
				setCurrentMl(e.detail.ml);
			}
		};
		window.addEventListener("yuki-water-updated", handler);
		window.addEventListener("nusa-water-updated", handler);
		return () => {
			window.removeEventListener("yuki-water-updated", handler);
			window.removeEventListener("nusa-water-updated", handler);
		};
	}, []);

	const percent = Math.min(100, Math.max(0, Math.round((currentMl / DAILY_GOAL_ML) * 100)));
	const strokeWidth = 2.8;
	const radius = (size - strokeWidth) / 2;
	const circumference = 2 * Math.PI * radius;
	const offset = circumference - (percent / 100) * circumference;
	const isGoalReached = percent >= 100;

	return (
		<div
			className="nusa-mini-water-widget"
			onClick={onClick}
			title={`Target Air: ${currentMl} / ${DAILY_GOAL_ML} ml (${percent}%) - Klik untuk buka Water Reminder`}
			style={{
				width: size,
				height: size,
				position: "relative",
				cursor: "pointer",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				flexShrink: 0
			}}
		>
			<svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
				{/* Background Track */}
				<circle
					cx={size / 2}
					cy={size / 2}
					r={radius}
					fill="none"
					stroke="var(--water-track-color, rgba(128, 128, 128, 0.25))"
					strokeWidth={strokeWidth}
				/>
				{/* Animated Progress Stroke */}
				<circle
					cx={size / 2}
					cy={size / 2}
					r={radius}
					fill="none"
					stroke={isGoalReached ? "#34d399" : "#38bdf8"}
					strokeWidth={strokeWidth}
					strokeDasharray={circumference}
					strokeDashoffset={offset}
					strokeLinecap="round"
					style={{
						transition: "stroke-dashoffset 0.5s ease, stroke 0.3s ease",
						filter: isGoalReached
							? "drop-shadow(0 0 3px rgba(52, 211, 153, 0.6))"
							: "drop-shadow(0 0 3px rgba(56, 189, 248, 0.6))"
					}}
				/>
			</svg>
			{/* Center Droplet Icon */}
			<div
				style={{
					position: "absolute",
					inset: 0,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					color: isGoalReached ? "#34d399" : "#38bdf8"
				}}
			>
				<svg viewBox="0 0 24 24" width={size * 0.52} height={size * 0.52} fill="currentColor">
					<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
				</svg>
			</div>
		</div>
	);
};

/* ===== Full Water Reminder Panel Matching Pak Agik's Reference Design ===== */
interface Props {
	onClose?: () => void;
}

export const WaterReminder: React.FC<Props> = ({ onClose }) => {
	const [data, setData] = useState(getWaterData);
	const [customMlInput, setCustomMlInput] = useState<string>("");

	const percent = Math.min(100, Math.max(0, Math.round((data.ml / DAILY_GOAL_ML) * 100)));
	const isGoalReached = percent >= 100;
	const liters = (data.ml / 1000).toFixed(1);
	const remainingMl = Math.max(0, DAILY_GOAL_ML - data.ml);

	const addDrink = (amount: number = DEFAULT_INCREMENT_ML) => {
		const next = Math.max(0, data.ml + amount);
		setData((prev) => ({ ...prev, ml: next }));
		saveWaterData(next);
	};

	const handleCustomAdd = () => {
		const val = parseInt(customMlInput, 10);
		if (!isNaN(val) && val > 0) {
			addDrink(val);
			setCustomMlInput("");
		}
	};

	const resetToday = () => {
		setData((prev) => ({ ...prev, ml: 0 }));
		saveWaterData(0);
	};

	const changeInterval = (mins: number) => {
		setData((prev) => ({ ...prev, interval: mins }));
		localStorage.setItem(STORAGE_KEY_INTERVAL, String(mins));
		localStorage.setItem(OLD_STORAGE_KEY_INTERVAL, String(mins));
	};

	const toggleReminder = () => {
		const next = !data.enabled;
		setData((prev) => ({ ...prev, enabled: next }));
		localStorage.setItem(STORAGE_KEY_ENABLED, String(next));
		localStorage.setItem(OLD_STORAGE_KEY_ENABLED, String(next));
		if (next) {
			localStorage.setItem(STORAGE_KEY_LAST_REMIND, String(Date.now()));
		}
	};

	return (
		<div className="nusa-water-container yuki-hydration" onClick={(e) => e.stopPropagation()}>
			{/* Header: Target Air 2.0 Liter + Interval selector + Toggle */}
			<div className="nusa-water-header">
				<div className="nusa-water-title">
					Pengingat minum <small>Target harian · 2,0 L</small>
				</div>

				<div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
					{/* Interval setting dropdown pill */}
					<select
						className="nusa-water-select"
						value={data.interval}
						onChange={(e) => changeInterval(parseInt(e.target.value, 10))}
						title="Interval Pengingat Minum"
					>
						<option value={30}>Tiap 30 Menit</option>
						<option value={45}>Tiap 45 Menit</option>
						<option value={60}>Tiap 1 Jam</option>
						<option value={90}>Tiap 1.5 Jam</option>
						<option value={120}>Tiap 2 Jam</option>
					</select>

					{/* iOS-Style Toggle Pill */}
					<button
						type="button"
						role="switch"
						aria-label="Pengingat minum"
						aria-checked={data.enabled}
						className={`nusa-water-toggle ${data.enabled ? "active" : ""}`}
						onClick={toggleReminder}
						title={data.enabled ? "Pengingat Aktif" : "Pengingat Nonaktif"}
					>
						<div className="nusa-toggle-knob" />
					</button>
				</div>
			</div>

			<div className="nusa-water-body">
				<div
					className="yuki-hydration-vessel"
					role="progressbar"
					aria-label="Target minum harian"
					aria-valuenow={percent}
				>
					<div className="yuki-hydration-vessel-inner">
						<div className="yuki-hydration-liquid" style={{ height: `${percent}%` }} />
					</div>
				</div>

				{/* Right Side: Hydration Details & Drink Buttons */}
				<div className="nusa-water-actions-wrap">
					<div className="yuki-hydration-total">
						<strong>{liters.replace(".", ",")} L</strong>
						<span>dari 2,0 L · {percent}%</span>
					</div>
					<div className="nusa-water-status-line">
						{isGoalReached ? (
							<span style={{ color: "#34d399", fontWeight: 700 }}>
								Target 2L Hari Ini Tercapai! 🎉
							</span>
						) : (
							<span>
								Kurang <b style={{ color: "#38bdf8" }}>{remainingMl} ml</b> lagi
							</span>
						)}
					</div>

					{/* Quick amounts */}
					<div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "8px" }}>
						<button
							type="button"
							className="nusa-drink-sub-btn"
							onClick={() => addDrink(DEFAULT_INCREMENT_ML)}
							title="Minum 500 ml"
						>
							<svg viewBox="0 0 24 24" width="14" height="14" fill="#ffffff">
								<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
							</svg>
							<span>+500 ml</span>
						</button>

						<button
							type="button"
							className="nusa-drink-main-btn"
							onClick={() => addDrink(250)}
							title="Minum 250 ml"
						>
							+250 ml
						</button>
					</div>

					{/* Action Row 2: +ml input on left, Reset & Tutup on right */}
					<div className="nusa-water-action-row-2">
						<input
							type="number"
							placeholder="+ml"
							value={customMlInput}
							onChange={(e) => setCustomMlInput(e.target.value)}
							onKeyDown={(e) => e.key === "Enter" && handleCustomAdd()}
							className="nusa-water-custom-input"
							title="Ketik jumlah ml lalu tekan Enter"
						/>

						<div className="nusa-water-utility-group">
							<button
								type="button"
								className="nusa-drink-utility-btn"
								onClick={resetToday}
								title="Reset hitungan hari ini ke 0"
							>
								Reset
							</button>

							{onClose && (
								<button type="button" className="nusa-drink-utility-btn" onClick={onClose}>
									Tutup
								</button>
							)}
						</div>
					</div>
				</div>
			</div>

			{/* 7-Day History Mini Indicator */}
			{(() => {
				const history = getWaterHistory();
				if (history.length === 0) return null;
				return (
					<div
						style={{
							marginTop: "12px",
							paddingTop: "10px",
							borderTop: "1px solid rgba(255, 255, 255, 0.08)",
							display: "flex",
							flexDirection: "column",
							gap: "6px"
						}}
					>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								fontSize: "11px",
								color: "rgba(255, 255, 255, 0.5)"
							}}
						>
							<span>Riwayat 7 Hari Terakhir</span>
							<span>Target: 2.0L/hari</span>
						</div>
						<div style={{ display: "flex", gap: "6px", alignItems: "flex-end", height: "32px" }}>
							{history.map((item, idx) => {
								const ratio = Math.min(1, item.ml / DAILY_GOAL_ML);
								const dayLabel = item.date.slice(-5); // MM-DD
								const reached = item.ml >= DAILY_GOAL_ML;
								return (
									<div
										key={idx}
										title={`${item.date}: ${item.ml} ml (${Math.round((item.ml / DAILY_GOAL_ML) * 100)}%)`}
										style={{
											flex: 1,
											display: "flex",
											flexDirection: "column",
											alignItems: "center",
											gap: "2px"
										}}
									>
										<div
											style={{
												width: "100%",
												height: `${Math.max(4, ratio * 24)}px`,
												backgroundColor: reached ? "#34d399" : "#38bdf8",
												borderRadius: "3px",
												opacity: 0.85,
												transition: "height 0.3s ease"
											}}
										/>
										<span style={{ fontSize: "9px", color: "rgba(255, 255, 255, 0.4)" }}>
											{dayLabel}
										</span>
									</div>
								);
							})}
						</div>
					</div>
				);
			})()}
		</div>
	);
};

/* ===== Break-Synced Water Reminder Card (Prompted on Focus Finish) ===== */
export const WaterBreakCard: React.FC<{ onDismiss?: () => void }> = ({ onDismiss }) => {
	const [data, setData] = useState(getWaterData);
	const [justDrank, setJustDrank] = useState(false);

	const handleAddCup = (amount = 250) => {
		const next = data.ml + amount;
		setData((prev) => ({ ...prev, ml: next }));
		saveWaterData(next);
		setJustDrank(true);
		setTimeout(() => {
			if (onDismiss) onDismiss();
		}, 1000);
	};

	return (
		<div
			className="yuki-water-break-card"
			style={{
				padding: "12px 14px",
				borderRadius: "14px",
				background: "rgba(15, 23, 42, 0.95)",
				border: "1px solid rgba(56, 189, 248, 0.3)",
				boxShadow: "0 8px 24px rgba(0, 0, 0, 0.4)",
				display: "flex",
				flexDirection: "column",
				gap: "10px",
				color: "#f8fafc"
			}}
		>
			<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
				<div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
					<div
						style={{
							width: "28px",
							height: "28px",
							borderRadius: "50%",
							backgroundColor: "rgba(56, 189, 248, 0.2)",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							color: "#38bdf8"
						}}
					>
						<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
							<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
						</svg>
					</div>
					<div>
						<div style={{ fontSize: "13px", fontWeight: 600 }}>Waktunya Istirahat & Minum Air</div>
						<div style={{ fontSize: "11px", color: "rgba(255, 255, 255, 0.6)" }}>
							Sesi fokus selesai. Tetap terhidrasi ({data.ml} / {DAILY_GOAL_ML} ml).
						</div>
					</div>
				</div>
			</div>

			<div style={{ display: "flex", gap: "8px" }}>
				<button
					type="button"
					onClick={() => handleAddCup(250)}
					style={{
						flex: 1,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						gap: "6px",
						padding: "8px 12px",
						borderRadius: "8px",
						backgroundColor: justDrank ? "#10b981" : "#0284c7",
						color: "#ffffff",
						fontWeight: 600,
						fontSize: "12px",
						border: "none",
						cursor: "pointer",
						transition: "background 0.2s ease"
					}}
				>
					{justDrank ? "Segar! 💧" : "+250 ml (1 Gelas)"}
				</button>
				{onDismiss && (
					<button
						type="button"
						onClick={onDismiss}
						style={{
							padding: "8px 12px",
							borderRadius: "8px",
							backgroundColor: "rgba(255, 255, 255, 0.1)",
							color: "rgba(255, 255, 255, 0.8)",
							fontSize: "12px",
							border: "none",
							cursor: "pointer"
						}}
					>
						Nanti
					</button>
				)}
			</div>
		</div>
	);
};
