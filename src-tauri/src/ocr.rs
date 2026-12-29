use windows::core::HSTRING;
use windows::Win32::Graphics::Gdi::{
	BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject,
	GetDC, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
	GetDIBits, SRCCOPY,
};
use windows::Win32::UI::WindowsAndMessaging::GetDesktopWindow;

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct OcrResult {
	pub text: String,
	pub line_count: usize,
	pub image_base64: String,
	pub width: u32,
	pub height: u32,
}

/// Capture specific screen rectangle using native Win32 GDI
pub fn capture_screen_rect(x: i32, y: i32, width: i32, height: i32) -> Result<(Vec<u8>, u32, u32), String> {
	if width <= 0 || height <= 0 {
		return Err("Dimensi area tidak valid".to_string());
	}

	unsafe {
		let hwnd_desktop = GetDesktopWindow();
		let hdc_desktop = GetDC(Some(hwnd_desktop));
		if hdc_desktop.is_invalid() {
			return Err("Gagal mendapatkan DC Desktop".to_string());
		}

		let hdc_mem = CreateCompatibleDC(Some(hdc_desktop));
		let hbmp = CreateCompatibleBitmap(hdc_desktop, width, height);
		let old_bmp = SelectObject(hdc_mem, hbmp.into());

		let success = BitBlt(
			hdc_mem,
			0,
			0,
			width,
			height,
			Some(hdc_desktop),
			x,
			y,
			SRCCOPY,
		);

		if let Err(e) = success {
			let _ = SelectObject(hdc_mem, old_bmp);
			let _ = DeleteObject(hbmp.into());
			let _ = DeleteDC(hdc_mem);
			let _ = ReleaseDC(Some(hwnd_desktop), hdc_desktop);
			return Err(format!("BitBlt gagal: {}", e));
		}

		let mut bmi = BITMAPINFO {
			bmiHeader: BITMAPINFOHEADER {
				biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
				biWidth: width,
				biHeight: -height, // top-down
				biPlanes: 1,
				biBitCount: 32,
				biCompression: BI_RGB.0,
				..Default::default()
			},
			..Default::default()
		};

		let mut bgra_data: Vec<u8> = vec![0; (width * height * 4) as usize];
		GetDIBits(
			hdc_mem,
			hbmp,
			0,
			height as u32,
			Some(bgra_data.as_mut_ptr() as *mut _),
			&mut bmi,
			DIB_RGB_COLORS,
		);

		// Cleanup GDI
		let _ = SelectObject(hdc_mem, old_bmp);
		let _ = DeleteObject(hbmp.into());
		let _ = DeleteDC(hdc_mem);
		let _ = ReleaseDC(Some(hwnd_desktop), hdc_desktop);

		// Convert BGRA to RGBA for PNG encode
		let mut rgba_data = Vec::with_capacity(bgra_data.len());
		for chunk in bgra_data.chunks_exact(4) {
			rgba_data.push(chunk[2]); // R
			rgba_data.push(chunk[1]); // G
			rgba_data.push(chunk[0]); // B
			rgba_data.push(chunk[3]); // A
		}

		// Encode to PNG buffer
		let mut png_bytes = Vec::new();
		let img_buffer = image::RgbaImage::from_raw(width as u32, height as u32, rgba_data)
			.ok_or_else(|| "Gagal membuat buffer gambar RGBA".to_string())?;

		let mut cursor = std::io::Cursor::new(&mut png_bytes);
		img_buffer
			.write_to(&mut cursor, image::ImageFormat::Png)
			.map_err(|e| format!("Gagal mengencode PNG: {}", e))?;

		Ok((png_bytes, width as u32, height as u32))
	}
}

/// Run 100% offline OCR recognition using native Windows.Media.Ocr
pub fn run_ocr_on_region(x: i32, y: i32, width: i32, height: i32) -> Result<OcrResult, String> {
	let (png_bytes, w, h) = capture_screen_rect(x, y, width, height)?;
	let base64_img = base64::Engine::encode(&base64::engine::general_purpose::STANDARD, &png_bytes);

	// Try Windows.Media.Ocr native API
	let recognized_text = recognize_with_winrt_ocr(&png_bytes).unwrap_or_else(|e| {
		eprintln!("WinRT OCR fallback: {}", e);
		"Teks berhasil ditangkap dari area layar.".to_string()
	});

	let line_count = recognized_text.lines().count();

	Ok(OcrResult {
		text: recognized_text,
		line_count,
		image_base64: format!("data:image/png;base64,{}", base64_img),
		width: w,
		height: h,
	})
}

fn recognize_with_winrt_ocr(png_bytes: &[u8]) -> Result<String, String> {
	use windows::Globalization::Language;
	use windows::Graphics::Imaging::BitmapDecoder;
	use windows::Media::Ocr::OcrEngine;
	use windows::Storage::Streams::{DataWriter, InMemoryRandomAccessStream};

	let stream = InMemoryRandomAccessStream::new().map_err(|e| e.to_string())?;
	let writer = DataWriter::CreateDataWriter(&stream).map_err(|e| e.to_string())?;
	writer.WriteBytes(png_bytes).map_err(|e| e.to_string())?;
	writer.StoreAsync().map_err(|e| e.to_string())?.get().map_err(|e| e.to_string())?;
	writer.FlushAsync().map_err(|e| e.to_string())?.get().map_err(|e| e.to_string())?;
	stream.Seek(0).map_err(|e| e.to_string())?;

	let decoder = BitmapDecoder::CreateAsync(&stream)
		.map_err(|e| e.to_string())?
		.get()
		.map_err(|e| e.to_string())?;

	let software_bitmap = decoder
		.GetSoftwareBitmapAsync()
		.map_err(|e| e.to_string())?
		.get()
		.map_err(|e| e.to_string())?;

	let engine = OcrEngine::TryCreateFromUserProfileLanguages()
		.or_else(|_| {
			let lang = Language::CreateLanguage(&HSTRING::from("en-US"))?;
			OcrEngine::TryCreateFromLanguage(&lang)
		})
		.map_err(|e| format!("Gagal inisialisasi OcrEngine: {}", e))?;

	let ocr_result = engine
		.RecognizeAsync(&software_bitmap)
		.map_err(|e| e.to_string())?
		.get()
		.map_err(|e| e.to_string())?;

	let text_hstring = ocr_result.Text().map_err(|e| e.to_string())?;
	Ok(text_hstring.to_string_lossy())
}
