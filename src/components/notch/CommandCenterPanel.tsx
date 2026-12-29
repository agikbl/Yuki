import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Sparkles, Sun } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { VolumeLowIcon } from "../../icons";
import {
	WifiIcon,
	BluetoothIcon,
	SettingsIcon,
	MoonIcon,
	BellIcon,
	BrightnessLowIcon,
	ReloadIcon,
	TrayIcon,
	BatterySaverIcon
} from "./icons";
import type { NotchPanel, WifiStatus, YukiMode } from "./types";
import { NotificationInbox } from "./NotificationInbox";

// The notch's command center: connectivity pills, quick actions, sliders.
// Extracted from App.tsx; every prop is named after the value it replaces so the
// markup is unchanged and the compiler catches anything left behind.
interface CommandCenterPanelProps {
	isOpen: boolean;
	yukiMode: YukiMode;
	setIsOpen: React.Dispatch<React.SetStateAction<boolean>>;
	setYukiMode: (mode: YukiMode) => void;
	wifiEnabled: boolean;
	wifiConnected: boolean;
	wifiStatus: WifiStatus | null;
	toggleWifi: () => void;
	handleWifiRightClick: (e: React.MouseEvent) => void;
	bluetoothEnabled: boolean;
	btConnectedNames: string[];
	toggleBluetooth: () => void;
	handleBluetoothRightClick: (e: React.MouseEvent) => void;
	batterySaverEnabled: boolean;
	openBatterySaverSettings: () => void;
	displayVolume: number;
	handleVolumeChange: (newVol: number) => void;
	currentBrightness: number;
	handleBrightnessChange: (newVal: number) => void;
	openNotch: (view: NotchPanel | "music" | "shelf" | "lyrics") => void;
	openSettingsWindow: () => void;
	openSystemTray: (e: React.MouseEvent) => void;
}

