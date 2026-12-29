use crate::types::{AppInfo, IntRect, SystemCommand};
use std::collections::HashMap;
use std::sync::mpsc::Sender;
use std::sync::{
    atomic::{AtomicBool, AtomicI32, AtomicI64, AtomicIsize, AtomicU32},
    Mutex, OnceLock,
};
use tauri::{AppHandle, PhysicalPosition, PhysicalSize};

pub static COMMAND_SENDER: OnceLock<Sender<SystemCommand>> = OnceLock::new();
pub static MAIN_APPBAR_REGISTERED: AtomicBool = AtomicBool::new(false);
pub static DOCK_APPBAR_REGISTERED: AtomicBool = AtomicBool::new(false);
pub static CURRENT_DOCK_OVERLAP: AtomicI32 = AtomicI32::new(-1);
pub static CURRENT_NOTCH_OVERLAP: AtomicI32 = AtomicI32::new(-1);
pub static NATIVE_TASKBAR_HIDDEN: AtomicBool = AtomicBool::new(false);
/// A scoped native tray operation temporarily exposes Explorer's UI to UIA.
pub static TRAY_INTERACTION_ACTIVE: AtomicBool = AtomicBool::new(false);
/// Set first on every quit/restart path. While windows and webviews are torn
/// down, Tauri's window table is mutably borrowed; a window call arriving then
/// (from the mouse hook or a background loop) panics with "RefCell already
/// mutably borrowed", so those callers stand down once this is set.
pub static SHUTTING_DOWN: AtomicBool = AtomicBool::new(false);

pub static DOCK_RECT: Mutex<Option<IntRect>> = Mutex::new(None);
/// Stable expanded footprint of the dock (updated only when visible & not preview-inflated)
/// so Smart Mode overlap checks don't oscillate when the dock collapses to 34px.
pub static DOCK_EXPANDED_RECT: Mutex<Option<IntRect>> = Mutex::new(None);
pub static DOCK_IS_HIDDEN: AtomicBool = AtomicBool::new(false);
pub static NOTCH_RECT: Mutex<Option<IntRect>> = Mutex::new(None);
pub static DOCK_IS_HOVERED: AtomicBool = AtomicBool::new(false);
pub static NOTCH_IS_HOVERED: AtomicBool = AtomicBool::new(false);
pub static NOTCH_IS_EXPANDED: AtomicBool = AtomicBool::new(false);
/// Frontend-reported whether the notch is actually on screen. While false in
/// smart/peek mode the notch must stay click-through even over its footprint.
pub static NOTCH_IS_VISIBLE: AtomicBool = AtomicBool::new(true);
pub static MENU_IS_OPEN: AtomicBool = AtomicBool::new(false);
pub static MENU_RECT: Mutex<Option<IntRect>> = Mutex::new(None);
pub static OUTSIDE_MENU_CLICK_PENDING: AtomicBool = AtomicBool::new(false);
/// Serializes `re_assert_topmost` + `set_ignore_cursor_events` + cache updates per window
/// so mouse worker and 40ms watchdogs never race on `GWL_EXSTYLE` (`WS_EX_TRANSPARENT`).
pub static MAIN_INTERACTION_LOCK: Mutex<()> = Mutex::new(());
pub static DOCK_INTERACTION_LOCK: Mutex<()> = Mutex::new(());
pub static OVERLAY_INTERACTION_LOCK: Mutex<()> = Mutex::new(());
pub static ICON_CACHE: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();

pub static INSTALLED_APPS_CACHE: OnceLock<Mutex<Vec<AppInfo>>> = OnceLock::new();
pub static IS_SCANNING: AtomicBool = AtomicBool::new(false);

