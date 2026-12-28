//! A review contains relative file names, counts and fingerprints, never note bodies.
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
    warnings: Vec<String>,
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
        let prefix = format!("{}/", relative(Path::new(""), root).trim_end_matches('/'));
        let warnings = plan
            .blockers
            .iter()
            .map(|message| {
                let message = message.replace('\\', "/");
                message.strip_prefix(&prefix).unwrap_or(&message).to_owned()
            })
            .collect();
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
