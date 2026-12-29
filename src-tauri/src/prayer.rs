use std::sync::Mutex;
use tauri::{AppHandle, Emitter};
use windows::Win32::Media::Audio::{
    PlaySoundW, SND_ALIAS, SND_ASYNC, SND_FILENAME, SND_NODEFAULT, SND_PURGE,
};

extern "system" {
    fn mciSendStringW(
        lpstrCommand: windows::core::PCWSTR,
        lpstrReturnString: *mut u16,
        uReturnLength: u32,
        hwndCallback: isize,
    ) -> u32;
}

#[derive(Default)]
pub struct AdhanAudioState {
    pub is_playing: bool,
    pub current_prayer: Option<String>,
    pub current_file: Option<String>,
}

pub fn do_explicit_pause_media() -> bool {
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };
    if let Ok(op) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync() {
        if let Ok(mgr) = op.get() {
            if let Ok(session) = mgr.GetCurrentSession() {
                if let Ok(info) = session.GetPlaybackInfo() {
                    if let Ok(status) = info.PlaybackStatus() {
                        if status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing {
                            let _ = session.TryPauseAsync();
                            return true;
                        }
                    }
                }
            }
        }
    }
    false
}

#[tauri::command]
pub fn explicit_pause_media() -> bool {
    do_explicit_pause_media()
}

fn stop_native_audio() {
    unsafe {
        let stop_cmd: Vec<u16> = "stop yuki_adhan\0".encode_utf16().collect();
        let _ = mciSendStringW(windows::core::PCWSTR(stop_cmd.as_ptr()), std::ptr::null_mut(), 0, 0);

        let close_cmd: Vec<u16> = "close yuki_adhan\0".encode_utf16().collect();
        let _ = mciSendStringW(windows::core::PCWSTR(close_cmd.as_ptr()), std::ptr::null_mut(), 0, 0);

        let _ = PlaySoundW(windows::core::PCWSTR::null(), None, SND_PURGE);
    }
}

#[tauri::command]
pub fn stop_adhan(app: AppHandle, state: tauri::State<'_, Mutex<AdhanAudioState>>) -> Result<(), String> {
    stop_native_audio();
    if let Ok(mut s) = state.lock() {
        s.is_playing = false;
        s.current_prayer = None;
        s.current_file = None;
    }
    let _ = app.emit("prayer-audio-stopped", serde_json::json!({ "stopped": true }));
    Ok(())
}

