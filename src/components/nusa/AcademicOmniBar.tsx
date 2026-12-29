import React, { useState, useEffect, useRef } from "react";
import { Copy, Check, Calculator, BookOpen, Binary, Loader2 } from "lucide-react";

interface CrossrefWork {
	title?: string[];
	author?: { given?: string; family?: string; name?: string }[];
	"container-title"?: string[];
	published?: { "date-parts"?: number[][] };
	"published-print"?: { "date-parts"?: number[][] };
	"published-online"?: { "date-parts"?: number[][] };
	volume?: string;
	issue?: string;
	page?: string;
	DOI?: string;
	publisher?: string;
}

interface CitationResult {
	apa: string;
	ieee: string;
	bibtex: string;
	title: string;
	authors: string;
	year: string;
}

// Regex to extract clean DOI
const DOI_REGEX = /\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/;

export const extractDOI = (text: string): string | null => {
	const match = text.match(DOI_REGEX);
	return match ? match[1] : null;
};

// Format citations from Crossref item
export const formatCitations = (work: CrossrefWork, rawDoi: string): CitationResult => {
	const title = work.title?.[0] || "Untitled";
	const authorsList = work.author || [];
	const journal = work["container-title"]?.[0] || work.publisher || "";
	const dateParts =
		work.published?.["date-parts"]?.[0] ||
		work["published-print"]?.["date-parts"]?.[0] ||
		work["published-online"]?.["date-parts"]?.[0];
	const year = dateParts?.[0] ? String(dateParts[0]) : "n.d.";
	const volume = work.volume || "";
	const issue = work.issue || "";
	const page = work.page || "";
	const doi = work.DOI || rawDoi;

	// APA 7th Edition
	// Format: Author, A. A., & Author, B. B. (Year). Title of article. Title of Periodical, volume(issue), pages. https://doi.org/xx
	let apaAuthors = "Unknown Author";
	if (authorsList.length > 0) {
		apaAuthors = authorsList
			.map((a) => {
				if (a.family && a.given) {
					const initials = a.given
						.split(" ")
						.map((n) => (n[0] ? `${n[0]}.` : ""))
						.join(" ");
					return `${a.family}, ${initials}`;
				}
				return a.name || a.family || "Author";
			})
			.join(", ");
		if (authorsList.length === 2) {
			apaAuthors = apaAuthors.replace(", ", " & ");
		}
	}
	let apaVolIssue = "";
	if (volume && issue) apaVolIssue = `, ${volume}(${issue})`;
	else if (volume) apaVolIssue = `, ${volume}`;
	const apaPages = page ? `, ${page}` : "";
	const apa = `${apaAuthors} (${year}). ${title}. ${journal ? `*${journal}*` : ""}${apaVolIssue}${apaPages}. https://doi.org/${doi}`;

	// IEEE Format
	// Format: [1] J. K. Author, “Title of paper,” Title of Periodical, vol. x, no. x, pp. xxx–xxx, Abbrev. Month, year, doi: 10.1109.xxx.
	let ieeeAuthors = "Author";
	if (authorsList.length > 0) {
		ieeeAuthors = authorsList
			.map((a) => {
				if (a.given && a.family) {
					const initials = a.given
						.split(" ")
						.map((n) => (n[0] ? `${n[0]}.` : ""))
						.join(" ");
					return `${initials} ${a.family}`;
				}
				return a.name || a.family || "Author";
			})
			.join(", ");
	}
	let ieeeVolNo = "";
	if (volume) ieeeVolNo += `, vol. ${volume}`;
	if (issue) ieeeVolNo += `, no. ${issue}`;
	const ieeePages = page ? `, pp. ${page}` : "";
	const ieee = `${ieeeAuthors}, "${title}," ${journal ? `${journal}` : ""}${ieeeVolNo}${ieeePages}, ${year}, doi: ${doi}.`;

	// BibTeX
	const firstAuthorFamily =
		authorsList[0]?.family?.toLowerCase().replace(/[^a-z0-9]/g, "") || "author";
	const bibKey = `${firstAuthorFamily}${year}${title
		.slice(0, 4)
		.toLowerCase()
		.replace(/[^a-z0-9]/g, "")}`;
	const bibAuthors = authorsList
		.map((a) => (a.family && a.given ? `${a.family}, ${a.given}` : a.name || a.family || "Author"))
		.join(" and ");

	const bibtex = `@article{${bibKey},
  author = {${bibAuthors}},
  title = {${title}},
  journal = {${journal}},
  year = {${year}},
  volume = {${volume}},
  number = {${issue}},
  pages = {${page}},
  doi = {${doi}}
}`;

	return {
		apa,
		ieee,
		bibtex,
		title,
		authors: apaAuthors,
		year
	};
};

