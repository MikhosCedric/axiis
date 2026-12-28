//! The website's app updates itself. The Store's app has none of this: the Store updates it.

use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::AppHandle;
use tauri_plugin_updater::UpdaterExt;

/// How often a shell left running in the tray looks for a new version.
const EVERY_SECS: u64 = 6 * 60 * 60;
static LAST_CHECK: AtomicU64 = AtomicU64::new(0);

/// Looks for a signed update and installs it. Release builds only, and at most every six hours, so a window kept in
/// the tray picks up a new version without a timer running while nobody is looking.
pub fn check(app: &AppHandle) {
    if cfg!(debug_assertions) {
        return;
    }
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    if now.saturating_sub(LAST_CHECK.load(Ordering::Relaxed)) < EVERY_SECS {
        return;
    }
    LAST_CHECK.store(now, Ordering::Relaxed);
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let Ok(updater) = app.updater() else { return };
        // The signature is checked against the key in tauri.conf.json before anything is installed. On Windows the
        // installer closes the app and starts the new version.
        if let Ok(Some(update)) = updater.check().await {
            let _ = update.download_and_install(|_, _| {}, || {}).await;
        }
    });
}