export function CommandCenterPanel({
	isOpen,
	yukiMode,
	setIsOpen,
	setYukiMode,
	wifiEnabled,
	wifiConnected,
	wifiStatus,
	toggleWifi,
	handleWifiRightClick,
	bluetoothEnabled,
	btConnectedNames,
	toggleBluetooth,
	handleBluetoothRightClick,
	batterySaverEnabled,
	openBatterySaverSettings,
	displayVolume,
	handleVolumeChange,
	currentBrightness,
	handleBrightnessChange,
	openNotch,
	openSettingsWindow,
	openSystemTray
}: CommandCenterPanelProps) {
	return (
		<AnimatePresence initial={false}>
			{isOpen && yukiMode === "command-center" && (
				<motion.div
					key="command-center-panel"
					className="command-center-content-minimal"
					onClick={(e) => e.stopPropagation()}
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0, filter: "blur(4px)", transition: { duration: 0.08 } }}
					transition={{ type: "spring", stiffness: 400, damping: 30 }}
				>
					<div className="cc-stage-heading">Control Stage</div>
					<div className="cc-pills-grid">
						{/* Wi-Fi Pill */}
						<div
							className={`cc-pill-tile ${wifiEnabled ? "active" : ""}`}
							onClick={(e) => {
								e.stopPropagation();
								toggleWifi();
							}}
							onContextMenu={handleWifiRightClick}
							title="Left-click to toggle, Right-click for networks"
						>
							<div className="cc-pill-icon-wrapper">
								<WifiIcon enabled={wifiEnabled} connected={wifiConnected} />
							</div>
							<div className="cc-pill-info">
								<span className="cc-pill-title">Wi-Fi</span>
								<span className="cc-pill-status">
									{wifiStatus === null
										? "…"
										: !wifiEnabled
											? "Off"
											: wifiConnected
												? (wifiStatus?.ssid ?? "Connected")
												: "Not connected"}
								</span>
							</div>
							<button
								className="cc-pill-more"
								aria-label="Wi-Fi networks"
								title="Wi-Fi networks"
								onClick={(e) => {
									e.stopPropagation();
									setYukiMode("wifi");
								}}
							>
								<ChevronRight />
							</button>
						</div>

						{/* Bluetooth Pill */}
						<div
							className={`cc-pill-tile ${bluetoothEnabled ? "active" : ""}`}
							onClick={(e) => {
								e.stopPropagation();
								toggleBluetooth();
							}}
							onContextMenu={handleBluetoothRightClick}
							title="Left-click to toggle, Right-click for devices"
						>
							<div className="cc-pill-icon-wrapper">
								<BluetoothIcon />
							</div>
							<div className="cc-pill-info">
								<span className="cc-pill-title">Bluetooth</span>
								<span className="cc-pill-status">
									{!bluetoothEnabled
										? "Off"
										: btConnectedNames.length === 1
											? btConnectedNames[0]
											: btConnectedNames.length > 1
												? `${btConnectedNames.length} connected`
												: "On"}
								</span>
							</div>
							<button
								className="cc-pill-more"
								aria-label="Bluetooth devices"
								title="Bluetooth devices"
								onClick={(e) => {
									e.stopPropagation();
									setYukiMode("bluetooth");
								}}
							>
								<ChevronRight />
							</button>
						</div>
						<button
							type="button"
							className="cc-pill-tile cc-stage-focus"
							aria-label="Open Windows Quick Settings to change Focus"
							onClick={(e) => {
								e.stopPropagation();
								void invoke("open_quick_settings");
							}}
							title="Open Windows Quick Settings to change Focus"
						>
							<MoonIcon />
							<span className="cc-pill-info"><span className="cc-pill-title">Focus</span><span className="cc-pill-status">Windows</span></span>
						</button>
					</div>
					<div className="cc-circular-actions-row">
						<button
							className={`cc-circular-btn ${batterySaverEnabled ? "active" : ""}`}
							onClick={(e) => {
								e.stopPropagation();
								openBatterySaverSettings();
							}}
							title={`Energy Saver: ${batterySaverEnabled ? "On" : "Off"} — Click to open Settings`}
						>
							<BatterySaverIcon />
						</button>
						<button
							className="cc-circular-btn"
							onClick={(e) => {
								e.stopPropagation();
								setYukiMode("pet");
								setIsOpen(false);
							}}
							title="Resting Mascot Eyes (Yuki)"
						>
							<Sparkles size={16} />
						</button>
						<button
							className="cc-circular-btn"
							onClick={(e) => {
								e.stopPropagation();
								openSystemTray(e);
							}}
							title="System Tray"
						>
							<TrayIcon />
						</button>
						<button
							className="cc-circular-btn"
							onClick={(e) => {
								e.stopPropagation();
								invoke("open_notification_center");
							}}
							title="Notification Center"
						>
							<BellIcon />
						</button>
						<button
							className="cc-circular-btn"
							onClick={(e) => {
								e.stopPropagation();
								openSettingsWindow();
							}}
							title="Yuki Settings"
						>
							<SettingsIcon />
						</button>
						<button
							className="cc-circular-btn"
							onClick={(e) => {
								e.stopPropagation();
								invoke("restart_yuki");
							}}
							title="Restart Yuki"
						>
							<ReloadIcon />
						</button>
						<button
							type="button"
							className="cc-circular-btn cc-ocr-btn"
							title="Screen Region OCR (Alt+Shift+O)"
							onClick={() => void invoke("show_ocr_overlay").catch(() => {})}
						>
							<Sparkles size={14} /> OCR
						</button>
					</div>
					<NotificationInbox />

					{/* Quick Access Notch Navigation Row (Todo, Tracker, Calendar, Water, Doc Tools) */}
					<div className="cc-notch-nav-grid">
						<button
							type="button"
							className="cc-notch-nav-card"
							onClick={(e) => {
								e.stopPropagation();
								setYukiMode("todo");
							}}
							title="To-Do List"
						>
							<svg width="24" height="24" viewBox="0 0 32 32" fill="none">
								<rect
									x="6"
									y="5"
									width="20"
									height="23"
									rx="3"
									stroke="currentColor"
									strokeWidth="1.75"
								/>
								<path
									d="M11 5V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1"
									stroke="currentColor"
									strokeWidth="1.75"
								/>
								<path
									d="M10 11h2M14 11h7"
									stroke="currentColor"
									strokeWidth="1.5"
									strokeLinecap="round"
								/>
								<path
									d="m9.5 16 1.5 1.5 3-3"
									stroke="currentColor"
									strokeWidth="1.5"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
								<path d="M16 16h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
								<path
									d="m9.5 21 1.5 1.5 3-3"
									stroke="currentColor"
									strokeWidth="1.5"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
								<path d="M16 21h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
								<path
									d="M21 15l4.5-4.5a1.4 1.4 0 0 1 2 2L23 17l-3.5 1 .5-3z"
									stroke="currentColor"
									strokeWidth="1.5"
									fill="none"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
							</svg>
							<span>To-Do</span>
						</button>
						<button
							type="button"
							className="cc-notch-nav-card"
							onClick={(e) => {
								e.stopPropagation();
								setYukiMode("tracker");
							}}
							title="Tugas & Deadline Kuliah"
						>
							<svg width="24" height="24" viewBox="0 0 24 24" fill="none">
								<path
									d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"
									stroke="currentColor"
									strokeWidth="1.75"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
								<rect
									x="9"
									y="3"
									width="6"
									height="4"
									rx="1.5"
									stroke="currentColor"
									strokeWidth="1.75"
								/>
								<path
									d="M9 12h6M9 16h4"
									stroke="currentColor"
									strokeWidth="1.5"
									strokeLinecap="round"
								/>
								<circle cx="17.5" cy="16.5" r="2.5" fill="#00E5FF" />
							</svg>
							<span>Tugas</span>
						</button>
						<button
							type="button"
							className="cc-notch-nav-card"
							onClick={(e) => {
								e.stopPropagation();
								setYukiMode("calendar");
							}}
							title="Calendar & Timer"
						>
							<svg width="24" height="24" viewBox="0 0 32 32" fill="none">
								<path
									d="M9 3v4M13 3v4M17 3v4M21 3v4"
									stroke="currentColor"
									strokeWidth="1.75"
									strokeLinecap="round"
								/>
								<path
									d="M6 7h18a2 2 0 0 1 2 2v8M6 7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h11"
									stroke="currentColor"
									strokeWidth="1.75"
									strokeLinecap="round"
								/>
								<path d="M4 11h22" stroke="currentColor" strokeWidth="1.5" />
								<path
									d="M9 17l2 2 4-4"
									stroke="currentColor"
									strokeWidth="1.5"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
								<circle
									cx="23"
									cy="23"
									r="6"
									stroke="currentColor"
									strokeWidth="1.75"
									fill="var(--yuki-bg-expanded, #121214)"
								/>
								<path
									d="M23 20v3l2 1.5"
									stroke="currentColor"
									strokeWidth="1.5"
									strokeLinecap="round"
								/>
							</svg>
							<span>Kal</span>
						</button>
						<button
							type="button"
							className="cc-notch-nav-card"
							onClick={(e) => {
								e.stopPropagation();
								setYukiMode("water");
							}}
							title="Water Reminder"
						>
							<svg width="24" height="24" viewBox="0 0 32 32" fill="none">
								<g transform="rotate(-25 15 15)">
									<rect
										x="11"
										y="6"
										width="8"
										height="15"
										rx="3"
										stroke="currentColor"
										strokeWidth="1.75"
									/>
									<path d="M13 6V4h4v2" stroke="currentColor" strokeWidth="1.5" />
									<path
										d="M11 14h8"
										stroke="currentColor"
										strokeWidth="1.25"
										strokeDasharray="1.5 1.5"
									/>
								</g>
								<path
									d="M22 7c0 1.5-1 2.5-1.5 2.5s-1.5-1-1.5-2.5C19 5.5 20.5 4 20.5 4S22 5.5 22 7z"
									stroke="currentColor"
									strokeWidth="1.2"
									fill="none"
								/>
								<path
									d="M8 12c0 1-0.7 1.8-1 1.8S6 13 6 12C6 11 7 10 7 10S8 11 8 12z"
									stroke="currentColor"
									strokeWidth="1"
									fill="none"
								/>
								<circle
									cx="23"
									cy="23"
									r="6"
									stroke="currentColor"
									strokeWidth="1.75"
									fill="var(--yuki-bg-expanded, #121214)"
								/>
								<path
									d="M23 20v3l2 1.5"
									stroke="currentColor"
									strokeWidth="1.5"
									strokeLinecap="round"
								/>
							</svg>
							<span>Minum</span>
						</button>
						<button
							type="button"
							className="cc-notch-nav-card"
							onClick={(e) => {
								e.stopPropagation();
								openNotch("converter");
							}}
							title="Doc Tools (Convert & Compress)"
						>
							<svg width="24" height="24" viewBox="0 0 32 32" fill="none">
								<path
									d="M8 8V5a2 2 0 0 1 2-2h9l5 5v10a2 2 0 0 1-2 2h-2"
									stroke="currentColor"
									strokeWidth="1.5"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
								<rect
									x="5"
									y="8"
									width="14"
									height="18"
									rx="2"
									stroke="currentColor"
									strokeWidth="1.75"
									fill="var(--yuki-bg-expanded, #121214)"
								/>
								<path
									d="M8 13h8M8 17h5"
									stroke="currentColor"
									strokeWidth="1.5"
									strokeLinecap="round"
								/>
								<circle
									cx="23"
									cy="23"
									r="6"
									stroke="currentColor"
									strokeWidth="1.75"
									fill="var(--yuki-bg-expanded, #121214)"
								/>
								<path
									d="M23 19.5a3.5 3.5 0 1 1-3 1.7"
									stroke="currentColor"
									strokeWidth="1.3"
									strokeLinecap="round"
								/>
								<path
									d="M20 18v3.2h3.2"
									stroke="currentColor"
									strokeWidth="1.3"
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
							</svg>
							<span>Docs</span>
						</button>
						<button
							type="button"
							className="cc-notch-nav-card"
							onClick={(e) => {
								e.stopPropagation();
								openNotch("prayer");
							}}
							title="Jadwal Shalat & Langit Dinamis"
						>
							<Sun size={20} strokeWidth={1.8} color="#fbbf24" />
							<span>Shalat</span>
						</button>
					</div>

					{/* Classic Sliders Area */}
					<div className="cc-classic-sliders-area">
						{/* Volume Slider */}
						<div className="cc-classic-slider-row">
							<div className="cc-classic-slider-label">
								<VolumeLowIcon style={{ opacity: 0.5 }} />
								<span>Volume</span>
							</div>
							<div className="cc-classic-slider-track">
								<input
									aria-label="Volume"
									type="range"
									min="0"
									max="1"
									step="0.01"
									value={displayVolume}
									onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
									onPointerDown={(e) => e.stopPropagation()}
									onClick={(e) => e.stopPropagation()}
									className="cc-classic-input"
								/>
								<div className="cc-classic-fill" style={{ height: `${displayVolume * 100}%` }} />
							</div>
							<span className="cc-classic-percentage">{Math.round(displayVolume * 100)}%</span>
						</div>

						{/* Brightness Slider */}
						<div className="cc-classic-slider-row">
							<div className="cc-classic-slider-label">
								<BrightnessLowIcon />
								<span>Brightness</span>
							</div>
							<div className="cc-classic-slider-track">
								<input
									aria-label="Brightness"
									type="range"
									min="0"
									max="100"
									step="1"
									value={currentBrightness}
									onChange={(e) => handleBrightnessChange(parseInt(e.target.value))}
									onPointerDown={(e) => e.stopPropagation()}
									onClick={(e) => e.stopPropagation()}
									className="cc-classic-input"
								/>
								<div className="cc-classic-fill" style={{ height: `${currentBrightness}%` }} />
							</div>
							<span className="cc-classic-percentage">{currentBrightness}%</span>
						</div>
					</div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
