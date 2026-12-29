use std::fs::{self, File};
use std::io::{Read, Write};
use std::net::{IpAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

static SERVER_RUNNING: AtomicBool = AtomicBool::new(false);
static SERVER_GENERATION: AtomicU64 = AtomicU64::new(0);
static ACTIVE_CONNECTIONS: AtomicUsize = AtomicUsize::new(0);
static UPLOAD_SEQ: AtomicU64 = AtomicU64::new(0);

const MAX_CONCURRENT_CONNECTIONS: usize = 8;
const MAX_UPLOAD_BYTES: usize = 100 * 1024 * 1024; // 100 MB

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct PhoneDropSession {
	pub is_active: bool,
	pub url: String,
	pub token: String,
	pub ip: String,
	pub port: u16,
	pub file_count: usize,
}

#[derive(Clone)]
struct SharedState {
	token: String,
	files: Vec<String>,
	upload_dir: PathBuf,
	app_handle: AppHandle,
}

struct ConnectionGuard;
impl Drop for ConnectionGuard {
	fn drop(&mut self) {
		ACTIVE_CONNECTIONS.fetch_sub(1, Ordering::Relaxed);
	}
}

/// Detect LAN IPv4 address (e.g. 192.168.x.x or 10.x.x.x)
pub fn get_local_lan_ip() -> String {
	if let Ok(socket) = std::net::UdpSocket::bind("0.0.0.0:0") {
		if socket.connect("8.8.8.8:80").is_ok() {
			if let Ok(local_addr) = socket.local_addr() {
				let ip = local_addr.ip();
				if let IpAddr::V4(ipv4) = ip {
					if !ipv4.is_loopback() {
						return ipv4.to_string();
					}
				}
			}
		}
	}
	"127.0.0.1".to_string()
}

/// Generate a 16-character high-entropy hex token without external RNG crates
fn generate_token() -> String {
	use std::collections::hash_map::RandomState;
	use std::hash::{BuildHasher, Hasher};
	use std::time::{SystemTime, UNIX_EPOCH};

	let mut h1 = RandomState::new().build_hasher();
	let mut h2 = RandomState::new().build_hasher();
	let nanos = SystemTime::now()
		.duration_since(UNIX_EPOCH)
		.unwrap_or_default()
		.as_nanos();
	h1.write_u128(nanos);
	h1.write_u32(std::process::id());
	h2.write_u64(h1.finish());
	h2.write_u64(SERVER_GENERATION.load(Ordering::Relaxed));
	format!("{:08X}{:08X}", (h1.finish() as u32), (h2.finish() as u32))
}

fn escape_html(input: &str) -> String {
	input
		.replace('&', "&amp;")
		.replace('<', "&lt;")
		.replace('>', "&gt;")
		.replace('"', "&quot;")
		.replace('\'', "&#39;")
}

fn sanitize_header_filename(name: &str) -> String {
	name.chars()
		.filter(|c| !matches!(c, '\r' | '\n' | '"' | '\\' | '/'))
		.collect()
}

fn query_token_matches(full_path: &str, expected: &str) -> bool {
	let Some(query) = full_path.split_once('?').map(|(_, q)| q) else {
		return false;
	};
	query.split('&').any(|pair| {
		pair.split_once('=')
			.is_some_and(|(k, v)| k == "token" && v == expected)
	})
}

/// Start lightweight local HTTP server for Wi-Fi file transfer
pub fn start_server(app: AppHandle, files: Vec<String>) -> Result<PhoneDropSession, String> {
	let gen = SERVER_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
	if SERVER_RUNNING.swap(false, Ordering::SeqCst) {
		thread::sleep(Duration::from_millis(100));
	}

	let ip = get_local_lan_ip();
	let token = generate_token();

	let listener = TcpListener::bind("0.0.0.0:0").map_err(|e| format!("Gagal membuka port: {}", e))?;
	let port = listener.local_addr().map_err(|e| e.to_string())?.port();
	listener.set_nonblocking(true).map_err(|e| e.to_string())?;

	let upload_dir = std::env::var("APPDATA")
		.map(PathBuf::from)
		.unwrap_or_else(|_| PathBuf::from("."))
		.join("yuki")
		.join("phone_drops");
	let _ = fs::create_dir_all(&upload_dir);

	SERVER_RUNNING.store(true, Ordering::SeqCst);

	let shared = SharedState {
		token: token.clone(),
		files: files.clone(),
		upload_dir,
		app_handle: app,
	};

	let server_url = format!("http://{}:{}/?token={}", ip, port, token);

	thread::spawn(move || {
		let start_time = std::time::Instant::now();
		let timeout = Duration::from_secs(300);

		while SERVER_RUNNING.load(Ordering::SeqCst)
			&& SERVER_GENERATION.load(Ordering::SeqCst) == gen
		{
			if start_time.elapsed() >= timeout {
				if SERVER_GENERATION.load(Ordering::SeqCst) == gen {
					SERVER_RUNNING.store(false, Ordering::SeqCst);
				}
				break;
			}

			match listener.accept() {
				Ok((stream, _)) => {
					if ACTIVE_CONNECTIONS.fetch_add(1, Ordering::Relaxed) >= MAX_CONCURRENT_CONNECTIONS {
						ACTIVE_CONNECTIONS.fetch_sub(1, Ordering::Relaxed);
						drop(stream);
						continue;
					}
					let state_clone = shared.clone();
					thread::spawn(move || {
						let _guard = ConnectionGuard;
						handle_client(stream, state_clone);
					});
				}
				Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
					thread::sleep(Duration::from_millis(50));
				}
				Err(_) => {
					break;
				}
			}
		}
	});

	Ok(PhoneDropSession {
		is_active: true,
		url: server_url,
		token,
		ip,
		port,
		file_count: files.len(),
	})
}

