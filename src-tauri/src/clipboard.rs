// The clipboard is written only from Rust, the webview has no clipboard permission
use std::thread;
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_clipboard_manager::ClipboardExt;
use zeroize::Zeroizing;

// Copies a secret and clears it later, unless the user copied something else meanwhile
pub fn copy_and_clear_later(
    app: &AppHandle,
    value: Zeroizing<String>,
    seconds: u32,
) -> Result<(), String> {
    // Tells clipboard managers to keep it out of their history
    if app.clipboard().write_secret(value.as_str()).is_err() {
        return Err("Could not copy to the clipboard".to_string());
    }

    // The thread owns the value, so it's wiped when the thread ends
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(seconds as u64));
        clear_if_still(&app, &value);
    });
    Ok(())
}

// Never on the main thread, reading the clipboard there can deadlock on Linux
fn clear_if_still(app: &AppHandle, value: &str) {
    let current = match app.clipboard().read_text() {
        Ok(text) => Zeroizing::new(text),
        // Empty or not text, so not ours
        Err(_) => return,
    };
    if current.as_str() == value {
        // Background thread, nobody to report an error to
        let _ = clear(app);
    }
}

// Used on lock and on the recovery screen, clears whatever is there
pub fn clear(app: &AppHandle) -> Result<(), String> {
    match app.clipboard().clear() {
        Ok(()) => Ok(()),
        Err(_) => Err("Could not clear the clipboard".to_string()),
    }
}
