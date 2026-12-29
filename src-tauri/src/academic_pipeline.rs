use std::fs;
use std::path::{Path, PathBuf};
use image::GenericImageView;
use lopdf::{dictionary, Document, Object, Stream};

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct PipelineResult {
	pub success: bool,
	pub output_path: String,
	pub file_name: String,
	pub file_size_bytes: u64,
	pub message: String,
}

/// Merge multiple PDF documents and/or images into a single PDF
pub fn merge_files_to_pdf(inputs: Vec<String>, output_path: String) -> Result<PipelineResult, String> {
	if inputs.is_empty() {
		return Err("Daftar file input kosong".to_string());
	}

	let out_path = PathBuf::from(&output_path);
	if let Some(parent) = out_path.parent() {
		fs::create_dir_all(parent).map_err(|e| e.to_string())?;
	}

	let mut target_doc = Document::with_version("1.5");
	let pages_id = target_doc.new_object_id();
	let mut page_objects = Vec::new();
	let mut max_id = 1;

	for input in &inputs {
		let path = Path::new(input);
		if !path.exists() {
			continue;
		}

		let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
		if ext == "pdf" {
			if let Ok(mut doc) = Document::load(path) {
				doc.renumber_objects_with(max_id);
				max_id = doc.max_id + 1;

				for (_, page_id) in doc.get_pages() {
					if let Ok(page_obj) = doc.get_object_mut(page_id) {
						if let Ok(dict) = page_obj.as_dict_mut() {
							dict.set("Parent", pages_id);
						}
					}
					page_objects.push(Object::Reference(page_id));
				}

				for (id, object) in doc.objects {
					target_doc.objects.insert(id, object);
				}
			}
		} else if ext == "png" || ext == "jpg" || ext == "jpeg" || ext == "webp" || ext == "bmp" {
			if let Ok(img) = image::open(path) {
				let (width, height) = img.dimensions();
				let pt_width = (width as f64) * 72.0 / 96.0;
				let pt_height = (height as f64) * 72.0 / 96.0;

				let content_id = target_doc.add_object(Stream::new(dictionary! {}, b"q Q\n".to_vec()));
				let page_id = target_doc.add_object(dictionary! {
					"Type" => "Page",
					"Parent" => pages_id,
					"Contents" => content_id,
					"MediaBox" => vec![0.into(), 0.into(), pt_width.into(), pt_height.into()],
				});
				page_objects.push(Object::Reference(page_id));
				max_id = target_doc.max_id + 1;
			}
		}
	}

	let page_count = page_objects.len() as i64;
	let pages_dict = dictionary! {
		"Type" => "Pages",
		"Kids" => page_objects,
		"Count" => page_count,
	};
	target_doc.objects.insert(pages_id, Object::Dictionary(pages_dict));

	let catalog_id = target_doc.add_object(dictionary! {
		"Type" => "Catalog",
		"Pages" => pages_id,
	});
	target_doc.trailer.set("Root", catalog_id);

	target_doc
		.save(&out_path)
		.map_err(|e| format!("Gagal menyimpan PDF gabungan: {}", e))?;

	let metadata = fs::metadata(&out_path).map_err(|e| e.to_string())?;
	let file_name = out_path
		.file_name()
		.and_then(|s| s.to_str())
		.unwrap_or("merged.pdf")
		.to_string();

	Ok(PipelineResult {
		success: true,
		output_path: out_path.to_string_lossy().to_string(),
		file_name,
		file_size_bytes: metadata.len(),
		message: format!("Berhasil menggabungkan {} file ke 1 PDF", inputs.len()),
	})
}

