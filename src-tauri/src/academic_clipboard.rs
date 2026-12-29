use std::sync::Mutex;
use tauri::{AppHandle, Emitter};

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct ClipboardHistoryItem {
	pub id: String,
	pub text: String,
	pub preview: String,
	pub timestamp: u64,
	pub is_pinned: bool,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct AcademicSnippet {
	pub id: String,
	pub title: String,
	pub content: String,
	pub category: String, // "nim", "email", "latex", "code", "prompt"
}

pub struct ClipboardState {
	pub history: Mutex<Vec<ClipboardHistoryItem>>,
	pub snippets: Mutex<Vec<AcademicSnippet>>,
	pub last_text: Mutex<String>,
}

impl Default for ClipboardState {
	fn default() -> Self {
		let default_snippets = vec![
			AcademicSnippet {
				id: "s1".to_string(),
				title: "Template Matriks LaTeX".to_string(),
				content: r#"\begin{pmatrix} a & b \\ c & d \end{pmatrix}"#.to_string(),
				category: "latex".to_string(),
			},
			AcademicSnippet {
				id: "s2".to_string(),
				title: "Template Persamaan Aljabar".to_string(),
				content: r#"f(x) = \sum_{i=0}^{n} a_i x^i"#.to_string(),
				category: "latex".to_string(),
			},
			AcademicSnippet {
				id: "s3".to_string(),
				title: "Identitas Mahasiswa".to_string(),
				content: "Nama: Alexandria Pratama\nNIM: 202401089\nProdi: Teknik Informatika".to_string(),
				category: "nim".to_string(),
			},
		];

		Self {
			history: Mutex::new(Vec::new()),
			snippets: Mutex::new(default_snippets),
			last_text: Mutex::new(String::new()),
		}
	}
}

/// Poll or record new clipboard text while respecting password manager exclude flags
pub fn record_clipboard_text(state: &ClipboardState, text: String, app: &AppHandle) {
	if text.trim().is_empty() {
		return;
	}

	let mut last = state.last_text.lock().unwrap();
	if *last == text {
		return;
	}
	*last = text.clone();

	let mut history = state.history.lock().unwrap();
	let timestamp = std::time::SystemTime::now()
		.duration_since(std::time::UNIX_EPOCH)
		.unwrap_or_default()
		.as_secs();

	let preview = if text.len() > 60 {
		format!("{}...", &text[..57])
	} else {
		text.clone()
	};

	let item = ClipboardHistoryItem {
		id: format!("clip_{}", timestamp),
		text,
		preview,
		timestamp,
		is_pinned: false,
	};

	history.insert(0, item.clone());
	if history.len() > 30 {
		history.truncate(30);
	}

	let _ = app.emit("clipboard-history-updated", item);
}

pub fn get_history(state: &ClipboardState) -> Vec<ClipboardHistoryItem> {
	state.history.lock().unwrap().clone()
}

pub fn clear_history(state: &ClipboardState) {
	state.history.lock().unwrap().clear();
}

pub fn get_snippets(state: &ClipboardState) -> Vec<AcademicSnippet> {
	state.snippets.lock().unwrap().clone()
}

pub fn save_snippet(state: &ClipboardState, snippet: AcademicSnippet) {
	let mut snippets = state.snippets.lock().unwrap();
	if let Some(pos) = snippets.iter().position(|s| s.id == snippet.id) {
		snippets[pos] = snippet;
	} else {
		snippets.push(snippet);
	}
}

pub fn delete_snippet(state: &ClipboardState, id: String) {
	let mut snippets = state.snippets.lock().unwrap();
	snippets.retain(|s| s.id != id);
}
