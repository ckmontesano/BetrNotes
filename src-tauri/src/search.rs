//! Note picker search. Titles outrank paths, paths outrank body text, and
//! recently edited notes win ties. File contents are cached by modified time.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::notes::{self, NoteMeta};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    #[serde(flatten)]
    pub note: NoteMeta,
    pub score: f64,
    /// A line of body text around the first match, when the body matched.
    pub snippet: Option<String>,
}

#[derive(Default)]
pub struct ContentCache {
    entries: HashMap<PathBuf, (u64, String)>,
}

impl ContentCache {
    fn lowercase_body(&mut self, abs: &Path, modified: u64) -> Option<&str> {
        let fresh = self.entries.get(abs).is_some_and(|(m, _)| *m == modified);
        if !fresh {
            let text = fs::read_to_string(abs).ok()?;
            self.entries.insert(abs.to_path_buf(), (modified, text));
        }
        self.entries.get(abs).map(|(_, t)| t.as_str())
    }

    pub fn clear(&mut self) {
        self.entries.clear();
    }
}

fn word_start(hay: &str, idx: usize) -> bool {
    idx == 0 || hay[..idx].chars().next_back().is_some_and(|c| !c.is_alphanumeric())
}

/// Score a title against the query: 0 if not every token is in it.
fn title_score(title: &str, query: &str, tokens: &[&str]) -> f64 {
    let t = title.to_lowercase();
    if t == query {
        return 1000.0;
    }
    if t.starts_with(query) {
        return 700.0;
    }
    if let Some(i) = t.find(query) {
        return if word_start(&t, i) { 500.0 } else { 350.0 };
    }
    if tokens.iter().all(|tok| t.contains(tok)) {
        let starts = tokens.iter().filter(|tok| t.find(**tok).is_some_and(|i| word_start(&t, i))).count();
        return 250.0 + 20.0 * starts as f64;
    }
    0.0
}

fn snippet_around(body: &str, needle_lower: &str) -> Option<String> {
    let lower = body.to_lowercase();
    let idx = lower.find(needle_lower)?;
    // Map the lowercase byte index back onto the original line when lengths agree.
    let src = if lower.len() == body.len() { body } else { &lower };
    let line_start = src[..idx].rfind('\n').map(|i| i + 1).unwrap_or(0);
    let line_end = src[idx..].find('\n').map(|i| idx + i).unwrap_or(src.len());
    let line = &src[line_start..line_end];
    let pos = idx - line_start;
    let chars: Vec<char> = line.chars().collect();
    let char_pos = line[..pos].chars().count();
    let from = char_pos.saturating_sub(40);
    let to = (char_pos + 80).min(chars.len());
    let mut s: String = chars[from..to].iter().collect();
    s = strip_inline_markdown(s.trim().trim_start_matches(['#', '>', '-', '*', ' ']).trim());
    if from > 0 {
        s.insert(0, '…');
    }
    if to < chars.len() {
        s.push('…');
    }
    Some(s)
}

/// Drop emphasis markers and link targets so a snippet reads as text.
fn strip_inline_markdown(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let chars: Vec<char> = s.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        match c {
            '*' | '_' | '`' | '~' => {}
            '[' if chars.get(i + 1) == Some(&' ') || chars.get(i + 1) == Some(&'x') || chars.get(i + 1) == Some(&'X') => {
                // Task box "[ ] " / "[x] "
                if chars.get(i + 2) == Some(&']') {
                    i += 3;
                    while chars.get(i) == Some(&' ') {
                        i += 1;
                    }
                    continue;
                }
                out.push(c);
            }
            ']' if chars.get(i + 1) == Some(&'(') => {
                // "](target)" -> skip the target
                if let Some(end) = chars[i..].iter().position(|&ch| ch == ')') {
                    i += end + 1;
                    continue;
                }
            }
            '[' | '!' if c == '[' || chars.get(i + 1) == Some(&'[') => {}
            _ => out.push(c),
        }
        i += 1;
    }
    out
}

/// Recency bonus: up to 40 points, halving every week.
fn recency(modified: u64, now: u64) -> f64 {
    let age_days = now.saturating_sub(modified) as f64 / 86_400_000.0;
    40.0 * 0.5f64.powf(age_days / 7.0)
}