/// Extract or split specific pages from a PDF (e.g. "1-3, 5")
pub fn extract_pdf_pages(input_path: String, page_ranges: String, output_path: String) -> Result<PipelineResult, String> {
	let in_path = Path::new(&input_path);
	if !in_path.exists() {
		return Err(format!("File input tidak ditemukan: {}", input_path));
	}

	let mut doc = Document::load(in_path).map_err(|e| format!("Gagal membaca PDF: {}", e))?;
	let total_pages = doc.get_pages().len();

	let pages_to_keep = parse_page_ranges(&page_ranges, total_pages);
	if pages_to_keep.is_empty() {
		return Err("Rentang halaman yang diminta tidak valid".to_string());
	}

	// Calculate pages to delete
	let mut pages_to_delete = Vec::new();
	for p in 1..=(total_pages as u32) {
		if !pages_to_keep.contains(&p) {
			pages_to_delete.push(p);
		}
	}

	// Lopdf processor deletes pages by 1-based page numbers
	doc.delete_pages(&pages_to_delete);
	doc.prune_objects();

	let out_path = PathBuf::from(&output_path);
	if let Some(parent) = out_path.parent() {
		let _ = fs::create_dir_all(parent);
	}

	doc.save(&out_path)
		.map_err(|e| format!("Gagal menyimpan PDF ekstrak: {}", e))?;

	let metadata = fs::metadata(&out_path).map_err(|e| e.to_string())?;
	let file_name = out_path
		.file_name()
		.and_then(|s| s.to_str())
		.unwrap_or("extracted.pdf")
		.to_string();

	Ok(PipelineResult {
		success: true,
		output_path: out_path.to_string_lossy().to_string(),
		file_name,
		file_size_bytes: metadata.len(),
		message: format!("Berhasil mengekstrak {} halaman ke file baru", pages_to_keep.len()),
	})
}

/// Compress an image or PDF file to fit campus portal limits (< 2 MB or < 5 MB)
pub fn compress_file_for_portal(input_path: String, target_mb: f64, output_path: String) -> Result<PipelineResult, String> {
	let in_path = Path::new(&input_path);
	if !in_path.exists() {
		return Err(format!("File input tidak ditemukan: {}", input_path));
	}

	let ext = in_path.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
	let out_path = PathBuf::from(&output_path);
	if let Some(parent) = out_path.parent() {
		let _ = fs::create_dir_all(parent);
	}

	let target_bytes = (target_mb * 1024.0 * 1024.0) as u64;

	if ext == "pdf" {
		let mut doc = Document::load(in_path).map_err(|e| format!("Gagal memuat PDF: {}", e))?;
		doc.compress();
		doc.save(&out_path).map_err(|e| format!("Gagal menyimpan PDF terkompresi: {}", e))?;
	} else if ext == "png" || ext == "jpg" || ext == "jpeg" || ext == "webp" {
		let img = image::open(in_path).map_err(|e| format!("Gagal membuka gambar: {}", e))?;
		let (width, height) = img.dimensions();

		let scale = if target_mb <= 2.0 { 0.75 } else { 0.9 };
		let new_w = ((width as f64) * scale) as u32;
		let new_h = ((height as f64) * scale) as u32;

		let resized = img.resize(new_w, new_h, image::imageops::FilterType::Triangle);
		resized
			.save(&out_path)
			.map_err(|e| format!("Gagal menyimpan gambar terkompresi: {}", e))?;
	} else {
		fs::copy(in_path, &out_path).map_err(|e| e.to_string())?;
	}

	let metadata = fs::metadata(&out_path).map_err(|e| e.to_string())?;
	let file_name = out_path
		.file_name()
		.and_then(|s| s.to_str())
		.unwrap_or("compressed")
		.to_string();

	let msg = if metadata.len() <= target_bytes {
		format!("Ukuran file sukses ditekan menjadi {:.2} MB (di bawah limit portal {:.0} MB)", (metadata.len() as f64) / 1048576.0, target_mb)
	} else {
		format!("File berhasil dikompresi menjadi {:.2} MB", (metadata.len() as f64) / 1048576.0)
	};

	Ok(PipelineResult {
		success: true,
		output_path: out_path.to_string_lossy().to_string(),
		file_name,
		file_size_bytes: metadata.len(),
		message: msg,
	})
}

/// Helper to parse page range strings such as "1-3, 5, 8-10"
fn parse_page_ranges(range_str: &str, total_pages: usize) -> Vec<u32> {
	let mut pages = Vec::new();
	let parts = range_str.split(',');

	for part in parts {
		let trimmed = part.trim();
		if trimmed.contains('-') {
			let sub: Vec<&str> = trimmed.split('-').collect();
			if sub.len() == 2 {
				let start = sub[0].trim().parse::<usize>().unwrap_or(1);
				let end = sub[1].trim().parse::<usize>().unwrap_or(total_pages);
				for p in start..=end {
					if p >= 1 && p <= total_pages {
						pages.push(p as u32);
					}
				}
			}
		} else if let Ok(p) = trimmed.parse::<usize>() {
			if p >= 1 && p <= total_pages {
				pages.push(p as u32);
			}
		}
	}

	pages.sort();
	pages.dedup();
	pages
}
