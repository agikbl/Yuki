import { invoke } from "@tauri-apps/api/core";
import mammoth from "mammoth";
import {
	Document,
	Paragraph,
	TextRun,
	HeadingLevel,
	PageBreak,
	Packer,
	AlignmentType,
	Table,
	TableRow,
	TableCell,
	WidthType
} from "docx";
import { jsPDF } from "jspdf";
// Polyfill Promise.try jika runtime webview belum mendukungnya
if (typeof (Promise as any).try !== "function") {
	(Promise as any).try = function (fn: (...args: any[]) => any, ...args: any[]) {
		return new Promise((resolve) => resolve(fn(...args)));
	};
}

import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

// Setup worker URL if available, or fallback to inline
try {
	// @ts-ignore
	import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")
		.then((worker) => {
			if (worker && worker.default) {
				pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
			}
		})
		.catch(() => {});
} catch {
	// Ignore worker load issues
}

export type SupportedFormat = "pdf" | "docx" | "md";

export interface ConversionTarget {
	format: SupportedFormat;
	label: string;
	isPrimary: boolean;
}

export function getFileFormat(filePath: string): SupportedFormat | null {
	const ext = filePath.split(".").pop()?.toLowerCase() || "";
	if (ext === "pdf") return "pdf";
	if (ext === "docx" || ext === "doc") return "docx";
	if (ext === "md" || ext === "markdown") return "md";
	return null;
}

export function getTargetFormats(format: SupportedFormat): ConversionTarget[] {
	switch (format) {
		case "docx":
			return [
				{ format: "pdf", label: "Convert to PDF", isPrimary: true },
				{ format: "md", label: "Convert to MD", isPrimary: false }
			];
		case "pdf":
			return [
				{ format: "docx", label: "Convert to Word", isPrimary: true },
				{ format: "md", label: "Convert to MD", isPrimary: false }
			];
		case "md":
			return [
				{ format: "pdf", label: "Convert to PDF", isPrimary: true },
				{ format: "docx", label: "Convert to Word", isPrimary: false }
			];
	}
}

/**
 * Menghasilkan path keluaran di direktori yang sama dengan berkas sumber tanpa suffix '_yuki'
 * Contoh: 'C:/Dokumen/Kuliah/Semester 3/makalah.pdf' -> 'C:/Dokumen/Kuliah/Semester 3/makalah.docx'
 */
