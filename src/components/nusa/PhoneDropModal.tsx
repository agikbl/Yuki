import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Smartphone, X, Copy, Check, ShieldCheck } from "lucide-react";
import "./PhoneDropModal.css";

interface PhoneDropSession {
	is_active: boolean;
	url: string;
	token: string;
	ip: string;
	port: u16;
	file_count: usize;
}

type u16 = number;
type usize = number;

interface PhoneDropModalProps {
	shelfFiles: string[];
	onClose: () => void;
	onFileReceived?: (filePath: string) => void;
}

export const PhoneDropModal: React.FC<PhoneDropModalProps> = ({
	shelfFiles,
	onClose,
	onFileReceived
}) => {
	const [session, setSession] = useState<PhoneDropSession | null>(null);
	const [copied, setCopied] = useState(false);
	const [timeLeftSeconds, setTimeLeftSeconds] = useState(300); // 5 menit
	const [receivedNotification, setReceivedNotification] = useState<string | null>(null);

	useEffect(() => {
		// Start local server in Rust
		invoke<PhoneDropSession>("start_phone_drop", { files: shelfFiles })
			.then((sess) => {
				setSession(sess);
			})
			.catch((err) => {
				console.error("Gagal memulai Phone Drop:", err);
			});

		// Listen for incoming files from phone
		const unlistenPromise = listen<string>("phone-drop-received", (event) => {
			const path = event.payload;
			setReceivedNotification("Foto/file dari HP berhasil diterima di Shelf!");
			onFileReceived?.(path);
			setTimeout(() => setReceivedNotification(null), 4000);
		});

		// Countdown 5 minutes
		const timer = setInterval(() => {
			setTimeLeftSeconds((prev) => {
				if (prev <= 1) {
					clearInterval(timer);
					invoke("stop_phone_drop").catch(() => {});
					return 0;
				}
				return prev - 1;
			});
		}, 1000);

		return () => {
			clearInterval(timer);
			unlistenPromise.then((unlisten) => unlisten());
			invoke("stop_phone_drop").catch(() => {});
		};
	}, [shelfFiles, onFileReceived]);

	const copyUrl = () => {
		if (!session?.url) return;
		navigator.clipboard.writeText(session.url);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	const formatTimer = (s: number) => {
		const m = Math.floor(s / 60);
		const sec = s % 60;
		return `${m}:${sec.toString().padStart(2, "0")}`;
	};

	// Generate SVG QR Code URL with classic high-contrast Black-on-White
	const qrSvgUrl = session?.url
		? `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(session.url)}&bgcolor=ffffff&color=000000`
		: "";

	return (
		<div className="phone-drop-modal-overlay" onClick={onClose}>
			<div className="phone-drop-card" onClick={(e) => e.stopPropagation()}>
				<div className="phone-drop-header">
					<div className="phone-drop-title-wrap">
						<Smartphone size={16} className="phone-drop-icon" />
						<span className="phone-drop-title">Phone Drop (Wi-Fi Transfer)</span>
					</div>
					<button type="button" className="phone-drop-close-btn" onClick={onClose}>
						<X size={14} />
					</button>
				</div>

				<p className="phone-drop-desc">Scan QR di HP (Wi-Fi sama) untuk kirim file.</p>

				{receivedNotification && (
					<div className="phone-drop-received-toast">
						<Check size={14} />
						<span>{receivedNotification}</span>
					</div>
				)}

				<div className="phone-drop-qr-box">
					{session ? (
						<div className="phone-drop-qr-inner">
							<img
								src={qrSvgUrl}
								alt="Phone Drop QR Code"
								className="phone-drop-qr-img"
								onError={(e) => {
									// Fallback offline display if external QR API is unreachable
									(e.target as HTMLElement).style.display = "none";
								}}
							/>
							<div className="phone-drop-token-badge">
								<ShieldCheck size={11} />
								<span>Token: {session.token}</span>
							</div>
						</div>
					) : (
						<div className="phone-drop-loading">Menyiapkan server Wi-Fi...</div>
					)}
				</div>

				{session && (
					<div className="phone-drop-url-bar">
						<span className="phone-drop-url-text">{session.url}</span>
						<button
							type="button"
							className="phone-drop-copy-btn"
							onClick={copyUrl}
							title="Salin Link"
						>
							{copied ? <Check size={12} /> : <Copy size={12} />}
						</button>
					</div>
				)}

				<div className="phone-drop-footer">
					<span className="phone-drop-timer">
						Sesi aktif: <strong>{formatTimer(timeLeftSeconds)}</strong>
					</span>
					<span className="phone-drop-count">{shelfFiles.length} file di Shelf</span>
				</div>
			</div>
		</div>
	);
};
