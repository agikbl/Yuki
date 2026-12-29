import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { startDrag } from "@crabnebula/tauri-plugin-drag";
import {
	X,
	ChevronLeft,
	ChevronRight,
	Trash2,
	Smartphone,
	Layers,
	Scissors,
	FileDown,
	FolderOpen,
	ClipboardList,
	Bookmark,
	Files,
	Check
} from "lucide-react";
import { ShelfTypeIcon } from "../ShelfTypeIcon";
import { PhoneDropModal } from "./PhoneDropModal";
import { ClipboardTab } from "./ClipboardTab";
import { AcademicSnippetsTab } from "./AcademicSnippetsTab";
import { convertFile } from "../../utils/converter";

export interface ShelfItem {
	id: string;
	name: string;
	path?: string;
	timestamp: number;
	type?: string;
	text?: string;
}

interface ShelfPreview {
	thumb: string | null;
	text: string | null;
	folder: boolean;
}

interface ShelfPanelProps {
	items: ShelfItem[];
	onRemoveItem: (id: string) => void;
	onClearAll?: () => void;
	onClearCollapse?: () => void;
	onReleaseHover?: () => void;
	onSelfDragChange?: (dragging: boolean) => void;
	onLayoutChange?: (info: {
		tab: "files" | "clipboard" | "snippets";
		showPhoneDrop: boolean;
	}) => void;
}

const PAGE_SIZE = 5;

