//! Operations on the notes folder. Every note path crossing the IPC boundary is
//! relative to the notes folder and `/`-separated; `resolve` keeps it inside.

use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::Serialize;
use walkdir::WalkDir;

use crate::error::{Error, Result};

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NoteMeta {
    pub path: String,
    pub title: String,
    pub folder: String,
    /// Milliseconds since the Unix epoch.
    pub modified: u64,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteFile {
    pub content: String,
    pub modified: u64,
}

pub fn is_markdown(p: &Path) -> bool {
    p.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("md") || e.eq_ignore_ascii_case("markdown"))
}

fn is_hidden_name(name: &str) -> bool {
    name.starts_with('.')
}

/// Join a relative path onto the root, refusing anything that could escape it.
pub fn resolve(root: &Path, rel: &str) -> Result<PathBuf> {
    let rel_path = Path::new(rel);
    if rel.is_empty() {
        return Err(Error::msg("Empty path"));
    }
    for c in rel_path.components() {
        match c {
            Component::Normal(_) => {}
            Component::CurDir => {}
            _ => return Err(Error::msg(format!("Path must stay inside the notes folder: {rel}"))),
        }
    }
    Ok(root.join(rel_path))
}

pub fn resolve_note(root: &Path, rel: &str) -> Result<PathBuf> {
    let p = resolve(root, rel)?;
    if !is_markdown(&p) {
        return Err(Error::msg(format!("Not a Markdown file: {rel}")));
    }
    Ok(p)
}

/// Relative, `/`-separated form of a path under root.
pub fn rel_of(root: &Path, abs: &Path) -> Option<String> {
    let rel = abs.strip_prefix(root).ok()?;
    let parts: Vec<String> = rel.components().map(|c| c.as_os_str().to_string_lossy().into_owned()).collect();
    if parts.is_empty() { None } else { Some(parts.join("/")) }
}

pub fn modified_ms(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn meta_for(root: &Path, abs: &Path) -> Option<NoteMeta> {
    let rel = rel_of(root, abs)?;
    let md = fs::metadata(abs).ok()?;
    let title = abs.file_stem()?.to_string_lossy().into_owned();
    let folder = rel.rsplit_once('/').map(|(f, _)| f.to_string()).unwrap_or_default();
    Some(NoteMeta { path: rel, title, folder, modified: modified_ms(&md), size: md.len() })
}

/// Every Markdown file under root, newest first.
pub fn list(root: &Path, show_hidden: bool) -> Vec<NoteMeta> {
    if !root.is_dir() {
        return Vec::new();
    }
    let mut out: Vec<NoteMeta> = WalkDir::new(root)
        .into_iter()
        .filter_entry(|e| {
            e.depth() == 0 || show_hidden || !is_hidden_name(&e.file_name().to_string_lossy())
        })
        .filter_map(|e| e.ok())
        .filter(|e| is_markdown(e.path()) && e.path().is_file())
        .filter_map(|e| meta_for(root, e.path()))
        .collect();
    out.sort_by(|a, b| b.modified.cmp(&a.modified).then_with(|| a.path.cmp(&b.path)));
    out
}

pub fn count_markdown(folder: &Path) -> usize {
    list(folder, false).len()
}

pub fn read(root: &Path, rel: &str) -> Result<NoteFile> {
    let p = resolve_note(root, rel)?;
    let bytes = fs::read(&p)?;
    let content = String::from_utf8(bytes).unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned());
    let modified = modified_ms(&fs::metadata(&p)?);
    Ok(NoteFile { content, modified })
}

/// Write through a temporary file in the same folder, then rename over the target,
/// so a crash never leaves a half-written note.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<()> {
    let dir = path.parent().ok_or_else(|| Error::msg("Path has no parent folder"))?;
    fs::create_dir_all(dir)?;
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let tmp = dir.join(format!(".{name}.betrnotes-{}.tmp", std::process::id()));
    {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
    }
    if let Err(e) = fs::rename(&tmp, path) {
        let _ = fs::remove_file(&tmp);
        return Err(e.into());
    }
    Ok(())
}

pub fn write(root: &Path, rel: &str, content: &str) -> Result<u64> {
    let p = resolve_note(root, rel)?;
    write_atomic(&p, content.as_bytes())?;
    Ok(modified_ms(&fs::metadata(&p)?))
}

