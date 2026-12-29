import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Plus, Trash2, Copy, Check } from "lucide-react";

export interface AcademicSnippet {
	id: string;
	title: string;
	content: string;
	category: string;
}

export const AcademicSnippetsTab: React.FC = () => {
	const [snippets, setSnippets] = useState<AcademicSnippet[]>([]);
	const [copiedId, setCopiedId] = useState<string | null>(null);
	const [isAdding, setIsAdding] = useState(false);
	const [newTitle, setNewTitle] = useState("");
	const [newContent, setNewContent] = useState("");
	const [newCategory, setNewCategory] = useState("latex");

	const refreshSnippets = () => {
		invoke<AcademicSnippet[]>("get_academic_snippets")
			.then((res) => setSnippets(res || []))
			.catch(() => {});
	};

	useEffect(() => {
		refreshSnippets();
	}, []);

	const handleCopy = (content: string, id: string) => {
		navigator.clipboard.writeText(content);
		setCopiedId(id);
		setTimeout(() => setCopiedId(null), 1500);
	};

	const handleSave = () => {
		if (!newTitle.trim() || !newContent.trim()) return;
		const snippet: AcademicSnippet = {
			id: `snip_${Date.now()}`,
			title: newTitle.trim(),
			content: newContent.trim(),
			category: newCategory
		};

		invoke("save_academic_snippet", { snippet })
			.then(() => {
				setIsAdding(false);
				setNewTitle("");
				setNewContent("");
				refreshSnippets();
			})
			.catch(() => {});
	};

	const handleDelete = (id: string) => {
		invoke("delete_academic_snippet", { id })
			.then(() => refreshSnippets())
			.catch(() => {});
	};

	return (
		<div
			className="academic-snippets-container"
			style={{
				padding: "8px 4px",
				display: "flex",
				flexDirection: "column",
				height: "100%",
				gap: "8px"
			}}
		>
			{/* Header & Add Button */}
			<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
				<span
					style={{
						fontSize: "11px",
						fontWeight: 700,
						color: "#94a3b8",
						textTransform: "uppercase",
						letterSpacing: "0.04em"
					}}
				>
					Pinned Academic Snippets
				</span>
				<button
					type="button"
					onClick={() => setIsAdding(!isAdding)}
					style={{
						background: "rgba(59, 130, 246, 0.2)",
						border: "1px solid rgba(59, 130, 246, 0.4)",
						color: "#60a5fa",
						padding: "3px 8px",
						borderRadius: "6px",
						cursor: "pointer",
						fontSize: "10px",
						display: "flex",
						alignItems: "center",
						gap: "4px"
					}}
				>
					<Plus size={11} />
					<span>{isAdding ? "Batal" : "Tambah"}</span>
				</button>
			</div>

			{/* Add Form */}
			{isAdding && (
				<div
					style={{
						background: "rgba(255,255,255,0.05)",
						border: "1px solid rgba(255,255,255,0.1)",
						borderRadius: "8px",
						padding: "8px",
						display: "flex",
						flexDirection: "column",
						gap: "6px"
					}}
				>
					<input
						type="text"
						placeholder="Judul snippet (misal: Template Matriks LaTeX)"
						value={newTitle}
						onChange={(e) => setNewTitle(e.target.value)}
						style={{
							background: "rgba(0,0,0,0.3)",
							border: "1px solid rgba(255,255,255,0.08)",
							borderRadius: "6px",
							color: "#fff",
							fontSize: "11px",
							padding: "4px 8px"
						}}
					/>
					<textarea
						placeholder="Isi teks/template snippet..."
						value={newContent}
						onChange={(e) => setNewContent(e.target.value)}
						rows={2}
						style={{
							background: "rgba(0,0,0,0.3)",
							border: "1px solid rgba(255,255,255,0.08)",
							borderRadius: "6px",
							color: "#fff",
							fontSize: "11px",
							padding: "4px 8px",
							resize: "none"
						}}
					/>
					<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
						<select
							value={newCategory}
							onChange={(e) => setNewCategory(e.target.value)}
							style={{
								background: "#0f172a",
								border: "1px solid rgba(255,255,255,0.1)",
								borderRadius: "6px",
								color: "#fff",
								fontSize: "10px",
								padding: "3px 6px"
							}}
						>
							<option value="latex">LaTeX</option>
							<option value="nim">Identitas Mahasiswa</option>
							<option value="code">Kode</option>
							<option value="prompt">AI Prompt</option>
						</select>
						<button
							type="button"
							onClick={handleSave}
							style={{
								background: "#2563eb",
								border: "none",
								color: "#fff",
								padding: "4px 10px",
								borderRadius: "6px",
								fontSize: "10px",
								fontWeight: 700,
								cursor: "pointer"
							}}
						>
							Simpan
						</button>
					</div>
				</div>
			)}

			{/* Snippet List */}
			<div
				style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "6px" }}
			>
				{snippets.map((snip) => (
					<div
						key={snip.id}
						style={{
							background: "rgba(255, 255, 255, 0.04)",
							border: "1px solid rgba(255, 255, 255, 0.06)",
							borderRadius: "8px",
							padding: "8px 10px",
							display: "flex",
							flexDirection: "column",
							gap: "4px"
						}}
					>
						<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
							<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
								<span
									style={{
										fontSize: "8.5px",
										fontWeight: 700,
										textTransform: "uppercase",
										padding: "2px 5px",
										borderRadius: "4px",
										background:
											snip.category === "latex" ? "rgba(245,158,11,0.2)" : "rgba(59,130,246,0.2)",
										color: snip.category === "latex" ? "#fbbf24" : "#60a5fa"
									}}
								>
									{snip.category}
								</span>
								<span style={{ fontSize: "11px", fontWeight: 600, color: "#fff" }}>
									{snip.title}
								</span>
							</div>
							<div style={{ display: "flex", gap: "4px" }}>
								<button
									type="button"
									onClick={() => handleCopy(snip.content, snip.id)}
									title="Salin ke Clipboard"
									style={{
										background: copiedId === snip.id ? "#10b981" : "rgba(255,255,255,0.08)",
										border: "none",
										color: "#fff",
										borderRadius: "5px",
										padding: "3px 6px",
										cursor: "pointer",
										display: "flex",
										alignItems: "center",
										gap: "2px",
										fontSize: "9px"
									}}
								>
									{copiedId === snip.id ? <Check size={10} /> : <Copy size={10} />}
									<span>{copiedId === snip.id ? "Disalin" : "Salin"}</span>
								</button>
								<button
									type="button"
									onClick={() => handleDelete(snip.id)}
									title="Hapus snippet"
									style={{
										background: "transparent",
										border: "none",
										color: "#64748b",
										padding: "2px",
										cursor: "pointer"
									}}
								>
									<Trash2 size={10} />
								</button>
							</div>
						</div>
						<pre
							style={{
								fontSize: "10px",
								color: "#94a3b8",
								background: "rgba(0,0,0,0.25)",
								padding: "4px 6px",
								borderRadius: "4px",
								margin: 0,
								fontFamily: "monospace",
								overflowX: "auto",
								whiteSpace: "pre-wrap"
							}}
						>
							{snip.content}
						</pre>
					</div>
				))}
			</div>
		</div>
	);
};
