import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { AcademicOmniBar } from "./AcademicOmniBar";
import { X, Check, FolderOpen, ExternalLink, Loader2, AlertCircle } from "lucide-react";
import {
	SupportedFormat,
	getFileFormat,
	getTargetFormats,
	convertFile,
	compressFile
} from "../../utils/converter";

export interface FileConverterProps {
	initialPath?: string | null;
	onClose?: () => void;
	onClearSelectedFile?: () => void;
	onSelectedChange?: (selected: boolean) => void;
	onConvertedChange?: (converted: boolean) => void;
	onSubTabChange?: (subTab: "docs" | "academic") => void;
	onHasResultChange?: (hasResult: boolean) => void;
}

export const FileConverter: React.FC<FileConverterProps> = ({
	initialPath = null,
	onClose,
	onClearSelectedFile,
	onSelectedChange,
	onConvertedChange,
	onSubTabChange,
	onHasResultChange
}) => {
	const [selectedPath, setSelectedPath] = useState<string | null>(initialPath);
	const [isDragOver, setIsDragOver] = useState(false);
	const [isConverting, setIsConverting] = useState(false);
	const [isCompressing, setIsCompressing] = useState(false);
	const [compressedInfo, setCompressedInfo] = useState<{
		originalSize: number;
		compressedSize: number;
	} | null>(null);
	const [convertedPath, setConvertedPath] = useState<string | null>(null);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);
	const [activeTarget, setActiveTarget] = useState<SupportedFormat | null>(null);
	const [subTab, setSubTab] = useState<"docs" | "academic">("docs");

	useEffect(() => {
		onSubTabChange?.(subTab);
	}, [subTab, onSubTabChange]);

	useEffect(() => {
		onSelectedChange?.(Boolean(selectedPath));
	}, [selectedPath, onSelectedChange]);

	useEffect(() => {
		onConvertedChange?.(Boolean(convertedPath));
	}, [convertedPath, onConvertedChange]);

	// Sync initialPath changes (e.g. from global drop while converter is already active)
	useEffect(() => {
		if (initialPath) {
			setSelectedPath(initialPath);
			setErrorMsg(null);
			setConvertedPath(null);
		}
	}, [initialPath]);

	// File info
	const fileName = selectedPath
		? selectedPath.replace(/\\/g, "/").split("/").pop() || selectedPath
		: "";
	const sourceFormat = selectedPath ? getFileFormat(selectedPath) : null;
	const targetFormats = sourceFormat ? getTargetFormats(sourceFormat) : [];

	const handleDragEnter = (e: React.DragEvent) => {
		e.preventDefault();
		e.stopPropagation();
		setIsDragOver(true);
	};

	const handleDragOver = (e: React.DragEvent) => {
		e.preventDefault();
		e.stopPropagation();
	};

	const handleDragLeave = (e: React.DragEvent) => {
		e.preventDefault();
		e.stopPropagation();
		setIsDragOver(false);
	};

	const handleDrop = async (e: React.DragEvent) => {
		e.preventDefault();
		e.stopPropagation();
		setIsDragOver(false);
		setErrorMsg(null);
		setConvertedPath(null);

		const files = Array.from(e.dataTransfer.files);
		if (files.length === 0) return;

		const file = files[0];
		const path = (file as any).path || file.name;

		const fmt = getFileFormat(path);
		if (!fmt) {
			setErrorMsg(
				"Format file belum didukung. Hanya mendukung PDF, Word (.docx), dan Markdown (.md)"
			);
			return;
		}

		setSelectedPath(path);
	};

	const executeConversion = async (target: SupportedFormat) => {
		if (!selectedPath || isConverting) return;
		setIsConverting(true);
		setActiveTarget(target);
		setErrorMsg(null);
		setConvertedPath(null);

		try {
			const res = await convertFile(selectedPath, target);
			if (res.success && res.outputPath) {
				setConvertedPath(res.outputPath);
			} else {
				setErrorMsg(res.error || "Gagal mengonversi file.");
			}
		} catch (err: any) {
			setErrorMsg(err?.message || "Terjadi kesalahan saat konversi.");
		} finally {
			setIsConverting(false);
			setActiveTarget(null);
		}
	};

	const executeCompression = async () => {
		if (!selectedPath || isConverting) return;
		setIsConverting(true);
		setIsCompressing(true);
		setErrorMsg(null);
		setConvertedPath(null);
		setCompressedInfo(null);

		try {
			const res = await compressFile(selectedPath, "lms");
			if (res.success && res.outputPath) {
				setConvertedPath(res.outputPath);
				setCompressedInfo({
					originalSize: res.originalSize,
					compressedSize: res.compressedSize
				});
			} else {
				setErrorMsg(res.error || "Gagal mengompresi PDF.");
			}
		} catch (err: any) {
			setErrorMsg(err?.message || "Terjadi kesalahan saat kompresi.");
		} finally {
			setIsConverting(false);
			setIsCompressing(false);
		}
	};

	const openConvertedFile = () => {
		if (convertedPath) {
			invoke("shelf_open", { path: convertedPath }).catch(() => {});
		}
	};

	const openFolderLocation = () => {
		if (convertedPath) {
			invoke("show_in_folder", { path: convertedPath }).catch(() => {});
		}
	};

	const resetSelection = () => {
		setSelectedPath(null);
		setConvertedPath(null);
		setErrorMsg(null);
		setIsConverting(false);
		setIsCompressing(false);
		setCompressedInfo(null);
		setActiveTarget(null);
		if (onClearSelectedFile) {
			onClearSelectedFile();
		}
	};

	const handleDone = () => {
		resetSelection();
		if (onClose) {
			onClose();
		}
	};

	const renderFormatBadge = (fmt: SupportedFormat) => {
		if (fmt === "docx") {
			return (
				<div className="converter-format-badge docx-badge">
					<svg viewBox="0 0 48 48" className="badge-svg">
						<path
							fill="#2B579A"
							d="M38,6H10C7.79,6,6,7.79,6,10v28c0,2.21,1.79,4,4,4h28c2.21,0,4-1.79,4-4V10C42,7.79,40.21,6,38,6z"
						/>
						<path
							fill="#FFFFFF"
							d="M36,11H20c-1.1,0-2,0.9-2,2v22c0,1.1,0.9,2,2,2h16c1.1,0,2-0.9,2-2V13C38,11.9,37.1,11,36,11z"
						/>
						<path
							fill="#2B579A"
							d="M34,16H22c-0.55,0-1,0.45-1,1s0.45,1,1,1h12c0.55,0,1-0.45,1-1S34.55,16,34,16z M34,21H22c-0.55,0-1,0.45-1,1s0.45,1,1,1h12c0.55,0,1-0.45,1-1S34.55,21,34,21z M34,26H22c-0.55,0-1,0.45-1,1s0.45,1,1,1h12c0.55,0,1-0.45,1-1S34.55,26,34,26z M30,31H22c-0.55,0-1,0.45-1,1s0.45,1,1,1h8c0.55,0,1-0.45,1-1S30.55,31,30,31z"
						/>
						<rect x="8" y="14" width="16" height="20" rx="3" fill="#185ABD" />
						<text
							x="16"
							y="29"
							fill="#FFFFFF"
							fontSize="14"
							fontWeight="bold"
							fontFamily="sans-serif"
							textAnchor="middle"
						>
							W
						</text>
					</svg>
				</div>
			);
		}
		if (fmt === "pdf") {
			return (
				<div className="converter-format-badge pdf-badge">
					<svg viewBox="0 0 48 48" className="badge-svg">
						<path
							fill="#E5252A"
							d="M38,6H10C7.79,6,6,7.79,6,10v28c0,2.21,1.79,4,4,4h28c2.21,0,4-1.79,4-4V10C42,7.79,40.21,6,38,6z"
						/>
						<path
							fill="#FFFFFF"
							d="M36,11H20c-1.1,0-2,0.9-2,2v22c0,1.1,0.9,2,2,2h16c1.1,0,2-0.9,2-2V13C38,11.9,37.1,11,36,11z"
						/>
						<rect x="8" y="14" width="18" height="20" rx="3" fill="#D32F2F" />
						<text
							x="17"
							y="28"
							fill="#FFFFFF"
							fontSize="10"
							fontWeight="bold"
							fontFamily="sans-serif"
							textAnchor="middle"
						>
							PDF
						</text>
					</svg>
				</div>
			);
		}
		return (
			<div className="converter-format-badge md-badge">
				<svg viewBox="0 0 48 48" className="badge-svg">
					<rect width="48" height="48" rx="8" fill="#1E232A" />
					<path
						fill="#00E5FF"
						d="M8,15h32c1.1,0,2,0.9,2,2v14c0,1.1-0.9,2-2,2H8c-1.1,0-2-0.9-2-2V17C6,15.9,6.9,15,8,15z"
					/>
					<path
						fill="#1E232A"
						d="M11,27V21h2.5l2,3l2-3H20v6h-2v-3.5l-1.5,2.2h-1L14,23.5V27H11z M28,24v-3h2v3h2.5L29,27.5L25.5,24H28z"
					/>
				</svg>
			</div>
		);
	};

	return (
		<div
			className="file-converter-container"
			style={{
				display: "flex",
				flexDirection: "column",
				gap: "8px",
				width: "100%",
				paddingBottom: "10px",
				boxSizing: "border-box"
			}}
		>
			{/* Sub-tab switcher: Docs vs Academic Omni-Bar */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					gap: "6px",
					alignSelf: "center",
					marginBottom: "4px"
				}}
			>
				<button
					type="button"
					onClick={() => setSubTab("docs")}
					style={{
						padding: "3px 10px",
						borderRadius: "6px",
						fontSize: "11px",
						fontWeight: 600,
						border: "none",
						cursor: "pointer",
						backgroundColor: subTab === "docs" ? "#38bdf8" : "rgba(255, 255, 255, 0.08)",
						color: subTab === "docs" ? "#0f172a" : "#94a3b8",
						transition: "all 0.2s ease"
					}}
				>
					Dokumen & PDF
				</button>
				<button
					type="button"
					onClick={() => setSubTab("academic")}
					style={{
						padding: "3px 10px",
						borderRadius: "6px",
						fontSize: "11px",
						fontWeight: 600,
						border: "none",
						cursor: "pointer",
						backgroundColor: subTab === "academic" ? "#38bdf8" : "rgba(255, 255, 255, 0.08)",
						color: subTab === "academic" ? "#0f172a" : "#94a3b8",
						transition: "all 0.2s ease"
					}}
				>
					Academic Omni-Bar
				</button>
			</div>

			{subTab === "academic" ? (
				<AcademicOmniBar onClose={onClose} onHasResultChange={onHasResultChange} />
			) : (
				<AnimatePresence mode="wait">
					{!selectedPath ? (
						<motion.div
							key="empty-drop"
							className={`converter-drop-zone ${isDragOver ? "drag-over" : ""}`}
							onDragEnter={handleDragEnter}
							onDragOver={handleDragOver}
							onDragLeave={handleDragLeave}
							onDrop={handleDrop}
							initial={{ opacity: 0, scale: 0.95 }}
							animate={{ opacity: 1, scale: 1 }}
							exit={{ opacity: 0, scale: 0.95 }}
							transition={{ duration: 0.2 }}
						>
							<div className="converter-tray-icon">
								<svg width="34" height="34" viewBox="0 0 24 24" fill="none">
									<path
										d="M12 3v10m0 0l-3.5-3.5M12 13l3.5-3.5"
										stroke="currentColor"
										strokeWidth="2"
										strokeLinecap="round"
										strokeLinejoin="round"
									/>
									<path
										d="M4 14v4a2 2 0 002 2h12a2 2 0 002-2v-4m-16 0h4.5a2.5 2.5 0 005 0h1a2.5 2.5 0 005 0H20"
										stroke="currentColor"
										strokeWidth="2"
										strokeLinecap="round"
										strokeLinejoin="round"
									/>
								</svg>
							</div>
							<span className="converter-title">Doc Tools (Convert & Compress)</span>
							<span className="converter-subtitle">
								Convert format & kompres PDF, offline di komputermu
							</span>
							{errorMsg && (
								<div className="converter-error-notice">
									<AlertCircle size={12} />
									<span>{errorMsg}</span>
								</div>
							)}
							<button
								type="button"
								className="converter-done-btn"
								onClick={handleDone}
								title="Selesai"
							>
								Done
							</button>
						</motion.div>
					) : (
						<motion.div
							key="file-loaded"
							className="converter-loaded-zone"
							initial={{ opacity: 0, scale: 0.96 }}
							animate={{ opacity: 1, scale: 1 }}
							exit={{ opacity: 0, scale: 0.96 }}
							transition={{ duration: 0.22 }}
						>
							<button className="converter-reset-btn" title="Ganti file" onClick={resetSelection}>
								<X size={12} strokeWidth={2.5} />
							</button>

							<div className="converter-card-inner">
								<div className="converter-icon-wrapper">
									{sourceFormat && renderFormatBadge(sourceFormat)}
								</div>
								<div className="converter-file-info">
									<span className="converter-filename" title={selectedPath}>
										{fileName}
									</span>
									<span className="converter-card-sub">
										Doc Tools: konversi format & kompresi PDF lokal
									</span>
								</div>
							</div>

							{isConverting && (
								<motion.div
									className="converter-loading-banner"
									initial={{ opacity: 0, y: 3 }}
									animate={{ opacity: 1, y: 0 }}
								>
									<Loader2 size={13} className="spin-icon text-cyan" />
									<span>
										{isCompressing
											? "Mengompresi PDF (mengoptimalkan ukuran)..."
											: `Mengonversi ke ${activeTarget === "docx" ? "Word (.docx)" : activeTarget?.toUpperCase()}...`}
									</span>
								</motion.div>
							)}

							{!isConverting && convertedPath && (
								<motion.div
									className="converter-success-banner"
									initial={{ opacity: 0, y: 3 }}
									animate={{ opacity: 1, y: 0 }}
								>
									<div className="success-tag">
										<Check size={12} strokeWidth={2.5} />
										<span>
											{compressedInfo
												? `Selesai dikompresi: ${(compressedInfo.originalSize / (1024 * 1024)).toFixed(1)}MB → ${(compressedInfo.compressedSize / (1024 * 1024)).toFixed(1)}MB (-${Math.round((1 - compressedInfo.compressedSize / compressedInfo.originalSize) * 100)}%)`
												: "Selesai dikonversi!"}
										</span>
									</div>
									<div className="success-actions">
										<button onClick={openConvertedFile} title="Buka file">
											<ExternalLink size={12} /> Buka
										</button>
										<button onClick={openFolderLocation} title="Buka lokasi file">
											<FolderOpen size={12} /> Folder
										</button>
									</div>
								</motion.div>
							)}

							{!isConverting && !convertedPath && errorMsg && (
								<motion.div
									className="converter-error-notice in-card"
									initial={{ opacity: 0, y: 3 }}
									animate={{ opacity: 1, y: 0 }}
								>
									<div className="error-notice-left">
										<AlertCircle size={12} />
										<span className="error-text" title={errorMsg}>
											{errorMsg}
										</span>
									</div>
									<button
										className="error-retry-btn"
										onClick={() => setErrorMsg(null)}
										title="Ulangi konversi"
									>
										Ulangi
									</button>
								</motion.div>
							)}

							{!isConverting && !convertedPath && !errorMsg && (
								<div className="converter-actions-row" style={{ flexWrap: "wrap" }}>
									{targetFormats.map((target) => (
										<button
											key={target.format}
											className={`converter-action-btn ${
												target.isPrimary ? "btn-primary-cyan" : "btn-secondary-dark"
											}`}
											onClick={() => executeConversion(target.format)}
										>
											<span>{target.label}</span>
										</button>
									))}
									{sourceFormat === "pdf" && (
										<button
											type="button"
											className="converter-action-btn btn-compress-emerald"
											onClick={executeCompression}
											title="Kompres PDF"
										>
											<span>Kompres PDF</span>
										</button>
									)}
								</div>
							)}

							{!isConverting && Boolean(convertedPath) && (
								<button
									type="button"
									className="converter-done-btn"
									onClick={handleDone}
									title="Selesai"
								>
									Done
								</button>
							)}
						</motion.div>
					)}
				</AnimatePresence>
			)}
		</div>
	);
};
