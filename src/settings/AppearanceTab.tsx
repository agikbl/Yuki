import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
	Palette,
	Droplet,
	Contrast,
	Droplets,
	Sun,
	Square,
	Maximize2,
	Eye,
	PanelTop,
	Battery,
	Inbox,
	AlertCircle,
	Languages,
	Music,
	RotateCcw
} from "lucide-react";
import { SettingRow } from "./SettingRow";
import { applyLyricsTextColor, applyMascotEyeColor, applyNotchTextColors } from "../theme";

const PRESET_TEXT_COLORS = ["#FFFFFF", "#F472B6", "#00E5FF", "#32D74B", "#FBBF24", "#FF453A"];

interface TextColorControlProps {
	value?: string;
	defaultValue?: string;
	onChange: (color: string) => void;
}

function TextColorControl({
	value = "",
	defaultValue = "#FFFFFF",
	onChange
}: TextColorControlProps) {
	const [textInput, setTextInput] = useState(value ? value.toUpperCase() : "");

	useEffect(() => {
		setTextInput(value ? value.toUpperCase() : "");
	}, [value]);

	const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const raw = e.target.value;
		setTextInput(raw);
		const trimmed = raw.trim();
		if (trimmed === "" || trimmed.toLowerCase() === "auto") {
			onChange("");
			return;
		}
		let formatted = trimmed;
		if (!formatted.startsWith("#")) {
			formatted = "#" + formatted;
		}
		if (/^#[0-9A-Fa-f]{6}$/.test(formatted)) {
			onChange(formatted);
		}
	};

	const handleTextBlur = () => {
		const trimmed = textInput.trim();
		if (!trimmed || trimmed.toLowerCase() === "auto") {
			setTextInput("");
			onChange("");
			return;
		}
		let formatted = trimmed;
		if (!formatted.startsWith("#")) {
			formatted = "#" + formatted;
		}
		if (/^#[0-9A-Fa-f]{6}$/.test(formatted)) {
			setTextInput(formatted.toUpperCase());
			onChange(formatted);
		} else {
			setTextInput(value ? value.toUpperCase() : "");
		}
	};

	const pickerColor = value && /^#[0-9A-Fa-f]{6}$/.test(value) ? value : defaultValue;

	return (
		<div className="notch-text-color-control">
			<div className="notch-text-color-inputs">
				<input
					type="color"
					value={pickerColor}
					onChange={(e) => {
						const val = e.target.value.toUpperCase();
						setTextInput(val);
						onChange(val);
					}}
					className="color-picker-input"
					title="Pick color"
				/>
				<input
					type="text"
					className="notch-hex-input"
					placeholder="Auto"
					value={textInput}
					onChange={handleTextChange}
					onBlur={handleTextBlur}
					maxLength={7}
					title="Enter hex color (#FFFFFF or Auto)"
				/>
				<button
					type="button"
					className="notch-color-reset-btn"
					onClick={() => {
						setTextInput("");
						onChange("");
					}}
					title="Reset to default (Auto)"
				>
					<RotateCcw size={12} strokeWidth={2} />
					<span>Reset</span>
				</button>
			</div>
			<div className="notch-color-swatches">
				{PRESET_TEXT_COLORS.map((preset) => {
					const isActive = value?.toUpperCase() === preset.toUpperCase();
					return (
						<button
							key={preset}
							type="button"
							className={`notch-color-swatch ${isActive ? "active" : ""}`}
							style={{ backgroundColor: preset }}
							onClick={() => {
								setTextInput(preset);
								onChange(preset);
							}}
							title={preset}
						/>
					);
				})}
			</div>
		</div>
	);
}

interface AppearanceTabProps {
	themeMode: string;
	handleThemeModeChange: (mode: string) => void;
	themeColor: string;
	handleThemeColorChange: (color: string) => void;
	themeOpacity: number;
	handleOpacityChange: (val: number) => void;
	themeSaturation: number;
	handleSaturationChange: (val: number) => void;
	themeBrightness: number;
	handleBrightnessChange: (val: number) => void;
	cornersEnabled: boolean;
	toggleCorners: () => void;
	scale: number;
	handleScaleChange: (val: number) => void;
	mascotEyeColorMode?: string;
	handleMascotEyeColorModeChange?: (mode: string) => void;
	mascotEyeCustomColor?: string;
	handleMascotEyeCustomColorChange?: (color: string) => void;
	notchTextColor?: string;
	handleNotchTextColorChange?: (color: string) => void;
	batteryTextColor?: string;
	handleBatteryTextColorChange?: (color: string) => void;
	shelfTextColor?: string;
	handleShelfTextColorChange?: (color: string) => void;
	urgencyTextColor?: string;
	handleUrgencyTextColorChange?: (color: string) => void;
	lyricsTextColor?: string;
	handleLyricsTextColorChange?: (color: string) => void;
	lyricsRomaji?: boolean;
	toggleLyricsRomaji?: () => void;
}