export async function generateOutputPath(inputPath: string, targetExt: string): Promise<string> {
	const isWindowsBackslash = inputPath.includes("\\");
	const normalized = inputPath.replace(/\\/g, "/");
	const parts = normalized.split("/");
	const originalFileName = parts.pop() || "converted";
	const baseDir = parts.join("/");

	const lastDot = originalFileName.lastIndexOf(".");
	const baseName = lastDot > 0 ? originalFileName.slice(0, lastDot) : originalFileName;
	const ext = targetExt === "docx" ? "docx" : targetExt === "pdf" ? "pdf" : "md";

	const outputFileName = `${baseName}.${ext}`;
	const rawOutput = baseDir ? `${baseDir}/${outputFileName}` : outputFileName;

	return isWindowsBackslash ? rawOutput.replace(/\//g, "\\") : rawOutput;
}

// --- CONVERSION ENGINES ---

// 1. DOCX -> MD
async function docxToMarkdown(bytes: Uint8Array): Promise<string> {
	const mammothAny = mammoth as any;
	const result = await mammothAny.convertToMarkdown({ arrayBuffer: bytes.buffer as ArrayBuffer });
	return result.value || "";
}

// Fallback jika rendering visual DOM gagal
function fallbackTextToPdf(rawText: string): Uint8Array {
	const doc = new jsPDF({
		orientation: "portrait",
		unit: "pt",
		format: "a4"
	});

	const pageWidth = doc.internal.pageSize.getWidth();
	const pageHeight = doc.internal.pageSize.getHeight();
	const margin = 50;
	const maxWidth = pageWidth - margin * 2;
	const lineHeight = 18;

	doc.setFont("helvetica", "normal");
	doc.setFontSize(11);
	doc.setTextColor(33, 33, 33);

	const lines = rawText.split(/\r?\n/);
	let y = margin;

	for (const rawLine of lines) {
		if (!rawLine.trim()) {
			y += lineHeight * 0.8;
			continue;
		}
		const wrapped = doc.splitTextToSize(rawLine, maxWidth);
		for (const segment of wrapped) {
			if (y + lineHeight > pageHeight - margin) {
				doc.addPage();
				y = margin;
			}
			doc.text(segment, margin, y);
			y += lineHeight;
		}
	}

	return new Uint8Array(doc.output("arraybuffer"));
}

// 2. DOCX -> PDF (Rich Visual: Tables, Images, Headings, and Auto-Paging)
async function docxToPdf(bytes: Uint8Array): Promise<Uint8Array> {
	const mammothAny = mammoth as any;
	let htmlBody = "";
	let rawTextFallback = "";

	try {
		// Ekstrak HTML lengkap dengan gambar inline Base64 Data URI
		const htmlResult = await mammothAny.convertToHtml(
			{ arrayBuffer: bytes.buffer as ArrayBuffer },
			{
				convertImage: mammothAny.images ? mammothAny.images.dataUri : undefined
			}
		);
		htmlBody = htmlResult.value || "";
	} catch (err) {
		console.warn("[converter] Mammoth convertToHtml error:", err);
	}

	// Jika convertToHtml gagal, ambil teks polos
	if (!htmlBody.trim()) {
		try {
			const textResult = await mammothAny.extractRawText({
				arrayBuffer: bytes.buffer as ArrayBuffer
			});
			rawTextFallback = textResult.value || "";
		} catch {}
		return fallbackTextToPdf(rawTextFallback);
	}

	// Buat DOM sandbox terisolasi untuk rendering visual dokumen
	const sandbox = document.createElement("div");
	sandbox.id = "yuki-docx-sandbox";
	sandbox.style.position = "absolute";
	sandbox.style.left = "0";
	sandbox.style.top = "0";
	sandbox.style.width = "794px";
	sandbox.style.opacity = "0.01";
	sandbox.style.pointerEvents = "none"; // Lebar standar A4 pada 96 DPI
	sandbox.style.background = "#ffffff";
	sandbox.style.color = "#111827";
	sandbox.style.fontFamily =
		"'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif";
	sandbox.style.fontSize = "13.5px";
	sandbox.style.lineHeight = "1.65";
	sandbox.style.padding = "48px 56px";
	sandbox.style.boxSizing = "border-box";
	sandbox.style.zIndex = "-99999";

	const styles = `
    <style>
      #yuki-docx-sandbox * { box-sizing: border-box; }
      #yuki-docx-sandbox h1 { font-size: 22px; font-weight: 700; color: #111827; margin: 22px 0 10px; border-bottom: 1.5px solid #e5e7eb; padding-bottom: 6px; }
      #yuki-docx-sandbox h2 { font-size: 18px; font-weight: 600; color: #1f2937; margin: 18px 0 8px; }
      #yuki-docx-sandbox h3 { font-size: 15px; font-weight: 600; color: #374151; margin: 14px 0 6px; }
      #yuki-docx-sandbox p { margin: 8px 0; text-align: justify; word-break: break-word; }
      #yuki-docx-sandbox ul, #yuki-docx-sandbox ol { margin: 8px 0; padding-left: 24px; }
      #yuki-docx-sandbox li { margin: 4px 0; }
      #yuki-docx-sandbox table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 12.5px; page-break-inside: avoid; }
      #yuki-docx-sandbox th, #yuki-docx-sandbox td { border: 1px solid #9ca3af; padding: 8px 10px; vertical-align: top; }
      #yuki-docx-sandbox th { background-color: #f3f4f6; font-weight: 600; color: #111827; }
      #yuki-docx-sandbox tr:nth-child(even) td { background-color: #f9fafb; }
      #yuki-docx-sandbox img { max-width: 100%; height: auto; display: block; margin: 16px auto; border-radius: 4px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
      #yuki-docx-sandbox blockquote { border-left: 3px solid #00E5FF; padding-left: 12px; color: #4b5563; margin: 12px 0; font-style: italic; }
      #yuki-docx-sandbox strong { font-weight: 600; color: #111827; }
    </style>
  `;

	sandbox.innerHTML = styles + htmlBody;
	document.body.appendChild(sandbox);

	try {
		// Tunggu gambar inline selesai dimuat
		const images = Array.from(sandbox.querySelectorAll("img"));
		if (images.length > 0) {
			await Promise.all(
				images.map((img) =>
					img.complete
						? Promise.resolve()
						: new Promise((r) => {
								img.onload = () => r(null);
								img.onerror = () => r(null);
								setTimeout(r, 600);
							})
				)
			);
		}

		const doc = new jsPDF({
			orientation: "portrait",
			unit: "pt",
			format: "a4"
		});

		await new Promise<void>((resolve) => {
			doc.html(sandbox, {
				callback: () => resolve(),
				html2canvas: {
					scale: 1.5,
					useCORS: true,
					logging: false
				},
				x: 36,
				y: 36,
				width: 523,
				windowWidth: 794,
				autoPaging: "text"
			});
		});

		const pdfOutput = doc.output("arraybuffer");
		return new Uint8Array(pdfOutput);
	} catch (renderErr) {
		console.error("[converter] HTML to PDF rendering failed, falling back to raw text:", renderErr);
		return fallbackTextToPdf(htmlBody.replace(/<[^>]+>/g, " "));
	} finally {
		if (sandbox.parentNode) {
			sandbox.parentNode.removeChild(sandbox);
		}
	}
}

// 3. MD -> DOCX
async function markdownToDocx(mdText: string): Promise<Uint8Array> {
	const lines = mdText.split(/\r?\n/);
	const paragraphs: Paragraph[] = [];

	for (const line of lines) {
		const trimmed = line.trim();
		if (!trimmed) {
			paragraphs.push(new Paragraph({ text: "" }));
			continue;
		}

		if (trimmed.startsWith("# ")) {
			paragraphs.push(
				new Paragraph({
					text: trimmed.slice(2),
					heading: HeadingLevel.HEADING_1
				})
			);
		} else if (trimmed.startsWith("## ")) {
			paragraphs.push(
				new Paragraph({
					text: trimmed.slice(3),
					heading: HeadingLevel.HEADING_2
				})
			);
		} else if (trimmed.startsWith("### ")) {
			paragraphs.push(
				new Paragraph({
					text: trimmed.slice(4),
					heading: HeadingLevel.HEADING_3
				})
			);
		} else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
			paragraphs.push(
				new Paragraph({
					children: [new TextRun({ text: "•  " + trimmed.slice(2) })]
				})
			);
		} else if (/^\d+\.\s/.test(trimmed)) {
			paragraphs.push(
				new Paragraph({
					text: trimmed
				})
			);
		} else if (trimmed.startsWith("> ")) {
			paragraphs.push(
				new Paragraph({
					children: [new TextRun({ text: trimmed.slice(2), italics: true })]
				})
			);
		} else {
			paragraphs.push(
				new Paragraph({
					children: [new TextRun({ text: line })]
				})
			);
		}
	}

	const doc = new Document({
		sections: [
			{
				properties: {},
				children: paragraphs.length > 0 ? paragraphs : [new Paragraph({ text: "" })]
			}
		]
	});

	const arrayBuffer = await Packer.toArrayBuffer(doc);
	return new Uint8Array(arrayBuffer);
}