pub static BRIGHTNESS_SENDER: OnceLock<Sender<u32>> = OnceLock::new();
pub static CURRENT_BRIGHTNESS: AtomicU32 = AtomicU32::new(50);
pub static CURRENT_VOLUME: AtomicU32 = AtomicU32::new(50);
pub static LAST_BRIGHTNESS_CHANGE: AtomicI64 = AtomicI64::new(0);
pub static ANY_MEDIA_PLAYING: AtomicBool = AtomicBool::new(false);
pub static LAST_START_TOGGLE_MS: AtomicI64 = AtomicI64::new(0);
// Whether the Start menu was open when the left button last went down,
// recorded by the mouse hook before Start can react to the press.
pub static START_OPEN_AT_PRESS: AtomicBool = AtomicBool::new(false);
pub static STARTMENU_IS_VISIBLE: AtomicBool = AtomicBool::new(false);
pub static STARTMENU_OPEN_AT_PRESS: AtomicBool = AtomicBool::new(false);
pub static LAST_STARTMENU_CLOSE_MS: AtomicI64 = AtomicI64::new(0);
pub static SUSPENDED_START_MENU_PID: AtomicU32 = AtomicU32::new(0);
pub static OVERLAY_IN_SPLASH: AtomicBool = AtomicBool::new(false);
/// Screen-space CSS rects of pinned OCR snippet cards on the overlay window.
/// Hit-tested so ONLY the pinned cards intercept mouse clicks while the rest
/// of the monitor stays click-through.
pub static PINNED_OVERLAY_RECTS: Mutex<Vec<IntRect>> = Mutex::new(Vec::new());
pub static CURRENT_FOREGROUND_FULLSCREEN: AtomicBool = AtomicBool::new(false);
pub static CURRENT_FOREGROUND_MAXIMIZED: AtomicBool = AtomicBool::new(false);

pub static SINGLE_INSTANCE_MUTEX_HANDLE: AtomicIsize = AtomicIsize::new(0);
pub static SINGLE_INSTANCE_EVENT_HANDLE: AtomicIsize = AtomicIsize::new(0);

pub fn close_single_instance_handles() {
    use std::sync::atomic::Ordering;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::Foundation::HANDLE;
    let h_mutex = SINGLE_INSTANCE_MUTEX_HANDLE.swap(0, Ordering::SeqCst);
    if h_mutex != 0 {
        unsafe {
            let _ = CloseHandle(HANDLE(h_mutex as *mut _));
        }
    }
    let h_event = SINGLE_INSTANCE_EVENT_HANDLE.swap(0, Ordering::SeqCst);
    if h_event != 0 {
        unsafe {
            let _ = CloseHandle(HANDLE(h_event as *mut _));
        }
    }
}

pub static MAIN_WINDOW_RECT: Mutex<Option<(PhysicalPosition<i32>, PhysicalSize<u32>)>> =
    Mutex::new(None);
pub static DOCK_WINDOW_RECT: Mutex<Option<(PhysicalPosition<i32>, PhysicalSize<u32>)>> =
    Mutex::new(None);

pub static DISPLAY_MONITOR_HANDLE: OnceLock<AppHandle> = OnceLock::new();
pub static LAST_DISPLAY_CHANGE_MS: AtomicI64 = AtomicI64::new(0);

/// Bounds (x, y, width, height) of the expanded per-app volume mixer panel in
/// overlay CSS pixels. `None` while the mixer is collapsed. The mouse hook
/// unions this with the notch rect so the panel can receive cursor events.
pub static VOLUME_MIXER_RECT: Mutex<Option<(f64, f64, f64, f64)>> = Mutex::new(None);

/// Process executable path → friendly display name (version-info
/// `FileDescription`). Cached because the mixer polls sessions every 2s and
/// reading version info hits the filesystem.
pub static PROCESS_NAME_CACHE: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();

pub static THUMBNAIL_CACHE: OnceLock<Mutex<HashMap<isize, (String, i64)>>> = OnceLock::new();
pub static FOCUS_TIMESTAMPS: OnceLock<Mutex<HashMap<isize, i64>>> = OnceLock::new();
pub static SETTINGS_CACHE: OnceLock<Mutex<HashMap<String, serde_json::Value>>> = OnceLock::new();
/// Serialize read/modify/write settings commands from all four webviews.
pub static SETTINGS_FILE_LOCK: Mutex<()> = Mutex::new(());
pub static PINNED_FILE_LOCK: Mutex<()> = Mutex::new(());
