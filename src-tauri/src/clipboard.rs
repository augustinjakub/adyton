// The OS clipboard, written only from Rust. The plugin grants the webview no
// clipboard permission by default, and capabilities/default.json adds none.
use std::thread;
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_clipboard_manager::ClipboardExt;
use zeroize::Zeroizing;

// Copies a secret and clears it after `seconds`, but only if the clipboard still
// holds it then: something the user copied in between is left alone.
pub fn copy_and_clear_later(
    app: &AppHandle,
    value: Zeroizing<String>,
    seconds: u32,
) -> Result<(), String> {
    // write_secret: tells clipboard managers to keep it out of their history
    if app.clipboard().write_secret(value.as_str()).is_err() {
        return Err("Could not copy to the clipboard".to_string());
    }

    // move: the thread owns its AppHandle and the value. When it ends, the
    // value (Zeroizing) is dropped and wiped.
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(seconds as u64));
        clear_if_still(&app, &value);
    });
    Ok(())
}

// Runs on the timer thread, never the main thread: reading the clipboard
// there can deadlock on Linux (plugin docs)
fn clear_if_still(app: &AppHandle, value: &str) {
    let current = match app.clipboard().read_text() {
        Ok(text) => Zeroizing::new(text),
        // Empty, or not text (e.g. an image): not ours, nothing to do
        Err(_) => return,
    };
    if current.as_str() == value {
        // Nobody to report a failure to: this runs in the background
        let _ = clear(app);
    }
}

// The lock and the recovery screen: clear whatever is there
pub fn clear(app: &AppHandle) -> Result<(), String> {
    match app.clipboard().clear() {
        Ok(()) => Ok(()),
        Err(_) => Err("Could not clear the clipboard".to_string()),
    }
}
