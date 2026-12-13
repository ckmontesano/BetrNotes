use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager, State, WebviewWindow};

use crate::error::{Error, Result};
use crate::notes::{self, NoteFile, NoteMeta};
use crate::search::{self, ContentCache, SearchHit};
use crate::settings::{self, Settings};
use crate::watcher::{self, FolderWatcher, OwnWrites};
use crate::menu;

pub struct AppState {
    pub settings: Mutex<Settings>,
    pub settings_existed: Mutex<bool>,
    pub own: OwnWrites,
    pub watcher: Mutex<Option<FolderWatcher>>,
    pub cache: Mutex<ContentCache>,
}

impl AppState {
    pub fn load() -> Self {
        let (s, existed) = settings::load(&settings::settings_path()).unwrap_or_else(|e| {
            log::warn!("Could not read settings, using defaults: {e}");
            (Settings::default(), false)
        });
        AppState {
            settings: Mutex::new(s),
            settings_existed: Mutex::new(existed),
            own: OwnWrites::default(),
            watcher: Mutex::new(None),
            cache: Mutex::new(ContentCache::default()),
        }
    }

    pub fn root(&self) -> PathBuf {
        settings::expand(&self.settings.lock().unwrap().notes_folder)
    }

    fn show_hidden(&self) -> bool {
        self.settings.lock().unwrap().files.show_hidden
    }
}

/// (Re)start watching the notes folder and let the webview load images from it.
pub fn refresh_folder_access(app: &AppHandle, state: &AppState) {
    let root = state.root();
    if root.is_dir()
        && let Err(e) = app.asset_protocol_scope().allow_directory(&root, true) {
            log::warn!("Could not allow image loading from {}: {e}", root.display());
        }
    let watch = state.settings.lock().unwrap().files.watch_changes;
    let mut slot = state.watcher.lock().unwrap();
    *slot = None; // drop the old watcher first
    if watch {
        *slot = watcher::start(app.clone(), root, state.own.clone());
    }
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    settings: Settings,
    settings_exists: bool,
    settings_path: String,
    notes_root: String,
    default_notes_folder: String,
    platform: &'static str,
    version: String,
}

fn platform() -> &'static str {
    if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else {
        "linux"
    }
}

fn app_info(app: &AppHandle, state: &AppState) -> AppInfo {
    // Copy the values out first: a lock taken inside the struct literal would stay
    // held for the whole expression, and `root()` locks the settings again (deadlock).
    let settings = state.settings.lock().unwrap().clone();
    let settings_exists = *state.settings_existed.lock().unwrap();
    let notes_root = settings::expand(&settings.notes_folder).to_string_lossy().into_owned();
    AppInfo {
        settings,
        settings_exists,
        settings_path: settings::display_path(&settings::settings_path()),
        notes_root,
        default_notes_folder: settings::display_path(&settings::default_notes_folder()),
        platform: platform(),
        version: app.package_info().version.to_string(),
    }
}

#[tauri::command]
pub fn get_app_info(app: AppHandle, state: State<AppState>) -> AppInfo {
    app_info(&app, &state)
}

#[tauri::command]
pub fn save_settings(app: AppHandle, state: State<AppState>, settings: Settings) -> Result<AppInfo> {
    settings::save(&settings::settings_path(), &settings)?;
    let (folder_changed, watch_changed) = {
        let mut cur = state.settings.lock().unwrap();
        let fc = cur.notes_folder != settings.notes_folder || cur.files.show_hidden != settings.files.show_hidden;
        let wc = cur.files.watch_changes != settings.files.watch_changes;
        *cur = settings;
        (fc, wc)
    };
    *state.settings_existed.lock().unwrap() = true;
    if folder_changed {
        state.cache.lock().unwrap().clear();
    }
    if folder_changed || watch_changed {
        refresh_folder_access(&app, &state);
    }
    Ok(app_info(&app, &state))
}

const STARTER_NOTE: &str = "Every note in BetrNotes is a plain Markdown file in your notes folder, so you can open it in any editor, back it up or sync it however you like.

## Find your way around

- **New note:** Mod+N
- **Open a note in a new tab:** Mod+T, then type to search
- **Switch tabs:** Ctrl+Tab and Ctrl+Shift+Tab
- **Hide the sidebar:** Mod+\\
- **Settings:** Mod+,

## Write in Markdown or rich text

Type `# ` for a heading, `- ` for a bullet, `[] ` for a checkbox and `> ` for a quote. Switch to the Markdown view from the toolbar to see the raw file.

- [ ] Star a note to add it to Favorites
- [ ] Open a second note in a new tab
- [ ] Delete this note when you're done

> Files first, app second. If BetrNotes disappears, your notes still make sense.
";

/// Create the notes folder (and optionally the Getting started note), then start watching it.
#[tauri::command]
pub fn ensure_notes_folder(app: AppHandle, state: State<AppState>, starter_note: bool) -> Result<Option<String>> {
    let root = state.root();
    std::fs::create_dir_all(&root)?;
    let mut created = None;
    if starter_note && !root.join("Getting started.md").exists() {
        let body = if platform() == "macos" { STARTER_NOTE.replace("Mod+", "⌘") } else { STARTER_NOTE.replace("Mod+", "Ctrl+") };
        created = Some(notes::create(&root, "", "Getting started", None, &body)?);
    }
    refresh_folder_access(&app, &state);
    Ok(created)
}

