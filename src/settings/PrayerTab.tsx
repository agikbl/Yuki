import React, { useState } from "react";
import {
	Compass,
	Volume2,
	Play,
	Square,
	Sparkles,
	Sliders,
	MapPin,
	Clock,
	Music
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { SettingRow } from "./SettingRow";
import { PrayerSkyBanner } from "../components/PrayerSkyBanner";
import citiesData from "../assets/indonesia_cities.json";
import {
	getPrayerConfigFromStorage,
	savePrayerConfigToStorage,
	PrayerConfig,
	prayerAudio
} from "../services/prayerService";

export const PrayerTab: React.FC = () => {
	const [config, setConfig] = useState<PrayerConfig>(() => getPrayerConfigFromStorage());
	const [isTestingAudio, setIsTestingAudio] = useState(false);
	const [saveStatus, setSaveStatus] = useState<string | null>(null);

	const updateConfig = (patch: Partial<PrayerConfig>) => {
		setConfig((prev: PrayerConfig) => {
			const next = { ...prev, ...patch };
			savePrayerConfigToStorage(next);
			setSaveStatus("Tersimpan");
			setTimeout(() => setSaveStatus(null), 1500);
			return next;
		});
	};

	const handleCitySelect = (cityName: string) => {
		const found = citiesData.find((c) => c.name === cityName);
		if (found) {
			updateConfig({
				cityName: found.name,
				latitude: found.lat,
				longitude: found.lng,
				timezone: found.timezone
			});
		}
	};

	const handleTestAudio = async () => {
		setIsTestingAudio(true);
		// Play immediately through web audio in the Settings window so sound plays reliably
		prayerAudio.playAdhanFile(config.audioCustomPath || "/adzan.mp3");
		try {
			await invoke("test_adhan_audio", {
				prayerName: "Maghrib",
				mode: "full",
				filePath: config.audioCustomPath || null,
				audioPath: config.audioCustomPath || null
			});
		} catch (err) {
			console.warn("Backend test_adhan_audio error:", err);
		}
	};

	const handleStopAudio = async () => {
		try {
			await invoke("stop_adhan");
		} catch {
			// ignore
		}
		prayerAudio.stop();
		setIsTestingAudio(false);
	};

	return (
		<div className="prayer-settings-container">
			{/* Live Preview Banner */}
			<div className="setting-group-label">Preview Visualisasi Langit Dinamis</div>
			<div style={{ marginBottom: "16px", borderRadius: "12px", overflow: "hidden" }}>
				<PrayerSkyBanner />
			</div>

			{/* Lokasi & Koordinat */}
			<div className="setting-group-label">
				<span>Lokasi & Koordinat (100% Offline)</span>
				{saveStatus && (
					<span style={{ float: "right", color: "#10b981", fontSize: "11px" }}>{saveStatus}</span>
				)}
			</div>
			<div className="setting-group">
				<SettingRow
					icon={MapPin}
					label="Pilih Kota Indonesia"
					desc="Preset kota offline (WIB, WITA, WIT)"
				>
					<select
						className="settings-select"
						value={config.cityName}
						onChange={(e) => handleCitySelect(e.target.value)}
					>
						{citiesData.map((c) => (
							<option key={c.name} value={c.name}>
								{c.name} ({c.province})
							</option>
						))}
					</select>
				</SettingRow>

				<SettingRow
					icon={Compass}
					label="Koordinat Garis Lintang (Latitude)"
					desc="Presisi penentuan posisi matahari"
				>
					<input
						type="number"
						step="0.0001"
						className="settings-input"
						value={config.latitude}
						onChange={(e) => updateConfig({ latitude: parseFloat(e.target.value) || 0 })}
						style={{ width: "90px", textAlign: "right" }}
					/>
				</SettingRow>

				<SettingRow
					icon={Compass}
					label="Koordinat Garis Bujur (Longitude)"
					desc="Penentuan waktu lokal matahari"
					divider={false}
				>
					<input
						type="number"
						step="0.0001"
						className="settings-input"
						value={config.longitude}
						onChange={(e) => updateConfig({ longitude: parseFloat(e.target.value) || 0 })}
						style={{ width: "90px", textAlign: "right" }}
					/>
				</SettingRow>
			</div>

			{/* Metode & Standar Hisab */}
			<div className="setting-group-label">Standar Metode & Hisab</div>
			<div className="setting-group">
				<SettingRow
					icon={Sparkles}
					label="Metode Perhitungan"
					desc={
						config.calculationMethod === "kemenag"
							? "Kemenag RI / MABIMS (Subuh 20°, Isya 18°)"
							: "Muhammadiyah (Subuh 18°, Isya 18°)"
					}
				>
					<div style={{ display: "flex", gap: "8px" }}>
						<button
							type="button"
							className={`settings-btn ${config.calculationMethod === "kemenag" ? "active" : ""}`}
							onClick={() => updateConfig({ calculationMethod: "kemenag" })}
						>
							Kemenag RI
						</button>
						<button
							type="button"
							className={`settings-btn ${config.calculationMethod === "muhammadiyah" ? "active" : ""}`}
							onClick={() => updateConfig({ calculationMethod: "muhammadiyah" })}
						>
							Muhammadiyah
						</button>
					</div>
				</SettingRow>

				<SettingRow
					icon={Sliders}
					label="Koreksi Waktu Shalat (Menit)"
					desc="Ihtiyat Subuh / Dzuhur / Ashar / Maghrib / Isya"
					divider={false}
				>
					<div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
						<span style={{ fontSize: "10px", opacity: 0.7 }}>Subuh:</span>
						<input
							type="number"
							className="settings-input"
							value={config.adjustments?.fajr ?? 2}
							onChange={(e) =>
								updateConfig({
									adjustments: {
										...config.adjustments,
										fajr: parseInt(e.target.value) || 0
									}
								})
							}
							style={{ width: "42px", textAlign: "center", fontSize: "11px" }}
						/>
						<span style={{ fontSize: "10px", opacity: 0.7 }}>Dzuhur:</span>
						<input
							type="number"
							className="settings-input"
							value={config.adjustments?.dhuhr ?? 2}
							onChange={(e) =>
								updateConfig({
									adjustments: {
										...config.adjustments,
										dhuhr: parseInt(e.target.value) || 0
									}
								})
							}
							style={{ width: "42px", textAlign: "center", fontSize: "11px" }}
						/>
						<span style={{ fontSize: "10px", opacity: 0.7 }}>Ashar:</span>
						<input
							type="number"
							className="settings-input"
							value={config.adjustments?.asr ?? 2}
							onChange={(e) =>
								updateConfig({
									adjustments: {
										...config.adjustments,
										asr: parseInt(e.target.value) || 0
									}
								})
							}
							style={{ width: "42px", textAlign: "center", fontSize: "11px" }}
						/>
						<span style={{ fontSize: "10px", opacity: 0.7 }}>Maghrib:</span>
						<input
							type="number"
							className="settings-input"
							value={config.adjustments?.maghrib ?? 2}
							onChange={(e) =>
								updateConfig({
									adjustments: {
										...config.adjustments,
										maghrib: parseInt(e.target.value) || 0
									}
								})
							}
							style={{ width: "42px", textAlign: "center", fontSize: "11px" }}
						/>
						<span style={{ fontSize: "10px", opacity: 0.7 }}>Isya:</span>
						<input
							type="number"
							className="settings-input"
							value={config.adjustments?.isha ?? 2}
							onChange={(e) =>
								updateConfig({
									adjustments: {
										...config.adjustments,
										isha: parseInt(e.target.value) || 0
									}
								})
							}
							style={{ width: "42px", textAlign: "center", fontSize: "11px" }}
						/>
					</div>
				</SettingRow>
			</div>

			{/* Notifikasi & Audio Adzan */}
			<div className="setting-group-label">Notifikasi & Audio Adzan</div>
			<div className="setting-group">
				<SettingRow
					icon={Music}
					label="Auto-Pause Media Sistem"
					desc="Otomatis pause musik/video saat adzan masuk (tanpa toggle)"
				>
					<label className="toggle-switch">
						<input
							type="checkbox"
							checked={config.autoPauseMedia}
							onChange={(e) => updateConfig({ autoPauseMedia: e.target.checked })}
						/>
						<span className="slider"></span>
					</label>
				</SettingRow>

				<SettingRow
					icon={Volume2}
					label="Mode Notifikasi Subuh"
					desc="Pilihan adzan penuh, soft chime (kelas), atau hening"
				>
					<select
						className="settings-select"
						value={config.notificationModes.fajr}
						onChange={(e) =>
							updateConfig({
								notificationModes: {
									...config.notificationModes,
									fajr: e.target.value as any
								}
							})
						}
					>
						<option value="full">Full Adzan Subuh</option>
						<option value="chime">Soft Chime / Beep</option>
						<option value="silent">Visual Only (Silent)</option>
					</select>
				</SettingRow>

				<SettingRow
					icon={Volume2}
					label="Mode Notifikasi Shalat Siang/Malam"
					desc="Zuhur, Ashar, Maghrib, Isya"
				>
					<select
						className="settings-select"
						value={config.notificationModes.dhuhr}
						onChange={(e) => {
							const val = e.target.value as any;
							updateConfig({
								notificationModes: {
									...config.notificationModes,
									dhuhr: val,
									asr: val,
									maghrib: val,
									isha: val
								}
							});
						}}
					>
						<option value="full">Full Adzan Reguler</option>
						<option value="chime">Soft Chime / Beep</option>
						<option value="silent">Visual Only (Silent)</option>
					</select>
				</SettingRow>

				<SettingRow
					icon={Clock}
					label="File Audio Kustom (.mp3 / .wav)"
					desc="Path file adzan lokal di laptop (opsional)"
				>
					<input
						type="text"
						className="settings-input"
						placeholder="C:\Music\Adzan_Mekkah.mp3"
						value={config.audioCustomPath || ""}
						onChange={(e) => updateConfig({ audioCustomPath: e.target.value })}
						style={{ width: "210px", fontSize: "11px" }}
					/>
				</SettingRow>

				<SettingRow
					icon={isTestingAudio ? Square : Play}
					label="Tes Suara Adzan & Speaker"
					desc="Uji coba pemutaran audio adzan native"
					action
					divider={false}
					onClick={isTestingAudio ? handleStopAudio : handleTestAudio}
				>
					<span
						style={{
							fontSize: "12px",
							fontWeight: 600,
							color: isTestingAudio ? "#ef4444" : "#f59e0b"
						}}
					>
						{isTestingAudio ? "Hentikan Suara" : "Putar Tes"}
					</span>
				</SettingRow>
			</div>
		</div>
	);
};