// 4. MD -> PDF
async function markdownToPdf(mdText: string): Promise<Uint8Array> {
	const doc = new jsPDF({
		orientation: "portrait",
		unit: "pt",
		format: "a4"
	});

	const pageWidth = doc.internal.pageSize.getWidth();
	const pageHeight = doc.internal.pageSize.getHeight();
	const margin = 50;
	const maxWidth = pageWidth - margin * 2;

	let y = margin;
	const lines = mdText.split(/\r?\n/);

	for (const line of lines) {
		const trimmed = line.trim();
		if (!trimmed) {
			y += 12;
			continue;
		}

		let fontSize = 11;
		let isBold = false;
		let textToRender = trimmed;

		if (trimmed.startsWith("# ")) {
			fontSize = 20;
			isBold = true;
			textToRender = trimmed.slice(2);
			y += 6;
		} else if (trimmed.startsWith("## ")) {
			fontSize = 15;
			isBold = true;
			textToRender = trimmed.slice(3);
			y += 4;
		} else if (trimmed.startsWith("### ")) {
			fontSize = 13;
			isBold = true;
			textToRender = trimmed.slice(4);
			y += 2;
		} else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
			textToRender = "•  " + trimmed.slice(2);
		}

		doc.setFont("helvetica", isBold ? "bold" : "normal");
		doc.setFontSize(fontSize);
		doc.setTextColor(isBold ? 17 : 55, isBold ? 24 : 65, isBold ? 39 : 81);

		const wrapped = doc.splitTextToSize(textToRender, maxWidth);
		for (const segment of wrapped) {
			if (y + fontSize * 1.4 > pageHeight - margin) {
				doc.addPage();
				y = margin;
			}
			doc.text(segment, margin, y);
			y += fontSize * 1.4;
		}
		y += 4;
	}

	const pdfOutput = doc.output("arraybuffer");
	return new Uint8Array(pdfOutput);
}

