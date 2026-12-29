//! Windows toast inbox + Focus session status. Read-only: never dismisses anything.
use serde::Serialize;

pub const SNAPSHOT_EVENT: &str = "windows-notification-snapshot";

#[derive(Serialize, Clone, Copy, Debug, Default, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Access {
    #[default]
    Unspecified,
    Allowed,
    Denied,
    Unavailable,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Toast {
    pub id: u32,
    pub app_name: String,
    pub title: String,
    pub body: String,
    pub created_at_ms: i64,
}

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub access: Access,
    pub items: Vec<Toast>,
    /// Focus session state. This is not Do not disturb. None means unknown.
    pub focus_session_active: Option<bool>,
    pub error: Option<String>,
}

/// Newest first, one entry per id.
fn normalize(mut items: Vec<Toast>) -> Vec<Toast> {
    let mut seen = std::collections::HashSet::new();
    items.retain(|toast| seen.insert(toast.id));
    items.sort_by(|a, b| b.created_at_ms.cmp(&a.created_at_ms).then(b.id.cmp(&a.id)));
    items
}

/// First text line is the title, the rest is the body.
fn split_text(lines: Vec<String>) -> (String, String) {
    let mut lines = lines.into_iter();
    let title = lines.next().unwrap_or_default();
    (title, lines.collect::<Vec<_>>().join("\n"))
}

#[cfg(windows)]
pub use win::*;