export function AppearanceTab({
	themeMode,
	handleThemeModeChange,
	themeColor,
	handleThemeColorChange,
	themeOpacity,
	handleOpacityChange,
	themeSaturation,
	handleSaturationChange,
	themeBrightness,
	handleBrightnessChange,
	cornersEnabled,
	toggleCorners,
	scale,
	handleScaleChange,
	mascotEyeColorMode,
	handleMascotEyeColorModeChange,
	mascotEyeCustomColor,
	handleMascotEyeCustomColorChange,
	notchTextColor,
	handleNotchTextColorChange,
	batteryTextColor,
	handleBatteryTextColorChange,
	shelfTextColor,
	handleShelfTextColorChange,
	urgencyTextColor,
	handleUrgencyTextColorChange,
	lyricsTextColor,
	handleLyricsTextColorChange,
	lyricsRomaji,
	toggleLyricsRomaji
}: AppearanceTabProps) {
	const [localEyeColorMode, setLocalEyeColorMode] = useState(
		() => localStorage.getItem("yuki-mascot-eye-color-mode") || "blue"
	);
	const [localEyeCustomColor, setLocalEyeCustomColor] = useState(
		() => localStorage.getItem("yuki-mascot-eye-custom-color") || "#00E5FF"
	);
	const [localNotchTextColor, setLocalNotchTextColor] = useState(
		() => localStorage.getItem("yuki-notch-text-color") || ""
	);
	const [localBatteryTextColor, setLocalBatteryTextColor] = useState(
		() => localStorage.getItem("yuki-battery-text-color") || ""
	);
	const [localShelfTextColor, setLocalShelfTextColor] = useState(
		() => localStorage.getItem("yuki-shelf-text-color") || ""
	);
	const [localUrgencyTextColor, setLocalUrgencyTextColor] = useState(
		() => localStorage.getItem("yuki-urgency-text-color") || ""
	);
	const [localLyricsTextColor, setLocalLyricsTextColor] = useState(
		() => localStorage.getItem("yuki-lyrics-text-color") || ""
	);
	const [localLyricsRomaji, setLocalLyricsRomaji] = useState(
		() => localStorage.getItem("yuki-lyrics-romaji") !== "false"
	);

	const activeEyeColorMode = mascotEyeColorMode ?? localEyeColorMode;
	const activeEyeCustomColor = mascotEyeCustomColor ?? localEyeCustomColor;
	const activeNotchTextColor = notchTextColor ?? localNotchTextColor;
	const activeBatteryTextColor = batteryTextColor ?? localBatteryTextColor;
	const activeShelfTextColor = shelfTextColor ?? localShelfTextColor;
	const activeUrgencyTextColor = urgencyTextColor ?? localUrgencyTextColor;
	const activeLyricsTextColor = lyricsTextColor ?? localLyricsTextColor;
	const activeLyricsRomaji = lyricsRomaji ?? localLyricsRomaji;

	const onEyeColorModeChange = (mode: string) => {
		setLocalEyeColorMode(mode);
		handleMascotEyeColorModeChange?.(mode);
		localStorage.setItem("yuki-mascot-eye-color-mode", mode);
		invoke("save_setting", { key: "yuki-mascot-eye-color-mode", value: mode }).catch(console.error);
		applyMascotEyeColor(mode, activeEyeCustomColor);
	};

	const onEyeCustomColorChange = (color: string) => {
		setLocalEyeCustomColor(color);
		handleMascotEyeCustomColorChange?.(color);
		localStorage.setItem("yuki-mascot-eye-custom-color", color);
		invoke("save_setting", { key: "yuki-mascot-eye-custom-color", value: color }).catch(
			console.error
		);
		applyMascotEyeColor(activeEyeColorMode, color);
	};

	const onNotchTextColorChange = (val: string) => {
		setLocalNotchTextColor(val);
		handleNotchTextColorChange?.(val);
		localStorage.setItem("yuki-notch-text-color", val);
		invoke("save_setting", { key: "yuki-notch-text-color", value: val }).catch(console.error);
		applyNotchTextColors(val, activeBatteryTextColor, activeShelfTextColor, activeUrgencyTextColor);
	};

	const onBatteryTextColorChange = (val: string) => {
		setLocalBatteryTextColor(val);
		handleBatteryTextColorChange?.(val);
		localStorage.setItem("yuki-battery-text-color", val);
		invoke("save_setting", { key: "yuki-battery-text-color", value: val }).catch(console.error);
		applyNotchTextColors(activeNotchTextColor, val, activeShelfTextColor, activeUrgencyTextColor);
	};

	const onShelfTextColorChange = (val: string) => {
		setLocalShelfTextColor(val);
		handleShelfTextColorChange?.(val);
		localStorage.setItem("yuki-shelf-text-color", val);
		invoke("save_setting", { key: "yuki-shelf-text-color", value: val }).catch(console.error);
		applyNotchTextColors(activeNotchTextColor, activeBatteryTextColor, val, activeUrgencyTextColor);
	};

	const onUrgencyTextColorChange = (val: string) => {
		setLocalUrgencyTextColor(val);
		handleUrgencyTextColorChange?.(val);
		localStorage.setItem("yuki-urgency-text-color", val);
		invoke("save_setting", { key: "yuki-urgency-text-color", value: val }).catch(console.error);
		applyNotchTextColors(activeNotchTextColor, activeBatteryTextColor, activeShelfTextColor, val);
	};

	const onLyricsRomajiToggle = () => {
		const next = !activeLyricsRomaji;
		setLocalLyricsRomaji(next);
		toggleLyricsRomaji?.();
		localStorage.setItem("yuki-lyrics-romaji", String(next));
		invoke("save_setting", { key: "yuki-lyrics-romaji", value: String(next) }).catch(console.error);
	};

	const onLyricsTextColorChange = (val: string) => {
		setLocalLyricsTextColor(val);
		handleLyricsTextColorChange?.(val);
		localStorage.setItem("yuki-lyrics-text-color", val);
		invoke("save_setting", { key: "yuki-lyrics-text-color", value: val }).catch(console.error);
		applyLyricsTextColor(val);
	};
	const showCustomColor = themeMode === "custom";
	const showAdvancedSliders = themeMode === "custom" || themeMode === "adaptive";

	return (
		<>
			<div className="setting-group-label">Theme</div>
			<div className="setting-group">
				<SettingRow icon={Palette} label="Theme Mode" desc="Configure visual styling">
					<select
						className="settings-select"
						value={themeMode}
						onChange={(e) => handleThemeModeChange(e.target.value)}
					>
						<option value="dark">Dark (Translucent)</option>
						<option value="light">Light (Translucent)</option>
						<option value="pink">Pink Aesthetic</option>
						<option value="custom">Custom Color</option>
						<option value="adaptive">Adaptive Accent</option>
					</select>
				</SettingRow>

				{showCustomColor && (
					<SettingRow
						icon={Droplet}
						label="Custom Theme Color"
						desc="Choose layout background color"
					>
						<div className="color-picker-row">
							<input
								type="color"
								value={themeColor}
								onChange={(e) => handleThemeColorChange(e.target.value)}
								className="color-picker-input"
							/>
							<span className="color-picker-label">{themeColor.toUpperCase()}</span>
						</div>
					</SettingRow>
				)}

				<SettingRow
					icon={Contrast}
					label="Background Opacity"
					desc={`Adjust theme transparency (${Math.round(themeOpacity * 100)}%)`}
					divider={showAdvancedSliders}
				>
					<input
						type="range"
						min="0.1"
						max="1.0"
						step="0.05"
						value={themeOpacity}
						onChange={(e) => handleOpacityChange(parseFloat(e.target.value))}
						className="settings-slider"
					/>
				</SettingRow>

				{showAdvancedSliders && (
					<>
						<SettingRow
							icon={Droplets}
							label="Color Saturation"
							desc={`Adjust theme color vibrancy (${Math.round(themeSaturation * 100)}%)`}
						>
							<input
								type="range"
								min="0.0"
								max="1.0"
								step="0.02"
								value={themeSaturation}
								onChange={(e) => handleSaturationChange(parseFloat(e.target.value))}
								className="settings-slider"
							/>
						</SettingRow>

						<SettingRow
							icon={Sun}
							label="Background Brightness"
							desc={`Adjust background lightness (${Math.round(themeBrightness * 100)}%)`}
							divider={false}
						>
							<input
								type="range"
								min="0.0"
								max="1.0"
								step="0.02"
								value={themeBrightness}
								onChange={(e) => handleBrightnessChange(parseFloat(e.target.value))}
								className="settings-slider"
							/>
						</SettingRow>
					</>
				)}
			</div>

			<div className="setting-group-label">Mascot Eyes</div>
			<div className="setting-group">
				<SettingRow
					icon={Eye}
					label="Mascot Eye Color"
					desc="Configure YUKI mascot eye color palette"
					divider={activeEyeColorMode === "custom"}
				>
					<select
						className="settings-select"
						value={activeEyeColorMode}
						onChange={(e) => onEyeColorModeChange(e.target.value)}
					>
						<option value="blue">Blue (Default)</option>
						<option value="white">White</option>
						<option value="custom">Custom Color</option>
					</select>
				</SettingRow>

				{activeEyeColorMode === "custom" && (
					<SettingRow
						icon={Droplet}
						label="Custom Eye Color"
						desc="Choose custom mascot eye color"
						divider={false}
					>
						<div className="color-picker-row">
							<input
								type="color"
								value={activeEyeCustomColor}
								onChange={(e) => onEyeCustomColorChange(e.target.value)}
								className="color-picker-input"
							/>
							<span className="color-picker-label">{activeEyeCustomColor.toUpperCase()}</span>
						</div>
					</SettingRow>
				)}
			</div>

			<div className="setting-group-label">Notch &amp; Lyrics Text Colors</div>
			<div className="setting-group">
				<SettingRow
					icon={PanelTop}
					label="Main Notch Text"
					desc="Text color for the central YUKI notch"
				>
					<TextColorControl
						value={activeNotchTextColor}
						defaultValue="#FFFFFF"
						onChange={onNotchTextColorChange}
					/>
				</SettingRow>

				<SettingRow
					icon={Battery}
					label="Battery Notch Text"
					desc="Text color for battery percentage"
				>
					<TextColorControl
						value={activeBatteryTextColor}
						defaultValue="#FFFFFF"
						onChange={onBatteryTextColorChange}
					/>
				</SettingRow>

				<SettingRow icon={Inbox} label="Shelf Notch Text" desc="Text color for shelf counter">
					<TextColorControl
						value={activeShelfTextColor}
						defaultValue="#FFFFFF"
						onChange={onShelfTextColorChange}
					/>
				</SettingRow>

				<SettingRow
					icon={AlertCircle}
					label="Urgency Notch Text"
					desc="Text color for urgency task reminder"
				>
					<TextColorControl
						value={activeUrgencyTextColor}
						defaultValue="#FFFFFF"
						onChange={onUrgencyTextColorChange}
					/>
				</SettingRow>

				<SettingRow
					icon={Music}
					label="Lyrics Text"
					desc="Text color for synced lyrics (compact &amp; full view)"
				>
					<TextColorControl
						value={activeLyricsTextColor}
						defaultValue="#FFFFFF"
						onChange={onLyricsTextColorChange}
					/>
				</SettingRow>

				<SettingRow
					icon={Languages}
					label="Romaji Lyrics"
					desc="Show Japanese lyrics romanised (NetEase romaji when available)"
					divider={false}
				>
					<label className="toggle-switch">
						<input type="checkbox" checked={activeLyricsRomaji} onChange={onLyricsRomajiToggle} />
						<span className="slider"></span>
					</label>
				</SettingRow>
			</div>

			<div className="setting-group-label">Display</div>
			<div className="setting-group">
				<SettingRow icon={Square} label="Screen Corners" desc="Rounded top edges">
					<label className="toggle-switch">
						<input type="checkbox" checked={cornersEnabled} onChange={toggleCorners} />
						<span className="slider"></span>
					</label>
				</SettingRow>

				<SettingRow
					icon={Maximize2}
					label="UI & Font Scale"
					desc={`Adjust desktop size (${Math.round(scale * 100)}%)`}
					divider={false}
				>
					<div className="scale-button-container">
						<button
							onClick={() => handleScaleChange(Math.max(0.8, parseFloat((scale - 0.1).toFixed(1))))}
							disabled={scale <= 0.8}
							className="scale-adjust-btn"
							title="Decrease Scale"
						>
							—
						</button>
						<span className="scale-display-value">{Math.round(scale * 100)}%</span>
						<button
							onClick={() => handleScaleChange(Math.min(1.3, parseFloat((scale + 0.1).toFixed(1))))}
							disabled={scale >= 1.3}
							className="scale-adjust-btn"
							title="Increase Scale"
						>
							+
						</button>
					</div>
				</SettingRow>
			</div>
		</>
	);
}