// 5. PDF -> MD
async function pdfToMarkdown(pdfBytes: Uint8Array): Promise<string> {
	const loadingTask = (pdfjsLib as any).getDocument({
		data: pdfBytes,
		useWorkerFetch: false,
		useSystemFonts: true
	});
	const pdfDoc = await loadingTask.promise;
	const numPages = pdfDoc.numPages;
	const pagesText: string[] = [];

	for (let pageNum = 1; pageNum <= numPages; pageNum++) {
		const page = await pdfDoc.getPage(pageNum);
		const textContent = await page.getTextContent();
		let pageStr = "";
		let lastY: number | null = null;

		for (const item of textContent.items) {
			if ("str" in item) {
				const textItem = item as { str: string; transform: number[] };
				const currentY = textItem.transform[5];

				if (lastY !== null && Math.abs(currentY - lastY) > 8) {
					pageStr += "\n";
				} else if (pageStr.length > 0 && !pageStr.endsWith(" ") && !pageStr.endsWith("\n")) {
					pageStr += " ";
				}

				pageStr += textItem.str;
				lastY = currentY;
			}
		}

		pagesText.push(pageStr.trim());
	}

	return pagesText.join("\n\n---\n\n");
}

// 6. PDF -> DOCX (High-Fidelity Structured Word Document Generation)
async function pdfToDocx(pdfBytes: Uint8Array): Promise<Uint8Array> {
	const loadingTask = (pdfjsLib as any).getDocument({
		data: pdfBytes,
		useWorkerFetch: false,
		useSystemFonts: true
	});

	const pdfDoc = await loadingTask.promise;
	const docElements: (Paragraph | Table)[] = [];

	for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
		const page = await pdfDoc.getPage(pageNum);
		const viewport = page.getViewport({ scale: 1.0 });
		const pageWidth = viewport.width || 595.3;
		const textContent = await page.getTextContent();

		// Kelompokkan teks berdasarkan baris Y
		const lineMap = new Map<number, any[]>();
		for (const item of textContent.items) {
			if ("str" in item) {
				const textItem = item as {
					str: string;
					transform: number[];
					width?: number;
					fontName?: string;
					height?: number;
				};
				const y = Math.round(textItem.transform[5] / 3.5) * 3.5; // Toleransi vertikal baris
				if (!lineMap.has(y)) {
					lineMap.set(y, []);
				}
				lineMap.get(y)!.push(textItem);
			}
		}

		// Urutkan baris dari atas ke bawah (Y menurun di PDF)
		const sortedYs = Array.from(lineMap.keys()).sort((a, b) => b - a);

		let lineIdx = 0;
		while (lineIdx < sortedYs.length) {
			const y = sortedYs[lineIdx];
			const items = lineMap.get(y)!;
			items.sort((a, b) => a.transform[4] - b.transform[4]);

			// Deteksi multi-kolom / tabel sederhana
			const columns: string[] = [];
			let currentColText = "";
			let lastItemX = items[0]?.transform[4] ?? 0;
			let lastItemWidth = items[0]?.width || (items[0] ? items[0].str.length * 5 : 0);

			for (const it of items) {
				const itemX = it.transform[4];
				if (currentColText.length > 0 && itemX - (lastItemX + lastItemWidth) > 35) {
					columns.push(currentColText.trim());
					currentColText = it.str;
				} else {
					if (
						currentColText.length > 0 &&
						!currentColText.endsWith(" ") &&
						!it.str.startsWith(" ")
					) {
						currentColText += " ";
					}
					currentColText += it.str;
				}
				lastItemX = itemX;
				lastItemWidth = it.width || it.str.length * 5;
			}
			if (currentColText.trim()) {
				columns.push(currentColText.trim());
			}

			// Jika baris ini dan baris berikutnya membentuk tabel (>= 2 kolom konsisten)
			if (columns.length >= 2 && columns.length <= 8) {
				const tableRowsData: string[][] = [columns];
				let nextIdx = lineIdx + 1;
				while (nextIdx < sortedYs.length) {
					const nextY = sortedYs[nextIdx];
					const nextItems = lineMap.get(nextY)!;
					nextItems.sort((a, b) => a.transform[4] - b.transform[4]);

					const nextCols: string[] = [];
					let nextColText = "";
					let nLastX = nextItems[0]?.transform[4] ?? 0;
					let nLastW = nextItems[0]?.width || (nextItems[0] ? nextItems[0].str.length * 5 : 0);

					for (const it of nextItems) {
						const ix = it.transform[4];
						if (nextColText.length > 0 && ix - (nLastX + nLastW) > 35) {
							nextCols.push(nextColText.trim());
							nextColText = it.str;
						} else {
							if (nextColText.length > 0 && !nextColText.endsWith(" ") && !it.str.startsWith(" ")) {
								nextColText += " ";
							}
							nextColText += it.str;
						}
						nLastX = ix;
						nLastW = it.width || it.str.length * 5;
					}
					if (nextColText.trim()) nextCols.push(nextColText.trim());

					if (nextCols.length >= 2 && Math.abs(nextCols.length - columns.length) <= 1) {
						tableRowsData.push(nextCols);
						nextIdx++;
					} else {
						break;
					}
				}

				if (tableRowsData.length >= 2) {
					const maxCols = Math.max(...tableRowsData.map((r) => r.length));
					const colWidthPercent = Math.floor(100 / maxCols);

					const tableRows = tableRowsData.map((row, rIdx) => {
						const cells = [];
						for (let c = 0; c < maxCols; c++) {
							const cellText = row[c] || "";
							cells.push(
								new TableCell({
									width: { size: colWidthPercent, type: WidthType.PERCENTAGE },
									shading: rIdx === 0 ? { fill: "F3F4F6" } : undefined,
									children: [
										new Paragraph({
											children: [new TextRun({ text: cellText, bold: rIdx === 0, size: 20 })],
											spacing: { before: 60, after: 60 }
										})
									]
								})
							);
						}
						return new TableRow({ children: cells });
					});

					docElements.push(
						new Table({
							rows: tableRows,
							width: { size: 100, type: WidthType.PERCENTAGE }
						})
					);

					lineIdx = nextIdx;
					continue;
				}
			}

			// Baris teks biasa
			let fullLine = "";
			for (const it of items) {
				if (fullLine.length > 0 && !fullLine.endsWith(" ") && !it.str.startsWith(" ")) {
					fullLine += " ";
				}
				fullLine += it.str;
			}

			const trimmed = fullLine.trim();
			if (!trimmed) {
				lineIdx++;
				continue;
			}

			const minX = items[0].transform[4];
			const lastItem = items[items.length - 1];
			const maxX = lastItem.transform[4] + (lastItem.width || lastItem.str.length * 5.5);
			const lineWidth = maxX - minX;

			let alignment: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT;
			if (lineWidth < pageWidth * 0.75 && Math.abs((minX + maxX) / 2 - pageWidth / 2) < 45) {
				alignment = AlignmentType.CENTER;
			} else if (minX > pageWidth * 0.45 && maxX > pageWidth - 100) {
				alignment = AlignmentType.RIGHT;
			} else if (minX < 115 && maxX > pageWidth - 115 && lineWidth > pageWidth * 0.65) {
				alignment = AlignmentType.JUSTIFIED;
			}

			const maxFontSize = Math.max(
				...items.map((it: any) =>
					Math.round(Math.abs(it.transform[0]) || Math.abs(it.transform[3]) || 11)
				)
			);
			const isBold = items.some((it: any) => {
				const fn = (it.fontName || "").toLowerCase();
				return fn.includes("bold") || fn.includes("black") || fn.includes("heavy");
			});

			const isHeading =
				maxFontSize >= 15 ||
				(trimmed.length < 80 &&
					(trimmed === trimmed.toUpperCase() ||
						trimmed.startsWith("BAB ") ||
						trimmed.startsWith("DAFTAR ")));

			if (isHeading) {
				docElements.push(
					new Paragraph({
						children: [
							new TextRun({ text: trimmed, bold: true, size: Math.max(maxFontSize * 2, 26) })
						],
						heading: maxFontSize >= 18 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
						alignment,
						spacing: { before: 240, after: 120 }
					})
				);
			} else if (
				trimmed.startsWith("- ") ||
				trimmed.startsWith("• ") ||
				trimmed.startsWith("* ") ||
				/^\d+\.\s/.test(trimmed)
			) {
				docElements.push(
					new Paragraph({
						children: [
							new TextRun({ text: trimmed, size: Math.max(maxFontSize * 2, 22), bold: isBold })
						],
						alignment: AlignmentType.LEFT,
						spacing: { after: 60 }
					})
				);
			} else {
				docElements.push(
					new Paragraph({
						children: [
							new TextRun({
								text: trimmed,
								font: "Calibri",
								size: Math.max(maxFontSize * 2, 22),
								bold: isBold
							})
						],
						alignment,
						spacing: { after: 100 }
					})
				);
			}

			lineIdx++;
		}

		// Sisipkan PageBreak di setiap akhir halaman PDF
		if (pageNum < pdfDoc.numPages) {
			docElements.push(
				new Paragraph({
					children: [new PageBreak()]
				})
			);
		}
	}

	const wordDoc = new Document({
		sections: [
			{
				properties: {
					page: {
						margin: {
							top: 1440,
							bottom: 1440,
							left: 1440,
							right: 1440
						}
					}
				},
				children: docElements.length > 0 ? docElements : [new Paragraph({ text: "" })]
			}
		]
	});

	const arrayBuffer = await Packer.toArrayBuffer(wordDoc);
	return new Uint8Array(arrayBuffer);
}

