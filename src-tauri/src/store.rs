//! What the Microsoft Store's app does its own way.

use tauri_winrt_notification::Toast;
use windows::Win32::Foundation::{ERROR_INSUFFICIENT_BUFFER, ERROR_SUCCESS};
use windows::Win32::Storage::Packaging::Appx::GetCurrentApplicationUserModelId;
use windows::core::PWSTR;

/// The name Windows knows this app by, or None when it does not run from its package.
fn app_id() -> Option<String> {
    let mut len = 0u32;
    // The first call asks for the length, which counts the closing zero.
    if unsafe { GetCurrentApplicationUserModelId(&mut len, None) } != ERROR_INSUFFICIENT_BUFFER {
        return None;
    }
    let mut buffer = vec![0u16; len as usize];
    if unsafe { GetCurrentApplicationUserModelId(&mut len, Some(PWSTR(buffer.as_mut_ptr()))) } != ERROR_SUCCESS {
        return None;
    }
    String::from_utf16(&buffer[..(len as usize).saturating_sub(1)]).ok()
}

/// Shows a notification under the app's own name, and runs `on_click` when it is pressed while on screen.
pub fn toast(title: &str, body: &str, on_click: impl Fn() + Send + 'static) -> Result<(), String> {
    let id = app_id().ok_or("not running from the Store package")?;
    Toast::new(&id)
        .title(title)
        .text1(body)
        .on_activated(move |_| {
            on_click();
            Ok(())
        })
        .show()
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::UI::Notifications::ToastNotificationManager;
    use windows::core::HSTRING;

    #[test]
    fn outside_the_package_there_is_no_app_id() {
        if std::env::var_os("AXIIS_IN_PACKAGE").is_none() && app_id().is_none() {
            assert!(toast("Axiis", "In 10 minutes", || {}).is_err());
        }
    }

    /// Run from inside the installed package only (scripts/store-smoke.ps1).
    #[test]
    #[ignore = "needs the installed Store package"]
    fn in_the_package_a_reminder_reaches_windows() {
        let id = app_id().expect("this test runs inside the package");
        assert!(id.starts_with("MikhosCedric.Axiis_") && id.ends_with("!Axiis"), "{id}");
        toast("Axiis", "In 10 minutes", || {}).expect("Windows takes the notification");
        std::thread::sleep(std::time::Duration::from_secs(3));
        let shown = ToastNotificationManager::History().and_then(|h| h.GetHistoryWithId(&HSTRING::from(&id))).and_then(|v| v.Size());
        assert_eq!(shown.expect("Windows lists the app's notifications"), 1);
    }
}
