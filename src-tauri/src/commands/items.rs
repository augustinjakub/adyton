// Item commands. All need an unlocked vault
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::State;

use crate::items::{self, StoredItem};
use crate::state::{AppState, UnlockedVault};
use crate::strength;
use crate::types::{ReusedSibling, VaultItemDetail, VaultItemInput, VaultItemSummary};

// Way above real use, but a pasted file can't slow the app down (audit B3-2).
// The form uses the same numbers
const MAX_TITLE: usize = 200;
const MAX_USERNAME: usize = 500;
const MAX_WEBSITE: usize = 2_000;
const MAX_PASSWORD: usize = 1_000;
const MAX_NOTES: usize = 10_000;

// Returns the new item's id so the form can show it
#[tauri::command]
pub fn create_vault_item(
    state: State<Mutex<AppState>>,
    input: VaultItemInput,
) -> Result<String, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    check_input(&input)?;

    let now = now_millis()?;
    // clone() because input wipes itself on drop, StoredItem wipes the copies
    let item = StoredItem {
        title: input.title.clone(),
        username: input.username.clone(),
        password: input.password.clone(),
        website: input.website.clone(),
        notes: input.notes.clone(),
        is_favorite: input.is_favorite,
        created_at: now,
        updated_at: now,
        deleted_at: None,
    };
    items::insert_item(&vault.connection, &vault.vault_key, &item)
}

// For the list, without passwords or notes
#[tauri::command]
pub fn get_vault_summaries(state: State<Mutex<AppState>>) -> Result<Vec<VaultItemSummary>, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    let all_items = items::read_all_items(&vault.connection, &vault.vault_key)?;

    let mut summaries = Vec::new();
    for (id, item) in &all_items {
        let is_reused = !reused_siblings(id, item, &all_items).is_empty();
        // Allow-list, the password is only used for the two flags
        summaries.push(VaultItemSummary {
            id: id.clone(),
            title: item.title.clone(),
            username: item.username.clone(),
            website: item.website.clone(),
            is_favorite: item.is_favorite,
            is_reused,
            is_weak: strength::is_weak(&item.password),
            updated_at: item.updated_at,
            deleted_at: item.deleted_at,
        });
    }
    // all_items is dropped here and every record wipes itself
    Ok(summaries)
}

// Ok(None) = no such item (null in JS)
#[tauri::command]
pub fn get_vault_item_detail(
    state: State<Mutex<AppState>>,
    id: String,
) -> Result<Option<VaultItemDetail>, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    // All items, reused_with compares it with every other one
    let all_items = items::read_all_items(&vault.connection, &vault.vault_key)?;

    for (item_id, item) in &all_items {
        if item_id != &id {
            continue;
        }

        let reused_with = reused_siblings(item_id, item, &all_items);
        let is_reused = !reused_with.is_empty();
        // None for an empty password
        let strength = if item.password.is_empty() {
            None
        } else {
            Some(strength::evaluate_strength(&item.password))
        };

        // The struct has no password field, so it can't be sent
        return Ok(Some(VaultItemDetail {
            id: item_id.clone(),
            title: item.title.clone(),
            username: item.username.clone(),
            website: item.website.clone(),
            is_favorite: item.is_favorite,
            is_reused,
            is_weak: strength::is_weak(&item.password),
            updated_at: item.updated_at,
            deleted_at: item.deleted_at,
            notes: item.notes.clone(),
            created_at: item.created_at,
            strength,
            reused_with,
        }));
    }
    Ok(None)
}

// The only command that sends a stored password to the webview, after the eye or Edit
#[tauri::command]
pub fn reveal_item_password(state: State<Mutex<AppState>>, id: String) -> Result<String, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    let item = read_existing_item(vault, &id)?;
    // This copy goes to JS and can't be wiped, the item wipes itself
    Ok(item.password.clone())
}

// The form sends every field, so the whole record is replaced
#[tauri::command]
pub fn update_vault_item(
    state: State<Mutex<AppState>>,
    id: String,
    input: VaultItemInput,
) -> Result<(), String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    check_input(&input)?;

    let old_item = read_existing_item(vault, &id)?;
    // A new record, because replacing a String field would free the old password unwiped
    let new_item = StoredItem {
        title: input.title.clone(),
        username: input.username.clone(),
        password: input.password.clone(),
        website: input.website.clone(),
        notes: input.notes.clone(),
        is_favorite: input.is_favorite,
        created_at: old_item.created_at,
        updated_at: now_millis()?,
        deleted_at: old_item.deleted_at,
    };
    items::update_item(&vault.connection, &vault.vault_key, &id, &new_item)
}

// A star isn't a change to the login, so updated_at stays
#[tauri::command]
pub fn toggle_favorite(state: State<Mutex<AppState>>, id: String) -> Result<(), String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    let mut item = read_existing_item(vault, &id)?;
    item.is_favorite = !item.is_favorite;
    items::update_item(&vault.connection, &vault.vault_key, &id, &item)
}

#[tauri::command]
pub fn move_to_trash(state: State<Mutex<AppState>>, id: String) -> Result<(), String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    let mut item = read_existing_item(vault, &id)?;
    item.deleted_at = Some(now_millis()?);
    items::update_item(&vault.connection, &vault.vault_key, &id, &item)
}