// --- MAIN EXPORTED CONVERT FUNCTION ---

export async function convertFile(
	inputPath: string,
	targetFormat: SupportedFormat
): Promise<{ success: boolean; outputPath?: string; error?: string }> {
	try {
		const sourceFormat = getFileFormat(inputPath);
		if (!sourceFormat) {
			return { success: false, error: "Format file sumber tidak didukung." };
		}
		if (sourceFormat === targetFormat) {
			return { success: false, error: "Format sumber dan target sama." };
		}

		// Tentukan path tujuan di direktori yang sama dengan berkas asal (tanpa akhiran '_yuki')
		const outputPath = await generateOutputPath(inputPath, targetFormat);

		// Baca file input
		const rawBytes = await invoke<number[]>("read_file_binary", { path: inputPath });
		const inputBytes = new Uint8Array(rawBytes);

		let outputBytes: Uint8Array | null = null;
		let outputText: string | null = null;

		if (sourceFormat === "docx" && targetFormat === "md") {
			outputText = await docxToMarkdown(inputBytes);
		} else if (sourceFormat === "docx" && targetFormat === "pdf") {
			try {
				const nativeRes = await invoke<string>("convert_docx_to_pdf_native", {
					inputPath,
					outputPath
				});
				if (nativeRes) {
					return { success: true, outputPath: nativeRes };
				}
			} catch (nativeErr) {
				console.warn("[converter] Native Word COM conversion failed, using fallback:", nativeErr);
				outputBytes = await docxToPdf(inputBytes);
			}
		} else if (sourceFormat === "md" && targetFormat === "docx") {
			const text = new TextDecoder("utf-8").decode(inputBytes);
			outputBytes = await markdownToDocx(text);
		} else if (sourceFormat === "md" && targetFormat === "pdf") {
			const text = new TextDecoder("utf-8").decode(inputBytes);
			outputBytes = await markdownToPdf(text);
		} else if (sourceFormat === "pdf" && targetFormat === "md") {
			outputText = await pdfToMarkdown(inputBytes);
		} else if (sourceFormat === "pdf" && targetFormat === "docx") {
			try {
				const nativeRes = await invoke<string>("convert_pdf_to_docx_native", {
					inputPath,
					outputPath
				});
				if (nativeRes) {
					return { success: true, outputPath: nativeRes };
				}
			} catch (nativeErr) {
				console.warn("[converter] Native 1:1 PDF to DOCX failed, using fallback:", nativeErr);
				outputBytes = await pdfToDocx(inputBytes);
			}
		} else {
			return {
				success: false,
				error: `Konversi dari .${sourceFormat} ke .${targetFormat} belum didukung.`
			};
		}

		// Tulis hasil ke disk di lokasi outputPath
		if (outputText !== null) {
			await invoke("write_text_file", { path: outputPath, content: outputText });
		} else if (outputBytes !== null) {
			await invoke("write_file_binary", { path: outputPath, data: Array.from(outputBytes) });
		}

		return { success: true, outputPath };
	} catch (err: any) {
		console.error("[converter] Failed to convert file:", err);
		return {
			success: false,
			error: err?.message || String(err) || "Gagal melakukan konversi file."
		};
	}
}