// Safe math & programmer eval
export interface MathEvalResult {
	value: number | string;
	hex?: string;
	bin?: string;
	oct?: string;
	isProgrammer: boolean;
}

export const evaluateAcademicExpr = (input: string, isBaseTab = false): MathEvalResult | null => {
	let trimmed = input.trim();
	if (!trimmed) return null;

	// Strip trailing '=' e.g. "10 + 10 =" -> "10 + 10"
	trimmed = trimmed.replace(/=+$/, "").trim();
	if (!trimmed) return null;

	// Check if user specified prefix syntax like BIN(1010), HEX(FF), DEC(42), OCT(77), BIN: 1010, etc.
	const prefixMatch = trimmed.match(/^(BIN|HEX|DEC|OCT)(?:[\s:(]+|\s*\()\s*([0-9a-fA-F]+)\s*\)?$/i);
	if (prefixMatch) {
		const type = prefixMatch[1].toUpperCase();
		const rawVal = prefixMatch[2].trim();
		let num = NaN;
		if (type === "BIN") {
			num = parseInt(rawVal.replace(/^0b/i, ""), 2);
		} else if (type === "HEX") {
			num = parseInt(rawVal.replace(/^0x/i, ""), 16);
		} else if (type === "DEC") {
			num = parseInt(rawVal, 10);
		} else if (type === "OCT") {
			num = parseInt(rawVal.replace(/^0o/i, ""), 8);
		}

		if (!isNaN(num) && isFinite(num)) {
			return {
				value: num,
				hex: `0x${num.toString(16).toUpperCase()}`,
				bin: `0b${num.toString(2)}`,
				oct: `0o${num.toString(8)}`,
				isProgrammer: true
			};
		}
	}

	// Check if it's direct Hex / Bin / Oct / Dec base conversion (0x, 0b, 0o)
	if (/^0x[0-9a-fA-F]+$/i.test(trimmed)) {
		const num = parseInt(trimmed, 16);
		if (!isNaN(num) && isFinite(num)) {
			return {
				value: num,
				hex: `0x${num.toString(16).toUpperCase()}`,
				bin: `0b${num.toString(2)}`,
				oct: `0o${num.toString(8)}`,
				isProgrammer: true
			};
		}
	}

	if (/^0b[01]+$/i.test(trimmed)) {
		const num = parseInt(trimmed.slice(2), 2);
		if (!isNaN(num) && isFinite(num)) {
			return {
				value: num,
				hex: `0x${num.toString(16).toUpperCase()}`,
				bin: `0b${num.toString(2)}`,
				oct: `0o${num.toString(8)}`,
				isProgrammer: true
			};
		}
	}

	if (/^0o[0-7]+$/i.test(trimmed)) {
		const num = parseInt(trimmed.slice(2), 8);
		if (!isNaN(num) && isFinite(num)) {
			return {
				value: num,
				hex: `0x${num.toString(16).toUpperCase()}`,
				bin: `0b${num.toString(2)}`,
				oct: `0o${num.toString(8)}`,
				isProgrammer: true
			};
		}
	}

	// In Base Conversion tab, support plain Hex (e.g. FF, A0) and plain binary (e.g. 1010)
	if (isBaseTab) {
		if (/^[01]+$/.test(trimmed) && trimmed.length >= 2) {
			const num = parseInt(trimmed, 2);
			if (!isNaN(num) && isFinite(num)) {
				return {
					value: num,
					hex: `0x${num.toString(16).toUpperCase()}`,
					bin: `0b${num.toString(2)}`,
					oct: `0o${num.toString(8)}`,
					isProgrammer: true
				};
			}
		}

		if (/^[0-9a-fA-F]+$/i.test(trimmed) && /[a-fA-F]/i.test(trimmed)) {
			const num = parseInt(trimmed, 16);
			if (!isNaN(num) && isFinite(num)) {
				return {
					value: num,
					hex: `0x${num.toString(16).toUpperCase()}`,
					bin: `0b${num.toString(2)}`,
					oct: `0o${num.toString(8)}`,
					isProgrammer: true
				};
			}
		}
	}

	// Check unit conversions (e.g. "100 km to mi", "50 kg to lbs", "32 c to f", "1024 mb to gb")
	const unitMatch = trimmed.match(/^([\d.,]+)\s*([a-zA-Z]+)\s+(?:to|in|=)\s+([a-zA-Z]+)$/i);
	if (unitMatch) {
		const rawVal = unitMatch[1].replace(/,/g, ".");
		const val = parseFloat(rawVal);
		const from = unitMatch[2].toLowerCase();
		const to = unitMatch[3].toLowerCase();

		if (!isNaN(val)) {
			let conv: number | null = null;
			let unitLabel = to;

			// Distance
			if (from === "km" && (to === "mi" || to === "miles")) conv = val * 0.621371;
			else if ((from === "mi" || from === "miles") && to === "km") conv = val / 0.621371;
			else if (from === "m" && (to === "ft" || to === "feet")) conv = val * 3.28084;
			else if ((from === "ft" || from === "feet") && to === "m") conv = val / 3.28084;
			else if (from === "cm" && (to === "inch" || to === "in")) conv = val / 2.54;
			else if ((from === "inch" || from === "in") && to === "cm") conv = val * 2.54;

			// Weight
			else if (from === "kg" && (to === "lbs" || to === "lb")) conv = val * 2.20462;
			else if ((from === "lbs" || from === "lb") && to === "kg") conv = val / 2.20462;

			// Digital storage
			else if (from === "gb" && to === "mb") conv = val * 1024;
			else if (from === "mb" && to === "gb") conv = val / 1024;
			else if (from === "tb" && to === "gb") conv = val * 1024;
			else if (from === "gb" && to === "tb") conv = val / 1024;

			// Temp
			else if (from === "c" && to === "f") conv = (val * 9) / 5 + 32;
			else if (from === "f" && to === "c") conv = ((val - 32) * 5) / 9;

			if (conv !== null) {
				return {
					value: `${conv.toFixed(4).replace(/\.?0+$/, "")} ${unitLabel}`,
					isProgrammer: false
				};
			}
		}
	}

	// Safe Math evaluation
	try {
		// Clean and normalize expression
		let expr = trimmed
			// Normalize multiplication and division symbols
			.replace(/×/g, "*")
			.replace(/÷/g, "/")
			.replace(/:/g, "/")
			// Replace percentage e.g. "50% * 200" or "50% of 200"
			.replace(/\s+of\s+/gi, " * ")
			.replace(/(\d+(?:\.\d+)?)%/g, "(($1)/100)")
			// Replace decimal comma e.g. "10,5 + 2,5" -> "10.5 + 2.5"
			.replace(/(\d+),(\d+)/g, "$1.$2")
			// Replace multiplication 'x' or 'X' between digits or spaces like "10 x 5" or "10x5"
			.replace(/(\d+)\s*[xX]\s*(\d+)/g, "$1 * $2")
			.replace(/\^/g, "**")
			.replace(/\bpi\b/gi, "Math.PI")
			.replace(/\be\b/gi, "Math.E")
			.replace(/\bsqrt\(([^)]+)\)/gi, "Math.sqrt($1)")
			.replace(/\bcbrt\(([^)]+)\)/gi, "Math.cbrt($1)")
			.replace(/\bsin\(([^)]+)\)/gi, "Math.sin($1)")
			.replace(/\bcos\(([^)]+)\)/gi, "Math.cos($1)")
			.replace(/\btan\(([^)]+)\)/gi, "Math.tan($1)")
			.replace(/\blog\(([^)]+)\)/gi, "Math.log10($1)")
			.replace(/\bln\(([^)]+)\)/gi, "Math.log($1)")
			.replace(/\babs\(([^)]+)\)/gi, "Math.abs($1)")
			.replace(/\bround\(([^)]+)\)/gi, "Math.round($1)")
			.replace(/\bfloor\(([^)]+)\)/gi, "Math.floor($1)")
			.replace(/\bceil\(([^)]+)\)/gi, "Math.ceil($1)");

		// Check if expr only contains safe math characters
		if (/^[\d\s+\-*/%.(),><=Math.PIEsqrtincostanlogabedfr]+$/.test(expr)) {
			// eslint-disable-next-line no-new-func
			const fn = new Function(`return (${expr});`);
			const res = fn();
			if (typeof res === "number" && !isNaN(res) && isFinite(res)) {
				const isInt = Number.isInteger(res);
				return {
					value: isInt ? res : Number(res.toFixed(6)),
					hex: isInt && res >= 0 ? `0x${res.toString(16).toUpperCase()}` : undefined,
					bin: isInt && res >= 0 ? `0b${res.toString(2)}` : undefined,
					oct: isInt && res >= 0 ? `0o${res.toString(8)}` : undefined,
					isProgrammer: isInt && res >= 0
				};
			}
		}
	} catch {
		// Ignore parse errors while user is actively typing
	}

	return null;
};

