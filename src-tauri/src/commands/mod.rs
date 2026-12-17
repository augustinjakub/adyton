// Every function the webview may call, one file per topic.
// mod.rs is the folder's entry file (like index.ts): it lists the files inside.
pub mod clipboard;
pub mod generator;
pub mod idle_lock;
pub mod items;
pub mod password_change;
pub mod recovery;
pub mod settings;
pub mod sync;
pub mod sync_join;
pub mod vault;