#[tauri::command]
pub fn restore_from_trash(state: State<Mutex<AppState>>, id: String) -> Result<(), String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    let mut item = read_existing_item(vault, &id)?;
    item.deleted_at = None;
    items::update_item(&vault.connection, &vault.vault_key, &id, &item)
}

#[tauri::command]
pub fn delete_permanently(state: State<Mutex<AppState>>, id: String) -> Result<(), String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    items::delete_item(&vault.connection, &id)
}

// The form checks this too, but a script can skip the form
fn check_input(input: &VaultItemInput) -> Result<(), String> {
    if input.title.trim().is_empty() {
        return Err("Title is required".to_string());
    }
    // chars() not len(), "ą" is one character but two bytes
    if input.title.chars().count() > MAX_TITLE {
        return Err("Title is too long".to_string());
    }
    if input.username.chars().count() > MAX_USERNAME {
        return Err("Username is too long".to_string());
    }
    if input.website.chars().count() > MAX_WEBSITE {
        return Err("Website is too long".to_string());
    }
    if input.password.chars().count() > MAX_PASSWORD {
        return Err("Password is too long".to_string());
    }
    if input.notes.chars().count() > MAX_NOTES {
        return Err("Notes are too long".to_string());
    }
    Ok(())
}

// Like read_item, but a missing id is an error (also used by clipboard.rs)
pub fn read_existing_item(vault: &UnlockedVault, id: &str) -> Result<StoredItem, String> {
    match items::read_item(&vault.connection, &vault.vault_key, id)? {
        Some(item) => Ok(item),
        None => Err(items::NOT_FOUND.to_string()),
    }
}

// Other items with the same password. Computed on every read, so it can't go stale
fn reused_siblings(
    id: &str,
    item: &StoredItem,
    all_items: &[(String, StoredItem)],
) -> Vec<ReusedSibling> {
    let mut siblings = Vec::new();
    // Empty passwords and Trash don't count
    if item.password.is_empty() || item.deleted_at.is_some() {
        return siblings;
    }

    for (other_id, other) in all_items {
        if other_id == id || other.deleted_at.is_some() {
            continue;
        }
        if other.password == item.password {
            siblings.push(ReusedSibling {
                id: other_id.clone(),
                title: other.title.clone(),
            });
        }
    }
    siblings
}

// ms since 1970 like Date.now(). A clock before 1970 is an error, not a panic
fn now_millis() -> Result<i64, String> {
    let since_1970 = match SystemTime::now().duration_since(UNIX_EPOCH) {
        Ok(duration) => duration,
        Err(_) => return Err("The system clock is wrong".to_string()),
    };
    // u128 to i64, which holds about 292 million years
    Ok(since_1970.as_millis() as i64)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(title: &str, password: &str, deleted_at: Option<i64>) -> StoredItem {
        StoredItem {
            title: title.to_string(),
            username: String::new(),
            password: password.to_string(),
            website: String::new(),
            notes: String::new(),
            is_favorite: false,
            created_at: 0,
            updated_at: 0,
            deleted_at,
        }
    }

    fn input(title: &str, password: &str) -> VaultItemInput {
        VaultItemInput {
            title: title.to_string(),
            username: String::new(),
            password: password.to_string(),
            website: String::new(),
            notes: String::new(),
            is_favorite: false,
        }
    }

    #[test]
    fn check_input_counts_characters_not_bytes() {
        // 200 characters but 400 bytes, len() would refuse it
        let title = "ą".repeat(MAX_TITLE);

        assert!(check_input(&input(&title, "")).is_ok());
    }

    #[test]
    fn check_input_refuses_one_character_over_the_limit() {
        let at_limit = "a".repeat(MAX_PASSWORD);
        let over_limit = "a".repeat(MAX_PASSWORD + 1);

        assert!(check_input(&input("GitHub", &at_limit)).is_ok());
        assert_eq!(
            check_input(&input("GitHub", &over_limit)).unwrap_err(),
            "Password is too long"
        );
    }

    #[test]
    fn reused_siblings_finds_other_items_with_the_same_password() {
        let all_items = [
            ("a".to_string(), item("GitHub", "same-password", None)),
            ("b".to_string(), item("GitLab", "same-password", None)),
            ("c".to_string(), item("Bank", "other-password", None)),
        ];

        let siblings = reused_siblings("a", &all_items[0].1, &all_items);

        assert_eq!(siblings.len(), 1);
        assert_eq!(siblings[0].id, "b");
        assert_eq!(siblings[0].title, "GitLab");
    }

    #[test]
    fn reused_siblings_ignores_the_trash_and_empty_passwords() {
        let all_items = [
            ("a".to_string(), item("GitHub", "same-password", None)),
            ("b".to_string(), item("Old", "same-password", Some(1000))),
            ("c".to_string(), item("Note", "", None)),
            ("d".to_string(), item("Other note", "", None)),
        ];

        // The only other item with this password is in the Trash
        assert!(reused_siblings("a", &all_items[0].1, &all_items).is_empty());
        // Two empty passwords aren't the same password
        assert!(reused_siblings("c", &all_items[2].1, &all_items).is_empty());
    }
}