export const ShelfPanel: React.FC<ShelfPanelProps> = ({
	items,
	onRemoveItem,
	onClearAll,
	onClearCollapse,
	onReleaseHover,
	onSelfDragChange,
	onLayoutChange
}) => {
	const [activeSubTab, setActiveSubTab] = useState<"files" | "clipboard" | "snippets">("files");
	const [currentPage, setCurrentPage] = useState(0);
	const [shelfThumbs, setShelfThumbs] = useState<Record<string, ShelfPreview>>({});
	const [showPhoneDrop, setShowPhoneDrop] = useState(false);
	const [actionNotice, setActionNotice] = useState<string | null>(null);
	const [isProcessing, setIsProcessing] = useState(false);
	const [activeActionTileId, setActiveActionTileId] = useState<string | null>(null);

	const shelfPointerRef = useRef<{ id: string; x: number; y: number; dragging: boolean } | null>(
		null
	);
	const shelfSelfDragRef = useRef(false);

	useEffect(() => {
		onLayoutChange?.({ tab: activeSubTab, showPhoneDrop });
	}, [activeSubTab, showPhoneDrop, onLayoutChange]);

	const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));

	useEffect(() => {
		if (currentPage >= totalPages) {
			setCurrentPage(Math.max(0, totalPages - 1));
		}
	}, [items.length, totalPages, currentPage]);

	const pendingThumbsRef = useRef<Set<string>>(new Set());
	const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		let mounted = true;
		for (const item of items) {
			const path = item.path;
			if (!path || pendingThumbsRef.current.has(path)) continue;
			pendingThumbsRef.current.add(path);
			invoke<ShelfPreview>("shelf_thumbnail", { path })
				.then((preview) => {
					if (!mounted) return;
					setShelfThumbs((prev) => ({ ...prev, [path]: preview }));
				})
				.catch(() => {
					if (!mounted) return;
					setShelfThumbs((prev) => ({
						...prev,
						[path]: { thumb: null, text: null, folder: false }
					}));
				});
		}
		return () => {
			mounted = false;
		};
	}, [items]);

	useEffect(() => {
		return () => {
			if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
		};
	}, []);

	const showToast = (msg: string) => {
		setActionNotice(msg);
		if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
		toastTimerRef.current = setTimeout(() => {
			setActionNotice(null);
			toastTimerRef.current = null;
		}, 3500);
	};

	const nextPage = (e?: React.MouseEvent) => {
		e?.stopPropagation();
		setCurrentPage((prev) => (prev + 1) % totalPages);
	};

	const prevPage = (e?: React.MouseEvent) => {
		e?.stopPropagation();
		setCurrentPage((prev) => (prev - 1 + totalPages) % totalPages);
	};

	const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>, item: ShelfItem) => {
		if (e.button !== 0) return;
		if (!item.path) return;
		if (
			(e.target as HTMLElement).closest(
				".shelf-tile-action-btn, .shelf-tile-remove-btn, .shelf-actions-menu"
			)
		)
			return;
		e.stopPropagation();
		e.currentTarget.setPointerCapture(e.pointerId);
		shelfPointerRef.current = { id: item.id, x: e.clientX, y: e.clientY, dragging: false };
	};

	const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>, item: ShelfItem) => {
		const st = shelfPointerRef.current;
		if (!st || st.id !== item.id || st.dragging) return;
		if (Math.hypot(e.clientX - st.x, e.clientY - st.y) < 6) return;
		const path = item.path;
		if (!path) return;

		st.dragging = true;
		try {
			e.currentTarget.releasePointerCapture(e.pointerId);
		} catch {}
		if (onClearCollapse) onClearCollapse();
		shelfSelfDragRef.current = true;
		if (onSelfDragChange) onSelfDragChange(true);

		const icon = shelfThumbs[path]?.thumb || "";
		startDrag({ item: [path], icon })
			.catch((err) => console.error("[shelf] drag out failed:", path, err))
			.finally(() => {
				shelfSelfDragRef.current = false;
				if (onSelfDragChange) onSelfDragChange(false);
				if (onReleaseHover) onReleaseHover();
			});
	};

	const appendFileSuffix = (filePath: string, suffix: string) =>
		/\.[^.\\/]+$/.test(filePath)
			? filePath.replace(/(\.[^.\\/]+)$/, `${suffix}$1`)
			: `${filePath}${suffix}`;

	const handleTileClick = (e: React.MouseEvent<HTMLDivElement>, item: ShelfItem) => {
		e.stopPropagation();
		const st = shelfPointerRef.current;
		shelfPointerRef.current = null;
		if (st && st.id === item.id && st.dragging) return;
		if (item.path) {
			invoke("shelf_open", { path: item.path }).catch(() => {});
		} else if (item.text) {
			navigator.clipboard
				.writeText(item.text)
				.then(() => showToast("Teks disalin ke clipboard!"))
				.catch(() => {});
		}
	};

	// Quick Action 1: Convert to DOCX (using pdf2docx sidecar)
	const handleConvertToDocx = async (e: React.MouseEvent, path: string) => {
		e.stopPropagation();
		setIsProcessing(true);
		setActiveActionTileId(null);
		try {
			const res = await convertFile(path, "docx");
			if (res.success) {
				showToast("Konversi ke DOCX selesai!");
			} else {
				showToast(res.error || "Konversi gagal.");
			}
		} catch {
			showToast("Gagal menjalankan konversi DOCX.");
		} finally {
			setIsProcessing(false);
		}
	};

	// Quick Action 2: Compress PDF or Image for Campus Portal (< 2 MB)
	const handleCompressPortal = async (e: React.MouseEvent, path: string) => {
		e.stopPropagation();
		setIsProcessing(true);
		setActiveActionTileId(null);
		try {
			const outPath = appendFileSuffix(path, "_compressed");
			const res: any = await invoke("compress_pdf_or_image", {
				inputPath: path,
				targetMb: 2.0,
				outputPath: outPath
			});
			if (res.success) {
				showToast(res.message);
			}
		} catch (err: any) {
			showToast(err?.message || "Gagal mengompresi file.");
		} finally {
			setIsProcessing(false);
		}
	};

	// Quick Action 3: Split / Extract Pages
	const handleExtractPages = async (e: React.MouseEvent, path: string) => {
		e.stopPropagation();
		const ranges = window.prompt(
			"Masukkan rentang halaman yang ingin diekstrak (contoh: 1-3, 5):",
			"1-2"
		);
		if (!ranges) return;

		setIsProcessing(true);
		setActiveActionTileId(null);
		try {
			const outPath = appendFileSuffix(path, "_extracted");
			const res: any = await invoke("split_or_extract_pdf", {
				inputPath: path,
				pageRanges: ranges,
				outputPath: outPath
			});
			if (res.success) {
				showToast(res.message);
			}
		} catch (err: any) {
			showToast(err?.message || "Gagal mengekstrak halaman.");
		} finally {
			setIsProcessing(false);
		}
	};

	// Quick Action 4: Merge all PDFs/Images in Shelf to 1 PDF
	const handleMergeAllToPdf = async () => {
		const validPaths = items.map((i) => i.path).filter((p): p is string => Boolean(p));
		if (validPaths.length < 2) {
			showToast("Minimal butuh 2 file di Shelf untuk digabungkan.");
			return;
		}

		setIsProcessing(true);
		try {
			const first = validPaths[0];
			const dir = first.substring(0, Math.max(first.lastIndexOf("/"), first.lastIndexOf("\\")));
			const outPath = `${dir}\\merged_${Date.now()}.pdf`;

			const res: any = await invoke("merge_to_pdf", {
				inputs: validPaths,
				outputPath: outPath
			});
			if (res.success) {
				showToast(res.message);
			}
		} catch (err: any) {
			showToast(err?.message || "Gagal menggabungkan PDF.");
		} finally {
			setIsProcessing(false);
		}
	};

	// Quick Action 5: Show in Folder
	const handleShowInFolder = (e: React.MouseEvent, path: string) => {
		e.stopPropagation();
		invoke("show_in_folder", { path }).catch(() => {});
	};

	const startIndex = currentPage * PAGE_SIZE;
	const currentItems = items.slice(startIndex, startIndex + PAGE_SIZE);

	return (
		<div
			className="shelf-panel-container"
			style={{ display: "flex", flexDirection: "column", height: "100%" }}
		>
			{/* Phone Drop Modal */}
			{showPhoneDrop && (
				<PhoneDropModal
					shelfFiles={items.map((i) => i.path).filter((p): p is string => Boolean(p))}
					onClose={() => setShowPhoneDrop(false)}
				/>
			)}

			{/* Sub-Tab Navigation Header */}
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
					marginBottom: "6px"
				}}
			>
				<div
					style={{
						display: "flex",
						gap: "4px",
						background: "rgba(255,255,255,0.06)",
						padding: "2px",
						borderRadius: "8px"
					}}
				>
					<button
						type="button"
						className={`shelf-subtab-btn ${activeSubTab === "files" ? "active" : ""}`}
						onClick={() => setActiveSubTab("files")}
						style={{
							background: activeSubTab === "files" ? "rgba(255,255,255,0.15)" : "transparent",
							border: "none",
							color: "#fff",
							padding: "3px 8px",
							borderRadius: "6px",
							fontSize: "10.5px",
							fontWeight: 600,
							cursor: "pointer",
							display: "flex",
							alignItems: "center",
							gap: "4px"
						}}
					>
						<Files size={11} />
						<span>Files ({items.length})</span>
					</button>
					<button
						type="button"
						className={`shelf-subtab-btn ${activeSubTab === "clipboard" ? "active" : ""}`}
						onClick={() => setActiveSubTab("clipboard")}
						style={{
							background: activeSubTab === "clipboard" ? "rgba(255,255,255,0.15)" : "transparent",
							border: "none",
							color: "#fff",
							padding: "3px 8px",
							borderRadius: "6px",
							fontSize: "10.5px",
							fontWeight: 600,
							cursor: "pointer",
							display: "flex",
							alignItems: "center",
							gap: "4px"
						}}
					>
						<ClipboardList size={11} />
						<span>Clipboard</span>
					</button>
					<button
						type="button"
						className={`shelf-subtab-btn ${activeSubTab === "snippets" ? "active" : ""}`}
						onClick={() => setActiveSubTab("snippets")}
						style={{
							background: activeSubTab === "snippets" ? "rgba(255,255,255,0.15)" : "transparent",
							border: "none",
							color: "#fff",
							padding: "3px 8px",
							borderRadius: "6px",
							fontSize: "10.5px",
							fontWeight: 600,
							cursor: "pointer",
							display: "flex",
							alignItems: "center",
							gap: "4px"
						}}
					>
						<Bookmark size={11} />
						<span>Snippets</span>
					</button>
				</div>

				{/* Global Toolbar Tools */}
				{activeSubTab === "files" && (
					<div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
						<button
							type="button"
							onClick={() => setShowPhoneDrop(true)}
							title="Kirim / Terima file lewat Wi-Fi HP (AirDrop)"
							style={{
								background: "var(--yuki-group-bg, rgba(255, 255, 255, 0.08))",
								border: "1px solid var(--yuki-border, rgba(255, 255, 255, 0.14))",
								color: "var(--yuki-notch-text-color, var(--yuki-text, #ffffff))",
								padding: "3px 8px",
								borderRadius: "6px",
								fontSize: "10px",
								fontWeight: 700,
								cursor: "pointer",
								display: "flex",
								alignItems: "center",
								gap: "4px"
							}}
						>
							<Smartphone size={11} />
							<span>Phone Drop</span>
						</button>

						{items.length >= 2 && (
							<button
								type="button"
								onClick={handleMergeAllToPdf}
								disabled={isProcessing}
								title="Gabungkan semua PDF/Gambar di shelf ke 1 PDF"
								style={{
									background: "rgba(16, 185, 129, 0.15)",
									border: "1px solid rgba(16, 185, 129, 0.35)",
									color: "#34d399",
									padding: "3px 8px",
									borderRadius: "6px",
									fontSize: "10px",
									fontWeight: 700,
									cursor: "pointer",
									display: "flex",
									alignItems: "center",
									gap: "4px"
								}}
							>
								<Layers size={11} />
								<span>Merge PDF</span>
							</button>
						)}

						{onClearAll && items.length > 0 && (
							<button
								type="button"
								className="shelf-delete-all-btn"
								onClick={(e) => {
									e.stopPropagation();
									onClearAll();
								}}
								title="Hapus semua item di Shelf"
							>
								<Trash2 size={11} strokeWidth={2.2} />
							</button>
						)}
					</div>
				)}
			</div>

			{/* Action Notification Banner */}
			{actionNotice && (
				<div
					style={{
						background: "rgba(16,185,129,0.2)",
						border: "1px solid rgba(16,185,129,0.4)",
						color: "#34d399",
						padding: "4px 8px",
						borderRadius: "6px",
						fontSize: "10px",
						marginBottom: "4px",
						display: "flex",
						alignItems: "center",
						gap: "4px"
					}}
				>
					<Check size={11} />
					<span>{actionNotice}</span>
				</div>
			)}

			{/* SubTab Views */}
			{activeSubTab === "clipboard" ? (
				<ClipboardTab />
			) : activeSubTab === "snippets" ? (
				<AcademicSnippetsTab />
			) : items.length === 0 ? (
				<div className="shelf-drop-zone-empty">
					<div className="shelf-tray-icon">
						<svg width="34" height="34" viewBox="0 0 24 24" fill="none">
							<path
								d="M12 3v10m0 0l-3.5-3.5M12 13l3.5-3.5"
								stroke="rgba(255,255,255,0.7)"
								strokeWidth="2"
								strokeLinecap="round"
								strokeLinejoin="round"
							/>
							<path
								d="M4 14v4a2 2 0 002 2h12a2 2 0 002-2v-4m-16 0h4.5a2.5 2.5 0 005 0h1a2.5 2.5 0 005 0H20"
								stroke="rgba(255,255,255,0.7)"
								strokeWidth="2"
								strokeLinecap="round"
								strokeLinejoin="round"
							/>
						</svg>
					</div>
					<span className="shelf-empty-title">Drop files here</span>
					<span className="shelf-empty-subtitle">Drag out anytime · click to open</span>
				</div>
			) : (
				<div className="shelf-loaded-content">
					<div className="shelf-carousel-row">
						<div className="shelf-nav-slot left">
							{totalPages > 1 && (
								<button
									type="button"
									className="shelf-nav-btn prev-btn"
									onClick={prevPage}
									title="Halaman sebelumnya"
								>
									<ChevronLeft size={16} strokeWidth={2.5} />
								</button>
							)}
						</div>

						<div className="shelf-grid-5">
							<AnimatePresence mode="popLayout">
								{currentItems.map((item) => {
									const path = item.path || "";
									const preview = path ? shelfThumbs[path] : undefined;
									const thumb = preview?.thumb;
									const isPdf = item.name.toLowerCase().endsWith(".pdf");
									const isImage = /\.(png|jpg|jpeg|webp|bmp)$/i.test(item.name);
									const isMenuOpen = activeActionTileId === item.id;

									return (
										<motion.div
											key={item.id}
											layout
											initial={{ opacity: 0, scale: 0.85 }}
											animate={{ opacity: 1, scale: 1 }}
											exit={{ opacity: 0, scale: 0.85 }}
											transition={{ type: "spring", stiffness: 450, damping: 32 }}
											className="shelf-file-tile"
											title={item.path || item.name}
											onPointerDown={(e) => handlePointerDown(e, item)}
											onPointerMove={(e) => handlePointerMove(e, item)}
											onClick={(e) => handleTileClick(e, item)}
											style={{ position: "relative" }}
										>
											<button
												type="button"
												className="shelf-tile-remove-btn"
												title="Hapus dari shelf"
												onClick={(e) => {
													e.stopPropagation();
													onRemoveItem(item.id);
												}}
											>
												<X size={10} strokeWidth={3} />
											</button>

											{/* Quick Action Toggle Button */}
											<button
												type="button"
												className="shelf-tile-action-btn"
												title="Aksi Cepat (Convert, Compress, Split)"
												onClick={(e) => {
													e.stopPropagation();
													setActiveActionTileId(isMenuOpen ? null : item.id);
												}}
												style={{
													position: "absolute",
													top: "2px",
													left: "2px",
													background: "rgba(0,0,0,0.6)",
													border: "none",
													borderRadius: "4px",
													color: "#94a3b8",
													padding: "2px 4px",
													fontSize: "8.5px",
													fontWeight: 700,
													cursor: "pointer",
													zIndex: 5
												}}
											>
												···
											</button>

											{/* Quick Action Flyout Menu */}
											{isMenuOpen && (
												<div
													className="shelf-actions-menu"
													onClick={(e) => e.stopPropagation()}
													style={{
														position: "absolute",
														top: "22px",
														left: "0",
														background: "#0f172a",
														border: "1px solid rgba(255,255,255,0.15)",
														borderRadius: "8px",
														padding: "4px",
														display: "flex",
														flexDirection: "column",
														gap: "3px",
														zIndex: 20,
														boxShadow: "0 8px 20px rgba(0,0,0,0.6)",
														minWidth: "115px"
													}}
												>
													{isPdf && (
														<button
															type="button"
															onClick={(e) => handleConvertToDocx(e, path)}
															style={{
																background: "transparent",
																border: "none",
																color: "#38bdf8",
																fontSize: "9.5px",
																textAlign: "left",
																padding: "3px 6px",
																borderRadius: "4px",
																cursor: "pointer",
																display: "flex",
																alignItems: "center",
																gap: "4px"
															}}
														>
															<FileDown size={10} />
															<span>Convert to DOCX</span>
														</button>
													)}

													{(isPdf || isImage) && (
														<button
															type="button"
															onClick={(e) => handleCompressPortal(e, path)}
															style={{
																background: "transparent",
																border: "none",
																color: "#34d399",
																fontSize: "9.5px",
																textAlign: "left",
																padding: "3px 6px",
																borderRadius: "4px",
																cursor: "pointer",
																display: "flex",
																alignItems: "center",
																gap: "4px"
															}}
														>
															<Layers size={10} />
															<span>Compress &lt; 2MB</span>
														</button>
													)}

													{isPdf && (
														<button
															type="button"
															onClick={(e) => handleExtractPages(e, path)}
															style={{
																background: "transparent",
																border: "none",
																color: "#fbbf24",
																fontSize: "9.5px",
																textAlign: "left",
																padding: "3px 6px",
																borderRadius: "4px",
																cursor: "pointer",
																display: "flex",
																alignItems: "center",
																gap: "4px"
															}}
														>
															<Scissors size={10} />
															<span>Extract Pages</span>
														</button>
													)}

													<button
														type="button"
														onClick={(e) => handleShowInFolder(e, path)}
														style={{
															background: "transparent",
															border: "none",
															color: "#cbd5e1",
															fontSize: "9.5px",
															textAlign: "left",
															padding: "3px 6px",
															borderRadius: "4px",
															cursor: "pointer",
															display: "flex",
															alignItems: "center",
															gap: "4px"
														}}
													>
														<FolderOpen size={10} />
														<span>Buka Folder</span>
													</button>
												</div>
											)}

											<div className="shelf-tile-preview-box">
												{thumb ? (
													<img src={thumb} alt="" draggable={false} className="shelf-tile-img" />
												) : (
													<div className="shelf-tile-fallback-icon">
														<ShelfTypeIcon name={item.name} folder={false} size={22} />
													</div>
												)}
											</div>
											<span className="shelf-tile-label">{item.name}</span>
										</motion.div>
									);
								})}
							</AnimatePresence>
						</div>

						<div className="shelf-nav-slot right">
							{totalPages > 1 && (
								<button
									type="button"
									className="shelf-nav-btn next-btn"
									onClick={nextPage}
									title="Halaman berikutnya"
								>
									<ChevronRight size={16} strokeWidth={2.5} />
								</button>
							)}
						</div>
					</div>

					{totalPages > 1 && (
						<div className="shelf-pagination-dots">
							{Array.from({ length: totalPages }).map((_, idx) => (
								<span
									key={idx}
									className={`shelf-dot ${idx === currentPage ? "active" : ""}`}
									onClick={(e) => {
										e.stopPropagation();
										setCurrentPage(idx);
									}}
								/>
							))}
						</div>
					)}
				</div>
			)}
		</div>
	);
};