/// Make a title safe as a file name on every platform.
pub fn sanitize_title(title: &str) -> String {
    let cleaned: String = title
        .chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '-',
            c if c.is_control() => ' ',
            c => c,
        })
        .collect();
    let trimmed = cleaned.trim().trim_start_matches('.').trim_end_matches(['.', ' ']).trim();
    let mut s: String = trimmed.chars().take(120).collect();
    // Windows reserves these names regardless of extension.
    const RESERVED: [&str; 22] = [
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
        "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    if RESERVED.iter().any(|r| r.eq_ignore_ascii_case(&s)) {
        s.push('_');
    }
    if s.is_empty() { "Untitled".into() } else { s }
}

/// `dir/stem.ext`, or `dir/stem 2.ext`, `dir/stem 3.ext`… if taken.
fn unique_path(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let first = dir.join(format!("{stem}.{ext}"));
    if !first.exists() {
        return first;
    }
    (2..)
        .map(|n| dir.join(format!("{stem} {n}.{ext}")))
        .find(|p| !p.exists())
        .expect("unbounded range")
}

/// Create an empty note and return its relative path.
pub fn create(root: &Path, folder: &str, title: &str, date_prefix: Option<&str>, content: &str) -> Result<String> {
    let dir = if folder.is_empty() { root.to_path_buf() } else { resolve(root, folder)? };
    fs::create_dir_all(&dir)?;
    let mut stem = sanitize_title(title);
    if let Some(d) = date_prefix.filter(|d| !d.is_empty()) {
        stem = format!("{} {stem}", sanitize_title(d));
    }
    let p = unique_path(&dir, &stem, "md");
    // create_new avoids clobbering a file that appeared since the exists() check.
    let mut f = fs::OpenOptions::new().write(true).create_new(true).open(&p)?;
    f.write_all(content.as_bytes())?;
    rel_of(root, &p).ok_or_else(|| Error::msg("Created note is outside the notes folder"))
}

/// Rename a note within its folder; returns the new relative path.
pub fn rename(root: &Path, rel: &str, new_title: &str) -> Result<String> {
    let from = resolve_note(root, rel)?;
    let dir = from.parent().ok_or_else(|| Error::msg("Note has no folder"))?;
    let ext = from.extension().and_then(|e| e.to_str()).unwrap_or("md").to_string();
    let to = dir.join(format!("{}.{ext}", sanitize_title(new_title)));
    if to == from {
        return Ok(rel.to_string());
    }
    let case_only = to.to_string_lossy().to_lowercase() == from.to_string_lossy().to_lowercase();
    if to.exists() && !case_only {
        return Err(Error::msg(format!(
            "A note named “{}” already exists in this folder.",
            to.file_stem().unwrap_or_default().to_string_lossy()
        )));
    }
    fs::rename(&from, &to)?;
    rel_of(root, &to).ok_or_else(|| Error::msg("Renamed note is outside the notes folder"))
}

pub fn delete(root: &Path, rel: &str, to_trash: bool) -> Result<()> {
    let p = resolve_note(root, rel)?;
    if to_trash {
        trash::delete(&p)?;
    } else {
        fs::remove_file(&p)?;
    }
    Ok(())
}

/// Save an attachment under the attachments folder and return the path to use
/// in the note's Markdown, relative to the note's own folder.
pub fn save_attachment(root: &Path, note_rel: &str, attachments: &str, file_name: &str, bytes: &[u8]) -> Result<String> {
    let note = resolve_note(root, note_rel)?;
    let att_dir = resolve(root, if attachments.is_empty() { "_attachments" } else { attachments.trim_end_matches('/') })?;
    fs::create_dir_all(&att_dir)?;
    let name = Path::new(file_name);
    let stem = sanitize_title(&name.file_stem().unwrap_or_default().to_string_lossy());
    let ext = name.extension().and_then(|e| e.to_str()).unwrap_or("png").to_ascii_lowercase();
    let target = unique_path(&att_dir, &stem, &ext);
    write_atomic(&target, bytes)?;
    Ok(relative_link(note.parent().unwrap_or(root), &target))
}