pub fn stop_server() {
	SERVER_GENERATION.fetch_add(1, Ordering::SeqCst);
	SERVER_RUNNING.store(false, Ordering::SeqCst);
}

fn find_subsequence(haystack: &[u8], needle: &[u8]) -> Option<usize> {
	if needle.is_empty() || needle.len() > haystack.len() {
		return None;
	}
	haystack.windows(needle.len()).position(|w| w == needle)
}

fn handle_client(mut stream: TcpStream, state: SharedState) {
	// Accepted sockets on Windows may inherit non-blocking mode from the listener.
	let _ = stream.set_nonblocking(false);
	let _ = stream.set_read_timeout(Some(Duration::from_secs(15)));
	let _ = stream.set_write_timeout(Some(Duration::from_secs(30)));

	// Read until end of HTTP headers (\r\n\r\n), bounded to 32 KB.
	let mut raw = Vec::with_capacity(8192);
	let mut chunk = [0u8; 4096];
	let header_end = loop {
		if let Some(pos) = find_subsequence(&raw, b"\r\n\r\n") {
			break pos + 4;
		}
		if raw.len() >= 32 * 1024 {
			let _ = stream.write_all(b"HTTP/1.1 431 Request Header Fields Too Large\r\nConnection: close\r\n\r\n");
			return;
		}
		match stream.read(&mut chunk) {
			Ok(0) | Err(_) => return,
			Ok(n) => raw.extend_from_slice(&chunk[..n]),
		}
	};

	let header_str = String::from_utf8_lossy(&raw[..header_end]);
	let mut lines = header_str.lines();
	let request_line = match lines.next() {
		Some(l) => l,
		None => return,
	};

	let parts: Vec<&str> = request_line.split_whitespace().collect();
	if parts.len() < 2 {
		return;
	}

	let method = parts[0];
	let full_path = parts[1];

	if !query_token_matches(full_path, &state.token) {
		let response = "HTTP/1.1 403 Forbidden\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\nToken tidak valid atau sesi telah berakhir.";
		let _ = stream.write_all(response.as_bytes());
		return;
	}

	let mut content_length: usize = 0;
	let mut content_type = String::new();
	for line in lines {
		if let Some((k, v)) = line.split_once(':') {
			let key = k.trim().to_ascii_lowercase();
			let val = v.trim();
			if key == "content-length" {
				content_length = val.parse::<usize>().unwrap_or(0);
			} else if key == "content-type" {
				content_type = val.to_string();
			}
		}
	}

	let path = full_path.split('?').next().unwrap_or("/");

	if method == "GET" && path == "/" {
		serve_mobile_ui(&mut stream, &state);
	} else if method == "GET" && path.starts_with("/download/") {
		serve_download(&mut stream, path, &state);
	} else if method == "POST" && path == "/upload" {
		handle_upload(&mut stream, &raw[header_end..], content_length, &content_type, &state);
	} else {
		let response = "HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n";
		let _ = stream.write_all(response.as_bytes());
	}
}