// --- PDF COMPRESSION ENGINE ---

/**
 * Kompresi PDF secara lokal menggunakan canvas rasterization & JPEG stream encoding.
 * Mereduksi ukuran PDF besar (gambar/scan kuliah) hingga 60-80% untuk memenuhi kuota LMS portal kampus (<5MB).
 */
export async function compressPdf(
	bytes: Uint8Array,
	preset: "lms" | "high" = "lms"
): Promise<Uint8Array> {
	const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
	const pdfDoc = await loadingTask.promise;
	const numPages = pdfDoc.numPages;

	const doc = new jsPDF({
		orientation: "portrait",
		unit: "pt",
		format: "a4",
		compress: true
	});

	const targetWidth = 595.28; // A4 standard width in pt
	const targetHeight = 841.89; // A4 standard height in pt

	const scale = preset === "lms" ? 1.25 : 1.5;
	const quality = preset === "lms" ? 0.65 : 0.8;

	for (let pageNum = 1; pageNum <= numPages; pageNum++) {
		const page = await pdfDoc.getPage(pageNum);
		const viewport = page.getViewport({ scale });

		const canvas = document.createElement("canvas");
		canvas.width = Math.floor(viewport.width);
		canvas.height = Math.floor(viewport.height);

		const ctx = canvas.getContext("2d", { alpha: false });
		if (!ctx) continue;

		ctx.fillStyle = "#ffffff";
		ctx.fillRect(0, 0, canvas.width, canvas.height);

		const renderContext = {
			canvasContext: ctx,
			viewport: viewport
		};

		await page.render(renderContext as any).promise;

		const imgData = canvas.toDataURL("image/jpeg", quality);

		if (pageNum > 1) {
			doc.addPage("a4", "portrait");
		}

		doc.addImage(imgData, "JPEG", 0, 0, targetWidth, targetHeight, undefined, "FAST");
	}

	const arrayBuffer = doc.output("arraybuffer");
	return new Uint8Array(arrayBuffer);
}