/// Path from `from_dir` to `to`, `/`-separated, spaces encoded for Markdown.
pub fn relative_link(from_dir: &Path, to: &Path) -> String {
    let from: Vec<_> = from_dir.components().collect();
    let target: Vec<_> = to.components().collect();
    let common = from.iter().zip(&target).take_while(|(a, b)| a == b).count();
    let mut parts: Vec<String> = std::iter::repeat_n("..".to_string(), from.len() - common).collect();
    parts.extend(target[common..].iter().map(|c| c.as_os_str().to_string_lossy().into_owned()));
    parts.join("/").replace(' ', "%20")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup() -> tempfile::TempDir {
        let d = tempfile::tempdir().unwrap();
        fs::create_dir_all(d.path().join("Planning")).unwrap();
        fs::create_dir_all(d.path().join(".hidden")).unwrap();
        fs::write(d.path().join("Planning/Q1 planning.md"), "# Q1").unwrap();
        fs::write(d.path().join("Reading list.md"), "books").unwrap();
        fs::write(d.path().join(".hidden/secret.md"), "x").unwrap();
        fs::write(d.path().join("image.png"), "x").unwrap();
        d
    }

    #[test]
    fn lists_markdown_and_skips_hidden() {
        let d = setup();
        let mut paths: Vec<_> = list(d.path(), false).into_iter().map(|n| n.path).collect();
        paths.sort();
        assert_eq!(paths, vec!["Planning/Q1 planning.md", "Reading list.md"]);
        assert_eq!(list(d.path(), true).len(), 3);
        let q1 = list(d.path(), false).into_iter().find(|n| n.title == "Q1 planning").unwrap();
        assert_eq!(q1.folder, "Planning");
    }

    #[test]
    fn resolve_refuses_escape() {
        let d = setup();
        assert!(resolve(d.path(), "../x.md").is_err());
        assert!(resolve(d.path(), "/etc/passwd").is_err());
        assert!(resolve(d.path(), "Planning/../../x.md").is_err());
        assert!(resolve_note(d.path(), "image.png").is_err());
        assert!(resolve_note(d.path(), "Planning/Q1 planning.md").is_ok());
    }

    #[test]
    fn create_rename_delete() {
        let d = setup();
        let a = create(d.path(), "", "Untitled", None, "").unwrap();
        let b = create(d.path(), "", "Untitled", None, "").unwrap();
        assert_eq!(a, "Untitled.md");
        assert_eq!(b, "Untitled 2.md");
        let c = create(d.path(), "Planning", "a/b: c?", Some("2026-12-13"), "hi").unwrap();
        assert_eq!(c, "Planning/2026-12-13 a-b- c-.md");
        assert_eq!(read(d.path(), &c).unwrap().content, "hi");

        let r = rename(d.path(), &a, "Groceries").unwrap();
        assert_eq!(r, "Groceries.md");
        assert!(rename(d.path(), &b, "Groceries").is_err());
        assert_eq!(rename(d.path(), &r, "groceries").unwrap(), "groceries.md");

        delete(d.path(), &b, false).unwrap();
        assert!(!d.path().join("Untitled 2.md").exists());
    }

    #[test]
    fn write_is_atomic_and_leaves_no_temp() {
        let d = setup();
        write(d.path(), "New/Deep note.md", "hello").unwrap();
        assert_eq!(fs::read_to_string(d.path().join("New/Deep note.md")).unwrap(), "hello");
        let leftovers: Vec<_> = fs::read_dir(d.path().join("New")).unwrap().filter_map(|e| e.ok())
            .filter(|e| e.file_name().to_string_lossy().ends_with(".tmp")).collect();
        assert!(leftovers.is_empty());
    }

    #[test]
    fn attachments_link_relative_to_note() {
        let d = setup();
        let link = save_attachment(d.path(), "Planning/Q1 planning.md", "_attachments", "My shot.PNG", b"img").unwrap();
        assert_eq!(link, "../_attachments/My%20shot.png");
        let link2 = save_attachment(d.path(), "Reading list.md", "_attachments", "My shot.png", b"img").unwrap();
        assert_eq!(link2, "_attachments/My%20shot%202.png");
    }

    #[test]
    fn sanitize_handles_reserved_and_empty() {
        assert_eq!(sanitize_title("  ...  "), "Untitled");
        assert_eq!(sanitize_title("con"), "con_");
        assert_eq!(sanitize_title(".env notes"), "env notes");
    }
}