pub fn search(root: &Path, all: Vec<NoteMeta>, query: &str, cache: &mut ContentCache, now: u64, limit: usize) -> Vec<SearchHit> {
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return all.into_iter().take(limit).map(|note| SearchHit { note, score: 0.0, snippet: None }).collect();
    }
    let tokens: Vec<&str> = q.split_whitespace().collect();
    let mut hits: Vec<SearchHit> = Vec::new();
    for note in all {
        let mut score = title_score(&note.title, &q, &tokens);
        let mut snippet = None;
        if score == 0.0 {
            let path = note.path.to_lowercase();
            if tokens.iter().all(|t| path.contains(t)) {
                score = 150.0;
            }
        }
        if score == 0.0 {
            let Ok(abs) = notes::resolve(root, &note.path) else { continue };
            let Some(body) = cache.lowercase_body(&abs, note.modified) else { continue };
            let lower = body.to_lowercase();
            let haystack = format!("{} {}", note.path.to_lowercase(), lower);
            if !tokens.iter().all(|t| haystack.contains(t)) {
                continue;
            }
            let count = lower.matches(tokens[0]).count().min(10);
            score = 50.0 + 4.0 * count as f64;
            let probe = if lower.contains(&q) { q.as_str() } else { tokens[0] };
            snippet = snippet_around(body, probe);
        }
        score += recency(note.modified, now);
        hits.push(SearchHit { note, score, snippet });
    }
    hits.sort_by(|a, b| b.score.total_cmp(&a.score).then_with(|| b.note.modified.cmp(&a.note.modified)));
    hits.truncate(limit);
    hits
}

#[cfg(test)]
mod tests {
    use super::*;

    fn note(dir: &Path, rel: &str, body: &str, modified: u64) -> NoteMeta {
        let p = dir.join(rel);
        fs::create_dir_all(p.parent().unwrap()).unwrap();
        fs::write(&p, body).unwrap();
        let title = p.file_stem().unwrap().to_string_lossy().into_owned();
        let folder = rel.rsplit_once('/').map(|(f, _)| f.to_string()).unwrap_or_default();
        NoteMeta { path: rel.into(), title, folder, modified, size: body.len() as u64 }
    }

    #[test]
    fn ranks_title_then_path_then_body() {
        let d = tempfile::tempdir().unwrap();
        let now = 100 * 86_400_000;
        let all = vec![
            note(d.path(), "Body mention.md", "we discussed the roadmap today", now),
            note(d.path(), "Roadmap/Ideas.md", "x", now),
            note(d.path(), "Product roadmap.md", "x", now - 30 * 86_400_000),
            note(d.path(), "Roadmap.md", "x", now - 60 * 86_400_000),
        ];
        let mut cache = ContentCache::default();
        let hits = search(d.path(), all, "roadmap", &mut cache, now, 10);
        let order: Vec<_> = hits.iter().map(|h| h.note.path.as_str()).collect();
        assert_eq!(order, vec!["Roadmap.md", "Product roadmap.md", "Roadmap/Ideas.md", "Body mention.md"]);
        assert_eq!(hits[3].snippet.as_deref(), Some("we discussed the roadmap today"));
    }

    #[test]
    fn snippets_drop_markdown_syntax() {
        assert_eq!(strip_inline_markdown("ship the **desktop beta**, see [Product roadmap](Product%20roadmap.md)."), "ship the desktop beta, see Product roadmap.");
        assert_eq!(strip_inline_markdown("[x] File watcher with `notify`"), "File watcher with notify");
        assert_eq!(strip_inline_markdown("![shot](a.png) after"), "shot after");
    }

    #[test]
    fn all_tokens_required_and_empty_query_lists_everything() {
        let d = tempfile::tempdir().unwrap();
        let all = vec![
            note(d.path(), "Trip to Lisbon.md", "pastel de nata", 2),
            note(d.path(), "Trip to Porto.md", "wine", 1),
        ];
        let mut cache = ContentCache::default();
        let hits = search(d.path(), all.clone(), "trip nata", &mut cache, 10, 10);
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].note.title, "Trip to Lisbon");
        assert_eq!(search(d.path(), all, "  ", &mut cache, 10, 10).len(), 2);
    }
}