#[cfg(windows)]
mod win {
    use super::*;
    use std::sync::mpsc::{self, RecvTimeoutError, Sender};
    use std::sync::{Arc, Mutex};
    use std::thread::JoinHandle;
    use std::time::Duration;
    use windows::{
        core::Result,
        Foundation::TypedEventHandler,
        UI::Notifications::Management::{
            UserNotificationListener as Listener,
            UserNotificationListenerAccessStatus as Status,
        },
        UI::Notifications::{KnownNotificationBindings, NotificationKinds, UserNotification},
        UI::Shell::FocusSessionManager,
        Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED},
    };

    const POLL: Duration = Duration::from_secs(2);

    pub fn map_access(status: Status) -> Access {
        match status {
            Status::Allowed => Access::Allowed,
            Status::Denied => Access::Denied,
            _ => Access::Unspecified,
        }
    }

    /// Must be called on the UI thread. Do not block that thread on the result.
    /// Returns a waiter to run on a background thread.
    pub fn begin_access_request() -> Result<impl FnOnce() -> Result<Status> + Send> {
        let operation = Listener::Current()?.RequestAccessAsync()?;
        Ok(move || operation.get())
    }

    fn focus_active() -> Option<bool> {
        if !FocusSessionManager::IsSupported().ok()? {
            return None;
        }
        FocusSessionManager::GetDefault().ok()?.IsFocusActive().ok()
    }

    fn parse(notification: &UserNotification) -> Result<Toast> {
        let mut lines = Vec::new();
        let binding = notification
            .Notification()?
            .Visual()?
            .GetBinding(&KnownNotificationBindings::ToastGeneric()?);
        if let Ok(binding) = binding {
            for text in binding.GetTextElements()? {
                lines.push(text.Text()?.to_string());
            }
        }
        let (title, body) = split_text(lines);
        let app_name = notification
            .AppInfo()
            .and_then(|app| app.DisplayInfo())
            .and_then(|display| display.DisplayName())
            .map(|name| name.to_string())
            .unwrap_or_else(|_| "Unknown app".into());
        // FILETIME ticks (100 ns since 1601) -> Unix milliseconds.
        let created_at_ms = notification.CreationTime()?.UniversalTime / 10_000 - 11_644_473_600_000;
        Ok(Toast {
            id: notification.Id()?,
            app_name,
            title,
            body,
            created_at_ms,
        })
    }

    fn read_toasts(listener: &Listener) -> Result<Vec<Toast>> {
        let list = listener.GetNotificationsAsync(NotificationKinds::Toast)?.get()?;
        // One malformed toast must not hide the others.
        Ok(normalize(
            list.into_iter().filter_map(|notification| parse(&notification).ok()).collect(),
        ))
    }

    fn read(previous: &Snapshot) -> Snapshot {
        let mut snapshot = Snapshot {
            focus_session_active: focus_active(),
            ..Default::default()
        };
        let result = (|| -> Result<()> {
            let listener = Listener::Current()?;
            // Check on every poll: revoked access must not look like an empty inbox.
            snapshot.access = map_access(listener.GetAccessStatus()?);
            if snapshot.access == Access::Allowed {
                snapshot.items = read_toasts(&listener)?;
            }
            Ok(())
        })();
        if let Err(error) = result {
            snapshot.error = Some(error.to_string());
            if snapshot.access == Access::Allowed {
                snapshot.items = previous.items.clone();
            } else {
                snapshot.access = Access::Unavailable;
            }
        }
        snapshot
    }

    enum Message {
        Refresh,
        Stop,
    }

    pub struct Watcher {
        tx: Sender<Message>,
        latest: Arc<Mutex<Option<Snapshot>>>,
        thread: Mutex<Option<JoinHandle<()>>>,
    }

    impl Watcher {
        pub fn start(emit: impl Fn(&Snapshot) + Send + 'static) -> Self {
            let (tx, rx) = mpsc::channel();
            let latest = Arc::new(Mutex::new(None));
            let (shared, wake) = (latest.clone(), tx.clone());
            let thread = std::thread::spawn(move || {
                let initialized = unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.is_ok();
                let mut subscription = None;
                let mut previous: Option<Snapshot> = None;
                loop {
                    let snapshot = read(&previous.clone().unwrap_or_default());
                    // Event subscription may require package identity; polling remains active.
                    if subscription.is_none() && snapshot.access == Access::Allowed {
                        let wake = wake.clone();
                        subscription = Listener::Current().ok().and_then(|listener| {
                            let handler = TypedEventHandler::new(move |_, _| {
                                let _ = wake.send(Message::Refresh);
                                Ok(())
                            });
                            listener
                                .NotificationChanged(&handler)
                                .ok()
                                .map(|token| (listener, token))
                        });
                    }
                    if previous.as_ref() != Some(&snapshot) {
                        *shared.lock().unwrap() = Some(snapshot.clone());
                        emit(&snapshot);
                        previous = Some(snapshot);
                    }
                    match rx.recv_timeout(POLL) {
                        Ok(Message::Refresh) | Err(RecvTimeoutError::Timeout) => {}
                        Ok(Message::Stop) | Err(RecvTimeoutError::Disconnected) => break,
                    }
                }
                if let Some((listener, token)) = subscription.take() {
                    let _ = listener.RemoveNotificationChanged(token);
                }
                if initialized {
                    unsafe { RoUninitialize() };
                }
            });
            Self {
                tx,
                latest,
                thread: Mutex::new(Some(thread)),
            }
        }

        /// None until the first read, so the UI never shows a guessed access status.
        pub fn snapshot(&self) -> Option<Snapshot> {
            self.latest.lock().unwrap().clone()
        }

        pub fn refresh(&self) {
            let _ = self.tx.send(Message::Refresh);
        }

        pub fn stop(&self) {
            let _ = self.tx.send(Message::Stop);
            if let Some(thread) = self.thread.lock().unwrap().take() {
                let _ = thread.join();
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn toast(id: u32, created_at_ms: i64) -> Toast {
        Toast {
            id,
            app_name: "a".into(),
            title: "t".into(),
            body: String::new(),
            created_at_ms,
        }
    }

    #[test]
    fn dedupes_and_sorts_newest_first() {
        let output = normalize(vec![toast(1, 10), toast(2, 20), toast(1, 10)]);
        assert_eq!(output.iter().map(|item| item.id).collect::<Vec<_>>(), [2, 1]);
    }

    #[test]
    fn splits_title_and_body() {
        let lines = vec!["T".into(), "a".into(), "b".into()];
        assert_eq!(split_text(lines), ("T".into(), "a\nb".into()));
        assert_eq!(split_text(vec![]), (String::new(), String::new()));
    }
}