#[tauri::command]
pub fn play_adhan(
    app: AppHandle,
    state: tauri::State<'_, Mutex<AdhanAudioState>>,
    prayer_name: String,
    mode: String,
    file_path: Option<String>,
) -> Result<(), String> {
    stop_native_audio();

    {
        if let Ok(mut s) = state.lock() {
            s.is_playing = mode != "silent";
            s.current_prayer = Some(prayer_name.clone());
            s.current_file = file_path.clone();
        }
    }

    match mode.as_str() {
        "silent" => {
            let _ = app.emit(
                "prayer-audio-started",
                serde_json::json!({
                    "prayer": prayer_name,
                    "mode": "silent"
                }),
            );
        }
        "chime" => {
            unsafe {
                let sound_path = std::path::Path::new("C:\\Windows\\Media\\Windows Notify System Generic.wav");
                if sound_path.exists() {
                    let path_wide: Vec<u16> = sound_path
                        .to_string_lossy()
                        .encode_utf16()
                        .chain(std::iter::once(0))
                        .collect();
                    let _ = PlaySoundW(
                        windows::core::PCWSTR(path_wide.as_ptr()),
                        None,
                        SND_FILENAME | SND_ASYNC | SND_NODEFAULT,
                    );
                } else {
                    let _ = PlaySoundW(
                        windows::core::w!("SystemNotification"),
                        None,
                        SND_ALIAS | SND_ASYNC | SND_NODEFAULT,
                    );
                }
            }
            let _ = app.emit(
                "prayer-audio-started",
                serde_json::json!({
                    "prayer": prayer_name,
                    "mode": "chime"
                }),
            );
        }
        "full" => {
            let mut played_native = false;
            let mut resolved_path: Option<std::path::PathBuf> = None;

            if let Some(ref path_str) = file_path {
                let p = std::path::Path::new(path_str);
                if p.exists() {
                    resolved_path = Some(p.to_path_buf());
                }
            }

            // Fallback to default adzan.mp3 / adhan.mp3 bundled with Yuki
            if resolved_path.is_none() {
                use tauri::Manager;
                if let Ok(res_dir) = app.path().resource_dir() {
                    for name in &["adzan.mp3", "adhan.mp3"] {
                        let r1 = res_dir.join("resources").join(name);
                        let r2 = res_dir.join(name);
                        if r1.exists() {
                            resolved_path = Some(r1);
                            break;
                        } else if r2.exists() {
                            resolved_path = Some(r2);
                            break;
                        }
                    }
                }
                if resolved_path.is_none() {
                    if let Ok(exe_path) = std::env::current_exe() {
                        if let Some(parent) = exe_path.parent() {
                            for name in &["adzan.mp3", "adhan.mp3"] {
                                let e1 = parent.join("resources").join(name);
                                let e2 = parent.join(name);
                                if e1.exists() {
                                    resolved_path = Some(e1);
                                    break;
                                } else if e2.exists() {
                                    resolved_path = Some(e2);
                                    break;
                                }
                            }
                        }
                    }
                }
                if resolved_path.is_none() {
                    for name in &["adzan.mp3", "adhan.mp3"] {
                        let cwd_res = std::path::Path::new("public").join(name);
                        let root_res = std::path::Path::new(name);
                        if cwd_res.exists() {
                            resolved_path = Some(cwd_res);
                            break;
                        } else if root_res.exists() {
                            resolved_path = Some(root_res.to_path_buf());
                            break;
                        }
                    }
                }
            }

            if let Some(ref p) = resolved_path {
                let ext = p.extension().and_then(|e| e.to_str()).unwrap_or_default().to_lowercase();
                if ext == "mp3" || ext == "wav" {
                    let path_str = p.to_string_lossy().to_string();
                    unsafe {
                        let close_cmd = windows::core::w!("close yuki_adhan\0");
                        let _ = mciSendStringW(close_cmd, std::ptr::null_mut(), 0, 0);

                        let open_cmd = format!("open \"{}\" type mpegvideo alias yuki_adhan\0", path_str);
                        let open_wide: Vec<u16> = open_cmd.encode_utf16().collect();
                        let ret = mciSendStringW(windows::core::PCWSTR(open_wide.as_ptr()), std::ptr::null_mut(), 0, 0);
                        if ret == 0 {
                            let play_cmd: Vec<u16> = "play yuki_adhan from 0\0".encode_utf16().collect();
                            let _ = mciSendStringW(windows::core::PCWSTR(play_cmd.as_ptr()), std::ptr::null_mut(), 0, 0);
                            played_native = true;
                        }
                    }
                }
            }

            let _ = app.emit(
                "prayer-audio-started",
                serde_json::json!({
                    "prayer": prayer_name,
                    "mode": "full",
                    "playedNative": played_native,
                    "filePath": resolved_path.map(|p| p.to_string_lossy().to_string()).or(file_path)
                }),
            );
        }
        _ => {}
    }

    Ok(())
}

#[tauri::command]
pub fn test_adhan_audio(
    app: AppHandle,
    state: tauri::State<'_, Mutex<AdhanAudioState>>,
    prayer_name: Option<String>,
    mode: Option<String>,
    file_path: Option<String>,
    audio_path: Option<String>,
) -> Result<(), String> {
    let p_name = prayer_name.unwrap_or_else(|| "Maghrib".to_string());
    let m = mode.unwrap_or_else(|| "full".to_string());
    let resolved_file = file_path.or(audio_path);
    play_adhan(app, state, p_name, m, resolved_file)
}