fn serve_mobile_ui(stream: &mut TcpStream, state: &SharedState) {
	let mut file_list_html = String::new();
	if state.files.is_empty() {
		file_list_html = "<div class='empty'>Tidak ada file di Shelf laptop saat ini.</div>".to_string();
	} else {
		for (i, f) in state.files.iter().enumerate() {
			let name = Path::new(f)
				.file_name()
				.and_then(|s| s.to_str())
				.unwrap_or("file");
			let safe_name = escape_html(name);
			let size_str = fs::metadata(f)
				.map(|m| format!("{:.1} MB", (m.len() as f64) / 1048576.0))
				.unwrap_or_default();
			file_list_html.push_str(&format!(
				r#"<div class="file-card">
					<div class="file-info">
						<span class="file-name">{}</span>
						<span class="file-size">{}</span>
					</div>
					<a href="/download/{}?token={}" class="btn-dl">Unduh</a>
				</div>"#,
				safe_name, size_str, i, state.token
			));
		}
	}

	let html = format!(
		r#"<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Yuki Phone Drop</title>
<style>
* {{ box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, sans-serif; }}
body {{ background: #090d16; color: #f8fafc; padding: 20px; }}
.header {{ text-align: center; margin-bottom: 24px; }}
.badge {{ display: inline-block; background: rgba(59,130,246,0.2); color: #60a5fa; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }}
h1 {{ font-size: 20px; font-weight: 800; }}
p {{ font-size: 12px; color: #94a3b8; margin-top: 4px; }}
.section {{ background: #131b2e; border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; padding: 16px; margin-bottom: 16px; }}
.section-title {{ font-size: 13px; font-weight: 700; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between; }}
.file-card {{ display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; background: rgba(255,255,255,0.04); border-radius: 10px; margin-bottom: 8px; }}
.file-name {{ font-size: 13px; font-weight: 600; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; }}
.file-size {{ font-size: 10px; color: #94a3b8; }}
.btn-dl {{ background: #2563eb; color: #fff; text-decoration: none; font-size: 12px; font-weight: 700; padding: 6px 12px; border-radius: 8px; }}
.btn-upload {{ display: inline-block; background: #10b981; color: #fff; font-size: 13px; font-weight: 700; padding: 10px 20px; border-radius: 10px; border: none; width: 100%; margin-top: 10px; cursor: pointer; }}
.empty {{ font-size: 12px; color: #64748b; text-align: center; padding: 12px; }}
</style>
</head>
<body>
<div class="header">
	<span class="badge">Wi-Fi AirDrop</span>
	<h1>Yuki Phone Drop</h1>
	<p>Kirim & terima file langsung antara HP dan Laptop</p>
</div>

<div class="section">
	<div class="section-title"><span>File di Shelf Laptop</span></div>
	{}
</div>

<div class="section">
	<div class="section-title"><span>Kirim Foto / File ke Laptop</span></div>
	<form action="/upload?token={}" method="POST" enctype="multipart/form-data">
		<input type="file" name="file" id="fileInput" accept="image/*,.pdf,.docx,.txt" required style="width: 100%; font-size: 12px; margin-bottom: 10px;">
		<button type="submit" class="btn-upload">Kirim ke Shelf Yuki</button>
	</form>
</div>
</body>
</html>"#,
		file_list_html, state.token
	);

	let response = format!(
		"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
		html.len(),
		html
	);
	let _ = stream.write_all(response.as_bytes());
}

fn serve_download(stream: &mut TcpStream, path: &str, state: &SharedState) {
	let idx_str = path.trim_start_matches("/download/").split('?').next().unwrap_or("");
	let idx: usize = match idx_str.parse() {
		Ok(i) => i,
		Err(_) => return,
	};

	if let Some(file_path_str) = state.files.get(idx) {
		let file_path = Path::new(file_path_str);
		if let (Ok(mut f), Ok(meta)) = (File::open(file_path), fs::metadata(file_path)) {
			let raw_name = file_path
				.file_name()
				.and_then(|s| s.to_str())
				.unwrap_or("download");
			let safe_name = sanitize_header_filename(raw_name);
			let headers = format!(
				"HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename=\"{}\"\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
				safe_name, meta.len()
			);
			if stream.write_all(headers.as_bytes()).is_ok() {
				let _ = std::io::copy(&mut f, stream);
			}
		}
	}
}

fn extract_multipart_file<'a>(body: &'a [u8], content_type: &str) -> Option<(Option<String>, &'a [u8])> {
	let boundary = content_type
		.split(';')
		.map(|s| s.trim())
		.find_map(|s| s.strip_prefix("boundary="))
		.map(|b| b.trim_matches('"'))?;

	let delim = format!("--{}", boundary);
	let delim_bytes = delim.as_bytes();
	let first = find_subsequence(body, delim_bytes)?;
	let part_start = first + delim_bytes.len();
	let rest = &body[part_start..];
	let header_sep = find_subsequence(rest, b"\r\n\r\n")?;
	let part_headers = String::from_utf8_lossy(&rest[..header_sep]);
	let filename = part_headers.lines().find_map(|line| {
		let idx = line.find("filename=\"")?;
		let after = &line[idx + 10..];
		let end = after.find('"')?;
		Some(after[..end].to_string())
	});

	let data_start = header_sep + 4;
	let data_slice = &rest[data_start..];
	let end_marker = format!("\r\n--{}", boundary);
	let data_end = find_subsequence(data_slice, end_marker.as_bytes()).unwrap_or(data_slice.len());
	Some((filename, &data_slice[..data_end]))
}

fn handle_upload(
	stream: &mut TcpStream,
	initial_body: &[u8],
	content_length: usize,
	content_type: &str,
	state: &SharedState,
) {
	if content_length == 0 || content_length > MAX_UPLOAD_BYTES {
		let _ = stream.write_all(b"HTTP/1.1 413 Payload Too Large\r\nConnection: close\r\n\r\nUkuran file tidak valid atau melebihi 100 MB.");
		return;
	}

	let mut body = Vec::with_capacity(content_length.min(1024 * 1024));
	body.extend_from_slice(initial_body);
	let mut buf = [0u8; 16384];
	while body.len() < content_length {
		let to_read = (content_length - body.len()).min(buf.len());
		match stream.read(&mut buf[..to_read]) {
			Ok(0) | Err(_) => break,
			Ok(n) => body.extend_from_slice(&buf[..n]),
		}
	}

	let (orig_name, file_bytes) = match extract_multipart_file(&body, content_type) {
		Some(parsed) => parsed,
		None => (None, body.as_slice()),
	};

	let ext = orig_name
		.as_deref()
		.and_then(|n| Path::new(n).extension())
		.and_then(|e| e.to_str())
		.map(|e| {
			e.chars()
				.filter(|c| c.is_ascii_alphanumeric())
				.take(10)
				.collect::<String>()
		})
		.filter(|e| !e.is_empty())
		.unwrap_or_else(|| "bin".to_string());

	let timestamp = std::time::SystemTime::now()
		.duration_since(std::time::UNIX_EPOCH)
		.unwrap_or_default()
		.as_secs();
	let seq = UPLOAD_SEQ.fetch_add(1, Ordering::Relaxed);
	let dest_path = state
		.upload_dir
		.join(format!("phone_drop_{}_{}.{}", timestamp, seq, ext));

	if fs::write(&dest_path, file_bytes).is_err() {
		let _ = stream.write_all(b"HTTP/1.1 500 Internal Server Error\r\nConnection: close\r\n\r\nGagal menyimpan file.");
		return;
	}

	let _ = state
		.app_handle
		.emit("phone-drop-received", dest_path.to_string_lossy().to_string());

	let success_html = r#"<!DOCTYPE html><html><body style="background:#090d16;color:#10b981;font-family:sans-serif;text-align:center;padding:50px;">
		<h2>Berhasil Terkirim!</h2><p style="color:#94a3b8;font-size:13px;margin-top:10px;">File sudah otomatis masuk ke Shelf Yuki di laptopmu.</p>
		<a href="javascript:history.back()" style="display:inline-block;margin-top:20px;color:#38bdf8;">Kembali</a>
	</body></html>"#;

	let response = format!(
		"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
		success_html.len(),
		success_html
	);
	let _ = stream.write_all(response.as_bytes());
}
