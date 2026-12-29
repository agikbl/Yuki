use crate::notifications::{Snapshot, Watcher, SNAPSHOT_EVENT};
use tauri::{AppHandle, Emitter, Manager, State};

/// Call once from setup.
pub fn init(app: &AppHandle) {
    let handle = app.clone();
    app.manage(Watcher::start(move |snapshot| {
        let _ = handle.emit_to("main", SNAPSHOT_EVENT, snapshot);
    }));
}

#[tauri::command]
pub fn get_windows_notifications(watcher: State<'_, Watcher>) -> Option<Snapshot> {
    watcher.snapshot()
}

#[tauri::command]
pub async fn request_windows_notification_access(app: AppHandle) -> Result<(), String> {
    let (tx, rx) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(crate::notifications::begin_access_request());
    })
    .map_err(|error| error.to_string())?;
    tauri::async_runtime::spawn_blocking(move || {
        rx.recv()
            .map_err(|error| error.to_string())?
            .and_then(|wait| wait())
            .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())??;
    app.state::<Watcher>().refresh();
    Ok(())
}