interface AcademicOmniBarProps {
	onClose?: () => void;
	initialQuery?: string;
	onHasResultChange?: (hasResult: boolean) => void;
}

export const AcademicOmniBar: React.FC<AcademicOmniBarProps> = ({
	onClose,
	initialQuery = "",
	onHasResultChange
}) => {
	const [input, setInput] = useState(initialQuery);
	const [activeTab, setActiveTab] = useState<"omni" | "citations" | "base">("omni");
	const [isLoadingDoi, setIsLoadingDoi] = useState(false);
	const [citationResult, setCitationResult] = useState<CitationResult | null>(null);
	const [citationError, setCitationError] = useState<string | null>(null);
	const [copiedField, setCopiedField] = useState<string | null>(null);
	const inputRef = useRef<HTMLInputElement>(null);

	const mathResult = evaluateAcademicExpr(input, activeTab === "base");

	useEffect(() => {
		onHasResultChange?.(Boolean(mathResult || citationResult));
	}, [mathResult, citationResult, onHasResultChange]);

	useEffect(() => {
		if (inputRef.current) {
			inputRef.current.focus();
		}
	}, []);

	// Handle DOI fetch
	const fetchDoi = async (doi: string) => {
		setIsLoadingDoi(true);
		setCitationError(null);
		try {
			const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
				headers: {
					"User-Agent": "YukiAcademicAssistant/1.0 (mailto:yuki.desktop@local.internal)"
				}
			});
			if (!res.ok) {
				throw new Error(`Crossref API status: ${res.status}`);
			}
			const json = await res.json();
			const work = json.message as CrossrefWork;
			const formatted = formatCitations(work, doi);
			setCitationResult(formatted);
			setActiveTab("citations");
		} catch (err: any) {
			console.warn("Failed to fetch DOI metadata:", err);
			setCitationError("Gagal mengambil metadata Crossref. Mode offline: gunakan format manual.");
		} finally {
			setIsLoadingDoi(false);
		}
	};

	// Detect DOI paste or input change
	useEffect(() => {
		const doi = extractDOI(input);
		if (doi && !citationResult && !isLoadingDoi) {
			fetchDoi(doi);
		}
	}, [input]);

	const copyToClipboard = async (text: string, field: string) => {
		try {
			await navigator.clipboard.writeText(text);
			setCopiedField(field);
			setTimeout(() => setCopiedField(null), 1800);
		} catch (e) {
			console.error("Clipboard copy failed:", e);
		}
	};

	return (
		<div
			className="yuki-academic-omnibar"
			style={{
				display: "flex",
				flexDirection: "column",
				gap: "9px",
				padding: "10px 12px 12px 12px",
				backgroundColor: "rgba(15, 23, 42, 0.65)",
				backdropFilter: "blur(20px)",
				borderRadius: "14px",
				border: "1px solid rgba(255, 255, 255, 0.12)",
				color: "#f8fafc",
				width: "100%",
				boxSizing: "border-box",
				boxShadow: "0 8px 24px rgba(0, 0, 0, 0.4)"
			}}
		>
			{/* Top Bar: Tabs & Close */}
			<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
				<div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
					<button
						type="button"
						onClick={() => setActiveTab("omni")}
						style={{
							padding: "4px 10px",
							borderRadius: "8px",
							fontSize: "11px",
							fontWeight: 600,
							display: "flex",
							alignItems: "center",
							gap: "5px",
							border: "none",
							cursor: "pointer",
							backgroundColor: activeTab === "omni" ? "#38bdf8" : "rgba(255, 255, 255, 0.08)",
							color: activeTab === "omni" ? "#0f172a" : "#cbd5e1"
						}}
					>
						<Calculator size={12} />
						Math & Unit
					</button>

					<button
						type="button"
						onClick={() => setActiveTab("citations")}
						style={{
							padding: "4px 10px",
							borderRadius: "8px",
							fontSize: "11px",
							fontWeight: 600,
							display: "flex",
							alignItems: "center",
							gap: "5px",
							border: "none",
							cursor: "pointer",
							backgroundColor: activeTab === "citations" ? "#38bdf8" : "rgba(255, 255, 255, 0.08)",
							color: activeTab === "citations" ? "#0f172a" : "#cbd5e1"
						}}
					>
						<BookOpen size={12} />
						DOI & Sitasi
					</button>

					<button
						type="button"
						onClick={() => setActiveTab("base")}
						style={{
							padding: "4px 10px",
							borderRadius: "8px",
							fontSize: "11px",
							fontWeight: 600,
							display: "flex",
							alignItems: "center",
							gap: "5px",
							border: "none",
							cursor: "pointer",
							backgroundColor: activeTab === "base" ? "#38bdf8" : "rgba(255, 255, 255, 0.08)",
							color: activeTab === "base" ? "#0f172a" : "#cbd5e1"
						}}
					>
						<Binary size={12} />
						HEX/BIN/DEC
					</button>
				</div>

				{onClose && (
					<button
						type="button"
						onClick={onClose}
						style={{
							background: "transparent",
							border: "none",
							color: "rgba(255, 255, 255, 0.5)",
							cursor: "pointer",
							fontSize: "12px"
						}}
					>
						Esc
					</button>
				)}
			</div>

			{/* Main Omnibar Input */}
			<div style={{ position: "relative" }}>
				<input
					ref={inputRef}
					type="text"
					value={input}
					onChange={(e) => setInput(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter") {
							if (mathResult) {
								copyToClipboard(String(mathResult.value), "math");
							} else if (activeTab === "citations" && input.trim()) {
								fetchDoi(input);
							}
						}
					}}
					placeholder={
						activeTab === "citations"
							? "Tempel DOI (misal: 10.1038/s41586-020-2649-2)..."
							: activeTab === "base"
								? "Ketik angka DEC (1024), HEX (0x400), atau BIN (0b1010)..."
								: "Hitung matematika (10+10, sqrt(144) + 5^2), konversi satuan (100 km to mi), atau tempel DOI..."
					}
					style={{
						width: "100%",
						padding: "10px 14px",
						paddingRight: "36px",
						borderRadius: "10px",
						border: "1px solid rgba(56, 189, 248, 0.3)",
						backgroundColor: "rgba(2, 6, 23, 0.7)",
						color: "#ffffff",
						fontSize: "13px",
						outline: "none",
						boxSizing: "border-box"
					}}
				/>
				{isLoadingDoi && (
					<span
						style={{
							position: "absolute",
							right: "12px",
							top: "50%",
							transform: "translateY(-50%)",
							fontSize: "11px",
							color: "#38bdf8"
						}}
					>
						Mencari...
					</span>
				)}
			</div>

			{/* Output Shape Card (Always rendered, empty blue container when no results) */}
			<div
				className="academic-output-shape"
				style={{
					minHeight: "74px",
					padding: "12px 14px",
					borderRadius: "12px",
					backgroundColor: "rgba(15, 23, 42, 0.45)",
					border: "1.5px solid rgba(56, 189, 248, 0.35)",
					boxShadow: "0 4px 16px rgba(0, 0, 0, 0.35), inset 0 0 16px rgba(56, 189, 248, 0.05)",
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					transition: "all 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
					boxSizing: "border-box",
					width: "100%"
				}}
			>
				{/* Loading indicator */}
				{isLoadingDoi && (
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "8px",
							color: "#38bdf8",
							fontSize: "12px",
							fontWeight: 600
						}}
					>
						<Loader2 size={14} className="spin-icon" />
						<span>Mengambil metadata sitasi dari Crossref...</span>
					</div>
				)}

				{/* Math & Programmer / Base Conversion Result */}
				{!isLoadingDoi && mathResult && activeTab !== "citations" && (
					<div style={{ display: "flex", flexDirection: "column", gap: "8px", width: "100%" }}>
						<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
							<span style={{ fontSize: "11px", color: "#38bdf8", fontWeight: 600 }}>
								{mathResult.isProgrammer && activeTab === "base"
									? "Konversi Basis Angka:"
									: "Hasil Evaluasi:"}
							</span>
							<button
								type="button"
								onClick={() => copyToClipboard(String(mathResult.value), "math")}
								style={{
									background:
										copiedField === "math" ? "rgba(52, 211, 153, 0.2)" : "rgba(56, 189, 248, 0.15)",
									border: "1px solid rgba(56, 189, 248, 0.3)",
									borderRadius: "6px",
									padding: "3px 8px",
									color: copiedField === "math" ? "#34d399" : "#38bdf8",
									cursor: "pointer",
									display: "flex",
									alignItems: "center",
									gap: "4px",
									fontSize: "11px",
									fontWeight: 600,
									transition: "all 0.15s ease"
								}}
							>
								{copiedField === "math" ? <Check size={12} /> : <Copy size={12} />}
								{copiedField === "math" ? "Tersalin!" : "Salin (Enter)"}
							</button>
						</div>

						<div
							style={{
								fontSize: "22px",
								fontWeight: 800,
								color: "#38bdf8",
								letterSpacing: "0.5px"
							}}
						>
							= {mathResult.value}
						</div>

						{/* Programmer Base Conversions Grid */}
						{mathResult.isProgrammer && (
							<div
								style={{
									display: "grid",
									gridTemplateColumns: "repeat(3, 1fr)",
									gap: "6px",
									marginTop: "2px",
									paddingTop: "6px",
									borderTop: "1px solid rgba(255, 255, 255, 0.08)",
									fontSize: "11px"
								}}
							>
								{mathResult.hex && (
									<div
										onClick={() => copyToClipboard(mathResult.hex!, "hex")}
										style={{
											padding: "5px 8px",
											backgroundColor: "rgba(0, 0, 0, 0.4)",
											borderRadius: "6px",
											cursor: "pointer",
											border: "1px solid rgba(255, 255, 255, 0.06)"
										}}
										title="Klik untuk salin HEX"
									>
										<span
											style={{
												color: "rgba(255, 255, 255, 0.45)",
												display: "block",
												fontSize: "9.5px",
												fontWeight: 600
											}}
										>
											HEX
										</span>
										<span style={{ color: "#a5b4fc", fontFamily: "monospace", fontWeight: 600 }}>
											{mathResult.hex}
										</span>
									</div>
								)}
								{mathResult.bin && (
									<div
										onClick={() => copyToClipboard(mathResult.bin!, "bin")}
										style={{
											padding: "5px 8px",
											backgroundColor: "rgba(0, 0, 0, 0.4)",
											borderRadius: "6px",
											cursor: "pointer",
											border: "1px solid rgba(255, 255, 255, 0.06)"
										}}
										title="Klik untuk salin BIN"
									>
										<span
											style={{
												color: "rgba(255, 255, 255, 0.45)",
												display: "block",
												fontSize: "9.5px",
												fontWeight: 600
											}}
										>
											BIN
										</span>
										<span style={{ color: "#6ee7b7", fontFamily: "monospace", fontWeight: 600 }}>
											{mathResult.bin}
										</span>
									</div>
								)}
								{mathResult.oct && (
									<div
										onClick={() => copyToClipboard(mathResult.oct!, "oct")}
										style={{
											padding: "5px 8px",
											backgroundColor: "rgba(0, 0, 0, 0.4)",
											borderRadius: "6px",
											cursor: "pointer",
											border: "1px solid rgba(255, 255, 255, 0.06)"
										}}
										title="Klik untuk salin OCT"
									>
										<span
											style={{
												color: "rgba(255, 255, 255, 0.45)",
												display: "block",
												fontSize: "9.5px",
												fontWeight: 600
											}}
										>
											OCT
										</span>
										<span style={{ color: "#fcd34d", fontFamily: "monospace", fontWeight: 600 }}>
											{mathResult.oct}
										</span>
									</div>
								)}
							</div>
						)}
					</div>
				)}

				{/* Citation View */}
				{!isLoadingDoi && citationResult && (
					<div style={{ display: "flex", flexDirection: "column", gap: "8px", width: "100%" }}>
						<div>
							<div
								style={{ fontSize: "12.5px", fontWeight: 600, color: "#f8fafc", lineHeight: 1.3 }}
							>
								{citationResult.title}
							</div>
							<div
								style={{ fontSize: "11px", color: "rgba(255, 255, 255, 0.6)", marginTop: "2px" }}
							>
								{citationResult.authors} ({citationResult.year})
							</div>
						</div>

						{/* 3 Copy Action Buttons: APA, IEEE, BibTeX */}
						<div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
							<button
								type="button"
								onClick={() => copyToClipboard(citationResult.apa, "apa")}
								style={{
									padding: "6px 8px",
									borderRadius: "8px",
									backgroundColor: copiedField === "apa" ? "#10b981" : "rgba(56, 189, 248, 0.15)",
									color: copiedField === "apa" ? "#ffffff" : "#38bdf8",
									border: "1px solid rgba(56, 189, 248, 0.3)",
									fontSize: "10.5px",
									fontWeight: 600,
									cursor: "pointer",
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
									gap: "5px"
								}}
							>
								{copiedField === "apa" ? <Check size={11} /> : <Copy size={11} />}
								Copy APA 7
							</button>

							<button
								type="button"
								onClick={() => copyToClipboard(citationResult.ieee, "ieee")}
								style={{
									padding: "6px 8px",
									borderRadius: "8px",
									backgroundColor: copiedField === "ieee" ? "#10b981" : "rgba(99, 102, 241, 0.15)",
									color: copiedField === "ieee" ? "#ffffff" : "#a5b4fc",
									border: "1px solid rgba(99, 102, 241, 0.3)",
									fontSize: "10.5px",
									fontWeight: 600,
									cursor: "pointer",
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
									gap: "5px"
								}}
							>
								{copiedField === "ieee" ? <Check size={11} /> : <Copy size={11} />}
								Copy IEEE
							</button>

							<button
								type="button"
								onClick={() => copyToClipboard(citationResult.bibtex, "bibtex")}
								style={{
									padding: "6px 8px",
									borderRadius: "8px",
									backgroundColor:
										copiedField === "bibtex" ? "#10b981" : "rgba(245, 158, 11, 0.15)",
									color: copiedField === "bibtex" ? "#ffffff" : "#fcd34d",
									border: "1px solid rgba(245, 158, 11, 0.3)",
									fontSize: "10.5px",
									fontWeight: 600,
									cursor: "pointer",
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
									gap: "5px"
								}}
							>
								{copiedField === "bibtex" ? <Check size={11} /> : <Copy size={11} />}
								Copy BibTeX
							</button>
						</div>
					</div>
				)}

				{/* Citation Error */}
				{!isLoadingDoi && citationError && (
					<div style={{ fontSize: "11px", color: "#f87171", padding: "2px 4px" }}>
						{citationError}
					</div>
				)}
			</div>
		</div>
	);
};
