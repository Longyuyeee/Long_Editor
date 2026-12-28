//! A review contains library-relative names, link targets and fingerprints, never note bodies.
//! It narrows what the move transaction may do. It cannot authorize any writes.
use super::file_move_links::MoveLinkPlan;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::Path;

#[derive(Debug, Default, Serialize, Deserialize)]
pub struct MoveReview {
    pub rows: Vec<ImpactRow>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImpactRow {
    source: String,
    target: String,
    documents: Vec<ImpactDocument>,
    warnings: Vec<MoveWarning>,
}

#[derive(Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
struct ImpactDocument {
    path: String,
    count: usize,
    snapshot: String,
}

fn relative(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
pub struct MoveWarning {
    path: String,
    line: usize,
    target: String,
    reason: String,
    snapshot: String,
}

impl MoveWarning {
    pub(crate) fn from_link(
        root: &Path,
        link: &super::archive_dependencies::DependencyEvidence,
        reason: &str,
    ) -> Self {
        Self {
            path: relative(root, Path::new(&link.document)),
            line: link.line,
            target: link.target.clone(),
            reason: reason.to_owned(),
            snapshot: link.snapshot_sha256.clone(),
        }
    }

    pub(crate) fn describe(&self) -> String {
        format!(
            "{} 第 {} 行{}：{}",
            self.path, self.line, self.reason, self.target
        )
    }

    fn excerpt(&self, root: &str) -> Result<String, String> {
        use std::io::Read;
        let guard = super::workspace_guard::WorkspaceGuard::new(root)?;
        let path = guard.resolve_existing_file(&self.path, &["md", "markdown"])?;
        let mut text = String::new();
        std::fs::File::open(&path)
            .map_err(|e| e.to_string())?
            .take(2 * 1024 * 1024 + 1)
            .read_to_string(&mut text)
            .map_err(|e| e.to_string())?;
        if text.len() > 2 * 1024 * 1024 || fingerprint(&text) != self.snapshot {
            return Err("文档已变化，请返回重新检查引用。".into());
        }
        let line = self
            .line
            .checked_sub(1)
            .and_then(|i| text.lines().nth(i))
            .ok_or("原文位置已变化")?;
        let offset = line.find(&self.target).unwrap_or(0);
        let left = line[..offset].chars().count().saturating_sub(80);
        let mut chars = line.chars().skip(left);
        let excerpt: String = chars.by_ref().take(360).collect();
        Ok(format!(
            "{}{}{}",
            if left > 0 { "…" } else { "" },
            excerpt,
            if chars.next().is_some() { "…" } else { "" }
        ))
    }
}

#[tauri::command]
pub async fn preview_library_move_reference(
    library_root: String,
    warning: MoveWarning,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || warning.excerpt(&library_root))
        .await
        .map_err(|e| e.to_string())?
}

fn fingerprint(text: &str) -> String {
    format!("{:x}", Sha256::digest(text.as_bytes()))
}

impl ImpactRow {
    pub(crate) fn new(root: &Path, old: &Path, new: &Path, plan: &MoveLinkPlan) -> Self {
        let mut documents: Vec<_> = plan
            .documents
            .iter()
            .map(|edit| ImpactDocument {
                path: relative(root, &edit.source),
                count: edit.changed_references,
                snapshot: fingerprint(&edit.original),
            })
            .collect();
        documents.sort();
        let warnings = plan.blockers.clone();
        Self {
            source: relative(root, old),
            target: relative(root, new),
            documents,
            warnings,
        }
    }
}

impl MoveReview {
    pub(crate) fn verify(
        &self,
        root: &Path,
        old: &Path,
        new: &Path,
        plan: &MoveLinkPlan,
    ) -> Result<(), String> {
        let current = ImpactRow::new(root, old, new, plan);
        if !self.rows.iter().any(|row| {
            row.source == current.source
                && row.target == current.target
                && row.warnings.is_empty()
                && current.warnings.is_empty()
                && row.documents == current.documents
        }) {
            return Err("目标位置或引用已变化，此项未执行。请重新查看后再操作。".into());
        }
        Ok(())
    }

    // Two selected images can be referenced in the same note. Account for our
    // own writes without ever accepting a new snapshot read from disk.
    pub(crate) fn advance<'a>(
        &mut self,
        root: &Path,
        old: &Path,
        new: &Path,
        edits: impl Iterator<Item = (&'a Path, &'a str)>,
    ) {
        let old = relative(root, old);
        let new = relative(root, new);
        self.rows.retain(|r| r.source != old);
        if self.rows.is_empty() {
            return;
        }
        let updates: std::collections::HashMap<_, _> = edits
            .map(|(path, body)| (relative(root, path), fingerprint(body)))
            .collect();
        for row in &mut self.rows {
            for doc in &mut row.documents {
                if let Some(snapshot) = updates.get(&doc.path) {
                    doc.snapshot.clone_from(snapshot);
                }
                if let Some(suffix) = doc.path.strip_prefix(&old) {
                    if suffix.is_empty() || suffix.starts_with('/') {
                        doc.path = format!("{new}{suffix}");
                    }
                }
            }
            row.documents.sort();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn excerpt_uses_the_reviewed_line_and_rejects_changes() {
        let f = super::super::test_workspace::TestWorkspace::new();
        let root = f.0.to_str().unwrap();
        let file = f.0.join("方案.md");
        let body = format!("正文\r\n{}![示例](lost.png)\r\n其他内容", "行".repeat(600));
        std::fs::write(&file, &body).unwrap();
        let plan =
            super::super::file_move_links::plan(root, &file, &f.0.join("archive/方案.md")).unwrap();
        let warning = &plan.blockers[0];
        assert_eq!(warning.path, "方案.md");
        assert_eq!(warning.line, 2);
        let excerpt = warning.excerpt(root).unwrap();
        assert!(
            excerpt.contains("![示例](lost.png)")
                && !excerpt.contains("正文")
                && excerpt.chars().count() < 140
        );
        std::fs::write(&file, "changed").unwrap();
        assert!(warning.excerpt(root).unwrap_err().contains("变化"));
    }
}
