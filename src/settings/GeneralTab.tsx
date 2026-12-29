import {
	Power,
	Download,
	Clock,
	BatteryWarning,
	RefreshCw,
	RotateCcw,
	LogOut,
	Smile
} from "lucide-react";
import { SettingRow } from "./SettingRow";

interface GeneralTabProps {
	autostart: boolean;
	toggleAutostart: () => void;
	timeFormat24h: boolean;
	toggleTimeFormat24h: () => void;
	showUpdateIndicator: boolean;
	toggleUpdateIndicator: () => void;
	lowBatteryThreshold: number;
	handleThresholdChange: (val: number) => void;
	startMenuGreeting?: string;
	handleStartMenuGreetingChange?: (val: string) => void;
	restartYuki?: () => void;
	restartBloom?: () => void;
	resetToDefaults: () => void;
	quitYuki?: () => void;
	quitBloom?: () => void;
}

export function GeneralTab({
	autostart,
	toggleAutostart,
	timeFormat24h,
	toggleTimeFormat24h,
	showUpdateIndicator,
	toggleUpdateIndicator,
	lowBatteryThreshold,
	handleThresholdChange,
	startMenuGreeting = "Hey There!!",
	handleStartMenuGreetingChange,
	restartYuki,
	restartBloom,
	resetToDefaults,
	quitYuki,
	quitBloom
}: GeneralTabProps) {
	return (
		<>
			<div className="setting-group-label">System</div>
			<div className="setting-group">
				<SettingRow icon={Power} label="Launch at Login" desc="Open Yuki automatically">
					<label className="toggle-switch">
						<input type="checkbox" checked={autostart} onChange={toggleAutostart} />
						<span className="slider"></span>
					</label>
				</SettingRow>

				<SettingRow
					icon={Download}
					label="Update Indicator"
					desc="Show green dot when update available"
				>
					<label className="toggle-switch">
						<input type="checkbox" checked={showUpdateIndicator} onChange={toggleUpdateIndicator} />
						<span className="slider"></span>
					</label>
				</SettingRow>

				<SettingRow icon={Clock} label="24-Hour Time" desc="Use 24-hour clock format">
					<label className="toggle-switch">
						<input type="checkbox" checked={timeFormat24h} onChange={toggleTimeFormat24h} />
						<span className="slider"></span>
					</label>
				</SettingRow>

				<SettingRow
					icon={BatteryWarning}
					label="Low Battery Alert"
					desc={`Trigger at ${lowBatteryThreshold}%`}
				>
					<input
						type="range"
						min="5"
						max="50"
						step="5"
						value={lowBatteryThreshold}
						onChange={(e) => handleThresholdChange(parseInt(e.target.value))}
						className="settings-slider"
					/>
				</SettingRow>

				<SettingRow
					icon={Smile}
					label="Start Menu Greeting"
					desc="Personal greeting shown in Start Menu footer"
					divider={false}
				>
					<input
						type="text"
						value={startMenuGreeting}
						placeholder="Hey There!!"
						onChange={(e) => handleStartMenuGreetingChange?.(e.target.value)}
						style={{
							width: "160px",
							padding: "5px 10px",
							borderRadius: "8px",
							background: "rgba(255,255,255,0.07)",
							border: "1px solid rgba(255,255,255,0.12)",
							color: "#f8fafc",
							fontSize: "12px",
							outline: "none"
						}}
					/>
				</SettingRow>
			</div>

			<div className="setting-group-label">App</div>
			<div className="setting-group">
				<SettingRow
					icon={RotateCcw}
					label="Reset to Defaults"
					desc="Restore all settings and restart Yuki"
					action
					danger
					onClick={resetToDefaults}
				/>
				<SettingRow
					icon={RefreshCw}
					label="Restart Yuki"
					desc="Reinitialize all components"
					action
					onClick={restartYuki || restartBloom}
				/>
				<SettingRow
					icon={LogOut}
					label="Quit Yuki"
					desc="Exit application completely"
					action
					danger
					onClick={quitYuki || quitBloom}
					divider={false}
				/>
			</div>
		</>
	);
}
