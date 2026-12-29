import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { prayerAudio } from "../services/prayerService";
import "./PrayerSkyBanner.css";

interface PrayerActiveModalProps {
	prayerName: string;
	onClose: () => void;
}

export const PrayerActiveModal: React.FC<PrayerActiveModalProps> = ({ prayerName, onClose }) => {
	const [secondsRemaining, setSecondsRemaining] = useState(600); // 10 menit default iqamah/istirahat
	const [isAudioStopped, setIsAudioStopped] = useState(false);

	useEffect(() => {
		const timer = setInterval(() => {
			setSecondsRemaining((prev) => {
				if (prev <= 1) {
					clearInterval(timer);
					return 0;
				}
				return prev - 1;
			});
		}, 1000);

		return () => clearInterval(timer);
	}, []);

	const handleStopAudio = async () => {
		prayerAudio.stop();
		try {
			await invoke("stop_adhan");
		} catch {
			// safe fallback
		}
		setIsAudioStopped(true);
	};

	const handleDismiss = async () => {
		await handleStopAudio();
		onClose();
	};

	const formatCountdown = (secs: number) => {
		const m = Math.floor(secs / 60);
		const s = secs % 60;
		return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
	};

	return (
		<div className="prayer-active-modal-overlay">
			<div className="prayer-active-modal-card">
				<div className="prayer-active-modal-badge">Waktu Shalat Masuk</div>
				<h2 className="prayer-active-modal-title">Saatnya Shalat {prayerName}</h2>
				<p className="prayer-active-modal-desc">
					Tinggalkan sejenak pekerjaanmu, mari penuhi panggilan ibadah tepat waktu.
				</p>

				<div className="prayer-iqamah-card">
					<div className="prayer-iqamah-label">Estimasi Iqamah / Jeda Istirahat</div>
					<div className="prayer-iqamah-timer">{formatCountdown(secondsRemaining)}</div>
				</div>

				<div className="prayer-active-actions">
					{!isAudioStopped && (
						<button type="button" className="prayer-active-stop-btn" onClick={handleStopAudio}>
							Matikan Suara Adzan
						</button>
					)}
					<button type="button" className="prayer-active-close-btn" onClick={handleDismiss}>
						Tutup
					</button>
				</div>
			</div>
		</div>
	);
};