#[tauri::command]
pub fn list_notes(state: State<AppState>) -> Vec<NoteMeta> {
    notes::list(&state.root(), state.show_hidden())
}

#[tauri::command]
pub fn read_note(state: State<AppState>, path: String) -> Result<NoteFile> {
    notes::read(&state.root(), &path)
}

#[tauri::command]
pub fn write_note(state: State<AppState>, path: String, content: String) -> Result<u64> {
    let root = state.root();
    let abs = notes::resolve_note(&root, &path)?;
    state.own.record(&abs, content.as_bytes());
    notes::write(&root, &path, &content)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewNote {
    #[serde(default)]
    folder: String,
    #[serde(default)]
    title: String,
    date_prefix: Option<String>,
    #[serde(default)]
    content: String,
}

#[tauri::command]
pub fn create_note(state: State<AppState>, note: NewNote) -> Result<String> {
    let root = state.root();
    let title = if note.title.trim().is_empty() { "Untitled" } else { note.title.as_str() };
    let rel = notes::create(&root, &note.folder, title, note.date_prefix.as_deref(), &note.content)?;
    state.own.record(&root.join(&rel), note.content.as_bytes());
    Ok(rel)
}

#[tauri::command]
pub fn rename_note(state: State<AppState>, path: String, new_title: String) -> Result<String> {
    let root = state.root();
    let rel = notes::rename(&root, &path, &new_title)?;
    if let (Ok(old), Ok(bytes)) = (notes::resolve(&root, &path), std::fs::read(root.join(&rel))) {
        state.own.forget(&old);
        state.own.record(&root.join(&rel), &bytes);
    }
    Ok(rel)
}

#[tauri::command]
pub fn delete_note(state: State<AppState>, path: String) -> Result<()> {
    let to_trash = state.settings.lock().unwrap().files.delete_to_trash;
    notes::delete(&state.root(), &path, to_trash)
}

#[tauri::command]
pub fn search_notes(state: State<AppState>, query: String, limit: Option<usize>) -> Vec<SearchHit> {
    let root = state.root();
    let all = notes::list(&root, state.show_hidden());
    let mut cache = state.cache.lock().unwrap();
    search::search(&root, all, &query, &mut cache, now_ms(), limit.unwrap_or(200))
}

#[tauri::command]
pub fn count_markdown(folder: String) -> usize {
    notes::count_markdown(&settings::expand(&folder))
}

/// Shorten an absolute path to `~/…` form, for showing and storing folder choices.
#[tauri::command]
pub fn display_path(path: String) -> String {
    settings::display_path(&settings::expand(&path))
}

fn header(req: &Request, name: &str) -> Result<String> {
    let raw = req
        .headers()
        .get(name)
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| Error::msg(format!("Missing {name} header")))?;
    percent_decode(raw)
}

fn percent_decode(s: &str) -> Result<String> {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).map_err(|_| Error::msg("Bad header encoding"))?;
            out.push(u8::from_str_radix(hex, 16).map_err(|_| Error::msg("Bad header encoding"))?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| Error::msg("Bad header encoding"))
}

/// Save pasted or dropped image bytes. Body: raw bytes. Headers (URI-encoded):
/// `x-note-path` and `x-file-name`. Returns the link to put in the note.
#[tauri::command]
pub fn save_attachment(state: State<AppState>, request: Request) -> Result<String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err(Error::msg("Expected raw image bytes"));
    };
    let note = header(&request, "x-note-path")?;
    let name = header(&request, "x-file-name")?;
    let folder = state.settings.lock().unwrap().files.attachments_folder.clone();
    notes::save_attachment(&state.root(), &note, &folder, &name, bytes)
}

/// Copy an image file the user picked into the attachments folder.
#[tauri::command]
pub fn copy_attachment(state: State<AppState>, note_path: String, source: String) -> Result<String> {
    let src = PathBuf::from(&source);
    let bytes = std::fs::read(&src)?;
    let name = src.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "image.png".into());
    let folder = state.settings.lock().unwrap().files.attachments_folder.clone();
    notes::save_attachment(&state.root(), &note_path, &folder, &name, &bytes)
}

#[tauri::command]
pub fn reveal_note(state: State<AppState>, path: String) -> Result<()> {
    let abs = notes::resolve(&state.root(), &path)?;
    tauri_plugin_opener::reveal_item_in_dir(abs).map_err(|e| Error::msg(e.to_string()))
}

#[tauri::command]
pub fn set_menu_shortcuts(app: AppHandle, keys: HashMap<String, String>) -> Result<()> {
    menu::install(&app, &keys)?;
    Ok(())
}

/// `window.print()` is a no-op in WKWebView, so macOS prints through the native API.
#[tauri::command]
pub fn print_window(window: WebviewWindow) -> Result<()> {
    window.print()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::percent_decode;

    #[test]
    fn decodes_uri_components() {
        assert_eq!(percent_decode("Planning%2FQ1%20planning.md").unwrap(), "Planning/Q1 planning.md");
        assert_eq!(percent_decode("caf%C3%A9.png").unwrap(), "café.png");
        assert_eq!(percent_decode("plain").unwrap(), "plain");
    }
}

/// Receives the debug diagnostics script's reports and prints them to the terminal.
#[tauri::command]
pub fn frontend_log(level: String, message: String) {
    match level.as_str() {
        "error" => log::error!("[webview] {message}"),
        "warn" => log::warn!("[webview] {message}"),
        _ => log::info!("[webview] {message}"),
    }
}