export async function compressFile(
	inputPath: string,
	preset: "lms" | "high" = "lms"
): Promise<{
	success: boolean;
	outputPath?: string;
	originalSize: number;
	compressedSize: number;
	error?: string;
}> {
	try {
		const isWindowsBackslash = inputPath.includes("\\");
		const normalized = inputPath.replace(/\\/g, "/");
		const parts = normalized.split("/");
		const originalFileName = parts.pop() || "compressed.pdf";
		const baseDir = parts.join("/");

		const lastDot = originalFileName.lastIndexOf(".");
		const baseName = lastDot > 0 ? originalFileName.slice(0, lastDot) : originalFileName;
		const outputFileName = `${baseName}_compressed.pdf`;
		const rawOutput = baseDir ? `${baseDir}/${outputFileName}` : outputFileName;
		const outputPath = isWindowsBackslash ? rawOutput.replace(/\//g, "\\") : rawOutput;

		// Read input binary
		const rawBytes = await invoke<number[]>("read_file_binary", { path: inputPath });
		const inputBytes = new Uint8Array(rawBytes);
		const originalSize = inputBytes.byteLength;

		// Execute compression
		const compressedBytes = await compressPdf(inputBytes, preset);
		const compressedSize = compressedBytes.byteLength;

		// Write compressed PDF to disk
		await invoke("write_file_binary", { path: outputPath, data: Array.from(compressedBytes) });

		return {
			success: true,
			outputPath,
			originalSize,
			compressedSize
		};
	} catch (err: any) {
		console.error("[converter] Failed to compress PDF:", err);
		return {
			success: false,
			originalSize: 0,
			compressedSize: 0,
			error: err?.message || String(err) || "Gagal mengompresi PDF."
		};
	}
}
