import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";

type Snapshot = {
	access: "unspecified" | "allowed" | "denied" | "unavailable";
	items: { id: number; appName: string; title: string; body: string; createdAtMs: number }[];
	focusSessionActive: boolean | null;
	error: string | null;
};

export function NotificationInbox() {
	const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
	const [failure, setFailure] = useState<string | null>(null);

	useEffect(() => {
		let alive = true;
		let gotEvent = false;
		const unlisten = listen<Snapshot>("windows-notification-snapshot", (event) => {
			gotEvent = true;
			if (alive) setSnapshot(event.payload);
		});
		unlisten
			.then(() => invoke<Snapshot | null>("get_windows_notifications"))
			.then((value) => {
				if (alive && !gotEvent) setSnapshot(value);
			})
			.catch((error) => alive && setFailure(String(error)));
		return () => {
			alive = false;
			unlisten.then((off) => off()).catch(() => {});
		};
	}, []);

	const run = (command: string) => {
		setFailure(null);
		invoke(command).catch((error) => setFailure(String(error)));
	};

	const panelStyle = {
		marginTop: 14,
		padding: "12px 14px",
		borderRadius: 16,
		background: "rgba(255,255,255,0.055)",
		border: "1px solid rgba(255,255,255,0.08)",
		color: "inherit",
		fontSize: 12,
	};
	const actionStyle = {
		border: "1px solid rgba(255,255,255,0.14)",
		borderRadius: 10,
		padding: "6px 10px",
		background: "rgba(255,255,255,0.08)",
		color: "inherit",
		cursor: "pointer",
		font: "inherit",
	};

	if (!snapshot) return <section style={panelStyle}><p>{failure ?? "Memuat notifikasi…"}</p></section>;

	return (
		<section style={panelStyle} aria-label="Windows notification inbox">
			<header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
				<strong>Notifikasi Windows</strong>
				<button type="button" style={actionStyle} onClick={() => run("open_quick_settings")}>Quick Settings</button>
			</header>
			<p style={{ margin: "8px 0", opacity: 0.75 }}>
				Sesi Focus: {snapshot.focusSessionActive === null ? "tidak diketahui" : snapshot.focusSessionActive ? "berjalan" : "tidak berjalan"}
				{" · "}Do not disturb: tidak bisa dibaca
			</p>
			{(failure || snapshot.error) && <p role="alert">{failure ?? snapshot.error}</p>}
			{snapshot.access === "unspecified" && <p>Izin belum diberikan. <button type="button" style={actionStyle} onClick={() => run("request_windows_notification_access")}>Minta izin</button></p>}
			{snapshot.access === "denied" && <p>Izin ditolak. Aktifkan di Settings → Privacy &amp; security → Notifications, lalu kembali ke sini.</p>}
			{snapshot.access === "unavailable" && <p>Notification Listener tidak tersedia di instalasi ini.</p>}
			{snapshot.access === "allowed" && snapshot.items.length === 0 && <p>Tidak ada notifikasi.</p>}
			{snapshot.access === "allowed" && (
				<ul style={{ maxHeight: 240, overflowY: "auto", listStyle: "none", padding: 0, margin: "10px 0 0" }}>
					{snapshot.items.map((notification) => (
						<li key={notification.id} style={{ padding: "9px 0", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
							<small style={{ opacity: 0.65 }}>{notification.appName} · {new Date(notification.createdAtMs).toLocaleString()} · #{notification.id}</small>
							<div><strong>{notification.title}</strong></div>
							<div style={{ whiteSpace: "pre-line", opacity: 0.82 }}>{notification.body}</div>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
