import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Copy, Trash2, Search, Check, Table } from "lucide-react";

export interface ClipboardItem {
	id: string;
	text: string;
	preview: string;
	timestamp: number;
	is_pinned: boolean;
}

interface ClipboardTabProps {
	onPasteText?: (text: string) => void;
}

export const ClipboardTab: React.FC<ClipboardTabProps> = () => {
	const [items, setItems] = useState<ClipboardItem[]>([]);
	const [searchTerm, setSearchTerm] = useState("");
	const [copiedId, setCopiedId] = useState<string | null>(null);

	const refreshHistory = () => {
		invoke<ClipboardItem[]>("get_clipboard_history")
			.then((res) => setItems(res || []))
			.catch(() => {});
	};

	useEffect(() => {
		refreshHistory();

		const unlistenPromise = listen("clipboard-history-updated", () => {
			refreshHistory();
		});

		return () => {
			unlistenPromise.then((fn) => fn());
		};
	}, []);

	const handleCopyClean = (text: string, id: string) => {
		const clean = text.trim();
		navigator.clipboard.writeText(clean);
		setCopiedId(id);
		setTimeout(() => setCopiedId(null), 1500);
	};

	const handleCopyMarkdownTable = (text: string, id: string) => {
		// Convert CSV/tab-delimited lines into clean Markdown Table
		const lines = text.trim().split("\n");
		if (lines.length === 0) return;

		let md = "";
		lines.forEach((line, idx) => {
			const cols = line.includes("\t") ? line.split("\t") : line.split(",");
			const cleanCols = cols.map((c) => c.trim());
			md += `| ${cleanCols.join(" | ")} |\n`;
			if (idx === 0) {
				md += `| ${cleanCols.map(() => "---").join(" | ")} |\n`;
			}
		});

		navigator.clipboard.writeText(md);
		setCopiedId(id);
		setTimeout(() => setCopiedId(null), 1500);
	};

	const handleClear = () => {
		invoke("clear_clipboard_history")
			.then(() => setItems([]))
			.catch(() => {});
	};

	const filtered = items.filter((it) => it.text.toLowerCase().includes(searchTerm.toLowerCase()));

	return (
		<div
			className="shelf-clipboard-container"
			style={{
				padding: "8px 4px",
				display: "flex",
				flexDirection: "column",
				height: "100%",
				gap: "8px"
			}}
		>
			{/* Search & Actions Bar */}
			<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
				<div
					style={{
						flex: 1,
						display: "flex",
						alignItems: "center",
						background: "rgba(255,255,255,0.06)",
						borderRadius: "8px",
						padding: "4px 8px",
						border: "1px solid rgba(255,255,255,0.08)"
					}}
				>
					<Search size={12} style={{ opacity: 0.6, marginRight: "6px" }} />
					<input
						type="text"
						placeholder="Cari riwayat clipboard..."
						value={searchTerm}
						onChange={(e) => setSearchTerm(e.target.value)}
						style={{
							background: "transparent",
							border: "none",
							color: "#fff",
							fontSize: "11px",
							outline: "none",
							width: "100%"
						}}
					/>
				</div>
				{items.length > 0 && (
					<button
						type="button"
						onClick={handleClear}
						title="Bersihkan riwayat"
						style={{
							background: "rgba(239, 68, 68, 0.15)",
							border: "1px solid rgba(239, 68, 68, 0.3)",
							color: "#f87171",
							padding: "5px 8px",
							borderRadius: "8px",
							cursor: "pointer",
							display: "flex",
							alignItems: "center",
							gap: "4px",
							fontSize: "10px"
						}}
					>
						<Trash2 size={11} />
						<span>Hapus</span>
					</button>
				)}
			</div>

			{/* List */}
			<div
				style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "6px" }}
			>
				{filtered.length === 0 ? (
					<div style={{ fontSize: "11px", color: "#64748b", textAlign: "center", padding: "20px" }}>
						Belum ada riwayat clipboard teks yang tercatat.
					</div>
				) : (
					filtered.map((item) => (
						<div
							key={item.id}
							style={{
								background: "rgba(255, 255, 255, 0.04)",
								border: "1px solid rgba(255, 255, 255, 0.06)",
								borderRadius: "8px",
								padding: "8px 10px",
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								gap: "8px"
							}}
						>
							<span
								style={{
									fontSize: "11px",
									color: "#e2e8f0",
									overflow: "hidden",
									textOverflow: "ellipsis",
									whiteSpace: "nowrap",
									flex: 1,
									cursor: "pointer"
								}}
								onClick={() => handleCopyClean(item.text, item.id)}
								title={item.text}
							>
								{item.preview}
							</span>

							<div style={{ display: "flex", gap: "4px" }}>
								<button
									type="button"
									onClick={() => handleCopyClean(item.text, item.id)}
									title="Salin Teks Bersih"
									style={{
										background: copiedId === item.id ? "#10b981" : "rgba(255,255,255,0.08)",
										border: "none",
										color: "#fff",
										borderRadius: "6px",
										padding: "4px 6px",
										cursor: "pointer",
										display: "flex",
										alignItems: "center",
										gap: "2px",
										fontSize: "9.5px"
									}}
								>
									{copiedId === item.id ? <Check size={11} /> : <Copy size={11} />}
									<span>Salin</span>
								</button>

								{item.text.includes("\n") && (
									<button
										type="button"
										onClick={() => handleCopyMarkdownTable(item.text, item.id)}
										title="Salin sebagai Markdown Table"
										style={{
											background: "rgba(56, 189, 248, 0.15)",
											border: "1px solid rgba(56, 189, 248, 0.3)",
											color: "#38bdf8",
											borderRadius: "6px",
											padding: "4px 6px",
											cursor: "pointer",
											display: "flex",
											alignItems: "center",
											gap: "2px",
											fontSize: "9.5px"
										}}
									>
										<Table size={11} />
										<span>Table</span>
									</button>
								)}
							</div>
						</div>
					))
				)}
			</div>
		</div>
	);
};
