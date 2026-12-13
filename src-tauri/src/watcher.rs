//! Watches the notes folder and tells the front end when notes change outside
//! the app. Saves made by BetrNotes itself are recognised by content and skipped.

use std::collections::hash_map::DefaultHasher;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use notify_debouncer_full::notify::{RecommendedWatcher, RecursiveMode};
use notify_debouncer_full::{new_debouncer, DebounceEventResult, Debouncer, RecommendedCache};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::notes;

pub type FolderWatcher = Debouncer<RecommendedWatcher, RecommendedCache>;

/// Content hashes of files BetrNotes wrote, keyed by absolute path.
#[derive(Default, Clone)]
pub struct OwnWrites(Arc<Mutex<HashMap<PathBuf, u64>>>);

pub fn hash_bytes(b: &[u8]) -> u64 {
    let mut h = DefaultHasher::new();
    b.hash(&mut h);
    h.finish()
}

impl OwnWrites {
    pub fn record(&self, path: &Path, content: &[u8]) {
        self.0.lock().unwrap().insert(path.to_path_buf(), hash_bytes(content));
    }

    pub fn forget(&self, path: &Path) {
        self.0.lock().unwrap().remove(path);
    }

    /// True if the file on disk is exactly what BetrNotes last wrote there.
    fn is_own(&self, path: &Path) -> bool {
        let map = self.0.lock().unwrap();
        match (map.get(path), std::fs::read(path)) {
            (Some(h), Ok(bytes)) => *h == hash_bytes(&bytes),
            _ => false,
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotesChanged {
    /// Relative paths of Markdown files that changed, appeared or disappeared.
    pub paths: Vec<String>,
}

pub fn start(app: AppHandle, root: PathBuf, own: OwnWrites) -> Option<FolderWatcher> {
    if !root.is_dir() {
        return None;
    }
    let watch_root = root.clone();
    let handler = move |res: DebounceEventResult| {
        let Ok(events) = res else { return };
        let mut paths: Vec<String> = Vec::new();
        for ev in events {
            for p in &ev.paths {
                let hidden = p
                    .strip_prefix(&watch_root)
                    .ok()
                    .is_some_and(|r| r.components().any(|c| c.as_os_str().to_string_lossy().starts_with('.')));
                if hidden {
                    continue;
                }
                // A folder created, removed or renamed may contain notes: report it so the list refreshes.
                let relevant = notes::is_markdown(p) || p.is_dir() || p.extension().is_none();
                if !relevant || (p.is_file() && own.is_own(p)) {
                    continue;
                }
                if let Some(rel) = notes::rel_of(&watch_root, p)
                    && !paths.contains(&rel) {
                        paths.push(rel);
                    }
            }
        }
        if !paths.is_empty() {
            let _ = app.emit("notes-changed", NotesChanged { paths });
        }
    };
    let mut debouncer = new_debouncer(Duration::from_millis(400), None, handler).ok()?;
    debouncer.watch(&root, RecursiveMode::Recursive).ok()?;
    Some(debouncer)
}
