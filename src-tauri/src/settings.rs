//! `.settings.json`: always stored in `<Documents>/BetrNotes/`, wherever notes live.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::error::Result;
use crate::notes::write_atomic;

pub const SETTINGS_FILE: &str = ".settings.json";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub version: u32,
    /// Where notes live. Stored as written (may start with `~`).
    pub notes_folder: String,
    pub appearance: Appearance,
    pub editor: EditorSettings,
    pub files: FileSettings,
    pub printing: Printing,
    /// Overrides of default shortcuts: action id -> accelerator like `Mod+Shift+L`.
    pub shortcuts: BTreeMap<String, String>,
    pub updates: Updates,
    pub session: Session,
    pub onboarding: Onboarding,
    /// Keys written by newer versions are kept rather than dropped.
    #[serde(flatten)]
    pub extra: BTreeMap<String, serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Appearance {
    pub theme: String,          // light | dark | system
    pub accent: String,         // blue | graphite | teal | rust | violet
    pub interface_size: String, // small | default | large
    pub note_font: String,      // sans | serif | mono
    pub note_width: String,     // narrow | wide | full
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct EditorSettings {
    pub default_view: String, // rich | markdown
    pub markdown_shortcuts: bool,
    pub spellcheck: bool,
    pub smart_quotes: bool,
    pub show_word_count: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct FileSettings {
    pub new_note_name: String, // title | dateTitle
    pub attachments_folder: String,
    pub recents_count: u32,
    pub watch_changes: bool,
    pub delete_to_trash: bool,
    pub show_hidden: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Printing {
    pub paper: String, // letter | a4
    pub path_and_date: bool,
    pub page_numbers: bool,
    pub link_addresses: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Updates {
    pub auto_check: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Session {
    pub reopen_tabs: bool,
    /// Note paths relative to the notes folder, `/`-separated.
    pub favorites: Vec<String>,
    pub recents: Vec<String>,
    /// Open tabs; `null` is a "New tab" picker.
    pub open_tabs: Vec<Option<String>>,
    pub active_tab: usize,
    pub sidebar_collapsed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Onboarding {
    pub completed: bool,
    pub starter_note: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            version: 1,
            notes_folder: display_path(&default_notes_folder()),
            appearance: Appearance::default(),
            editor: EditorSettings::default(),
            files: FileSettings::default(),
            printing: Printing::default(),
            shortcuts: BTreeMap::new(),
            updates: Updates { auto_check: true },
            session: Session { reopen_tabs: true, ..Default::default() },
            onboarding: Onboarding::default(),
            extra: BTreeMap::new(),
        }
    }
}

impl Default for Appearance {
    fn default() -> Self {
        Appearance {
            theme: "system".into(),
            accent: "blue".into(),
            interface_size: "default".into(),
            note_font: "sans".into(),
            note_width: "wide".into(),
        }
    }
}

impl Default for EditorSettings {
    fn default() -> Self {
        EditorSettings {
            default_view: "rich".into(),
            markdown_shortcuts: true,
            spellcheck: true,
            smart_quotes: false,
            show_word_count: true,
        }
    }
}

impl Default for FileSettings {
    fn default() -> Self {
        FileSettings {
            new_note_name: "title".into(),
            attachments_folder: "_attachments".into(),
            recents_count: 10,
            watch_changes: true,
            delete_to_trash: true,
            show_hidden: false,
        }
    }
}

impl Default for Printing {
    fn default() -> Self {
        Printing { paper: "letter".into(), path_and_date: true, page_numbers: true, link_addresses: true }
    }
}

impl Default for Updates {
    fn default() -> Self {
        Updates { auto_check: true }
    }
}

fn home() -> PathBuf {
    dirs::home_dir().unwrap_or_else(|| PathBuf::from("."))
}

/// The platform's Documents folder (falls back to `~/Documents`).
pub fn documents_dir() -> PathBuf {
    dirs::document_dir().unwrap_or_else(|| home().join("Documents"))
}

pub fn default_notes_folder() -> PathBuf {
    documents_dir().join("BetrNotes")
}

pub fn settings_path() -> PathBuf {
    default_notes_folder().join(SETTINGS_FILE)
}

/// Expand a leading `~` to the home folder.
pub fn expand(p: &str) -> PathBuf {
    if p == "~" {
        return home();
    }
    if let Some(rest) = p.strip_prefix("~/").or_else(|| p.strip_prefix("~\\")) {
        return home().join(rest);
    }
    PathBuf::from(p)
}

/// Shorten a path under the home folder to `~/…` for display and storage.
pub fn display_path(p: &Path) -> String {
    let h = home();
    match p.strip_prefix(&h) {
        Ok(rest) if !rest.as_os_str().is_empty() => {
            format!("~/{}", rest.to_string_lossy().replace('\\', "/"))
        }
        _ => p.to_string_lossy().into_owned(),
    }
}

/// Load settings. Returns `(settings, existed)`; a missing file gives defaults.
pub fn load(path: &Path) -> Result<(Settings, bool)> {
    match fs::read_to_string(path) {
        Ok(text) => Ok((serde_json::from_str(&text)?, true)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok((Settings::default(), false)),
        Err(e) => Err(e.into()),
    }
}

pub fn save(path: &Path, s: &Settings) -> Result<()> {
    let mut json = serde_json::to_string_pretty(s)?;
    json.push('\n');
    write_atomic(path, json.as_bytes())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn partial_file_fills_defaults_and_keeps_unknown_keys() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join(SETTINGS_FILE);
        fs::write(&p, r#"{"version":1,"appearance":{"theme":"dark"},"future":{"x":1}}"#).unwrap();
        let (s, existed) = load(&p).unwrap();
        assert!(existed);
        assert_eq!(s.appearance.theme, "dark");
        assert_eq!(s.appearance.accent, "blue");
        assert!(s.editor.markdown_shortcuts);
        save(&p, &s).unwrap();
        let text = fs::read_to_string(&p).unwrap();
        assert!(text.contains("\"future\""));
        assert!(text.contains("\"notesFolder\""));
    }

    #[test]
    fn missing_file_gives_defaults() {
        let dir = tempfile::tempdir().unwrap();
        let (s, existed) = load(&dir.path().join("nope.json")).unwrap();
        assert!(!existed);
        assert_eq!(s, Settings::default());
    }

    #[test]
    fn tilde_round_trip() {
        let p = home().join("Documents").join("BetrNotes");
        assert_eq!(display_path(&p), "~/Documents/BetrNotes");
        assert_eq!(expand("~/Documents/BetrNotes"), p);
    }
}
