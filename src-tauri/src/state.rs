// Everything the backend remembers while the app runs.
// It lives only in Rust's memory; the webview never sees this struct.
pub struct AppState {
    // Placeholder until B2: then it becomes the Vault Key itself
    // (unlocked = we hold the key), wiped from memory on lock.
    pub is_unlocked: bool,
}
