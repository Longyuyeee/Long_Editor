use crate::services::file_move_journal::{FailureDisposition, MoveFailure};
use crate::services::file_move_review::{ImpactRow, MoveReview};
use crate::services::{reliable_write::write_utf8, workspace_guard::WorkspaceGuard};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};

pub(super) static OPERATIONS: Mutex<()> = Mutex::new(());

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathChange {
    pub old_path: String,
    pub new_path: String,
}
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OperationError {
    pub path: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub disposition: Option<FailureDisposition>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub recovery_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name_conflict: Option<bool>,
}
impl OperationError {
    pub(super) fn ordinary(path: String, message: String) -> Self {
        Self {
            path,
            message,
            disposition: None,
            recovery_id: None,
            name_conflict: None,
        }
    }
    pub(super) fn from_move(path: String, failure: MoveFailure) -> Self {
        Self {
            path,
            message: failure.message,
            disposition: Some(failure.disposition),
            recovery_id: failure.recovery_id,
            name_conflict: None,
        }
    }
}
#[derive(Default, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OperationResult {
    pub items: Vec<PathChange>,
    pub errors: Vec<OperationError>,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashEntry {
    pub id: String,
    pub original_path: String,
    pub name: String,
    pub deleted_at: u64,
    pub is_dir: bool,
}

pub(super) fn visible_item(
    guard: &WorkspaceGuard,
    input: &str,
    existing: bool,
) -> Result<PathBuf, String> {
    let path = if existing {
        guard.resolve_existing(input)?
    } else {
        guard.resolve_for_write(input)?
    };
    let relative = path.strip_prefix(guard.root()).map_err(|e| e.to_string())?;
    if relative.as_os_str().is_empty()
        || relative.components().any(|c| {
            let name = c.as_os_str().to_string_lossy();
            name.eq_ignore_ascii_case(".longedit") || name.eq_ignore_ascii_case(".misty_order.json")
        })
    {
        return Err("不能操作资料库根目录或内部配置文件".into());
    }
    Ok(path)
}

fn selected_sources(guard: &WorkspaceGuard, paths: &[String]) -> Result<Vec<PathBuf>, String> {
    let mut all = Vec::new();
    for path in paths {
        let path = visible_item(guard, path, true)?;
        if !all.contains(&path) {
            all.push(path);
        }
    }
    Ok(all
        .iter()
        .filter(|path| {
            !all.iter()
                .any(|parent| *path != parent && path.starts_with(parent))
        })
        .cloned()
        .collect())
}

fn available_copy_name(target: &Path, source: &Path) -> Result<PathBuf, String> {
    copy_name_excluding(target, source, &std::collections::HashSet::new())
}

fn copy_name_excluding(
    target: &Path,
    source: &Path,
    reserved: &std::collections::HashSet<PathBuf>,
) -> Result<PathBuf, String> {
    copy_name_for_kind(target, source, source.is_dir(), reserved)
}

fn copy_name_for_kind(
    target: &Path,
    source: &Path,
    is_dir: bool,
    reserved: &std::collections::HashSet<PathBuf>,
) -> Result<PathBuf, String> {
    let name = source.file_name().ok_or("文件名不可用")?.to_string_lossy();
    // Compound extensions (e.g. .table.json) must retain their format identity.
    let suffix = if is_dir {
        String::new()
    } else {
        crate::formats::file_registry::file_format_for_path(source)
            .ok()
            .and_then(|format| {
                format
                    .extensions
                    .iter()
                    .filter(|extension| name.to_lowercase().ends_with(extension.as_str()))
                    .max_by_key(|extension| extension.len())
                    .cloned()
            })
            .or_else(|| {
                source
                    .extension()
                    .map(|ext| format!(".{}", ext.to_string_lossy()))
            })
            .unwrap_or_default()
    };
    let stem = &name[..name.len() - suffix.len()];
    for n in 1..=10000 {
        let counter = if n == 1 {
            String::new()
        } else {
            format!(" {n}")
        };
        let candidate = target.join(format!("{stem} - 副本{counter}{suffix}"));
        if !candidate.exists() && !reserved.contains(&candidate) {
            return Ok(candidate);
        }
    }
    Err("同名副本过多，请选择其他目录".into())
}

fn copy_tree(source: &Path, target: &Path, created: &mut bool) -> Result<(), String> {
    let metadata = fs::symlink_metadata(source).map_err(|e| e.to_string())?;
    if metadata.file_type().is_symlink() {
        return Err("此项是目录链接，请复制实际文件夹".into());
    }
    if metadata.is_dir() {
        fs::create_dir(target).map_err(|e| e.to_string())?;
        *created = true;
        for entry in fs::read_dir(source).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            if entry
                .file_name()
                .to_string_lossy()
                .eq_ignore_ascii_case(".longedit")
            {
                continue;
            }
            copy_tree(&entry.path(), &target.join(entry.file_name()), &mut false)?;
        }
    } else {
        let mut input = fs::File::open(source).map_err(|e| e.to_string())?;
        let mut output = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(target)
            .map_err(|e| e.to_string())?;
        *created = true;
        std::io::copy(&mut input, &mut output).map_err(|e| e.to_string())?;
        output.sync_all().map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn preview_impact(
    library_root: &str,
    paths: &[String],
    target_dir: Option<&str>,
    new_names: Option<&[String]>,
) -> Result<MoveReview, String> {
    let guard = WorkspaceGuard::new(library_root)?;
    let mut result = MoveReview::default();
    let mut inventory = crate::services::file_move_links::MoveInventory::default();
    let mut reserved = std::collections::HashSet::new();
    let target = target_dir
        .map(|dir| guard.resolve_directory(dir, true))
        .transpose()?;
    let sources = selected_sources(&guard, paths)?;
    if target.is_some() == new_names.is_some()
        || new_names.is_some_and(|names| names.len() != paths.len() || sources.len() != paths.len())
    {
        return Err("请重新选择要移动或改名的文件".into());
    }
    for (index, source) in sources.into_iter().enumerate() {
        let mut destination = if let Some(names) = new_names {
            super::files::validate_item_name(&names[index])?;
            source.parent().ok_or("路径无效")?.join(&names[index])
        } else {
            target
                .as_ref()
                .ok_or("请选择目标目录")?
                .join(source.file_name().ok_or("文件名不可用")?)
        };
        if destination == source {
            continue;
        }
        if target.is_some() && (destination.exists() || reserved.contains(&destination)) {
            destination = copy_name_excluding(destination.parent().unwrap(), &source, &reserved)?;
        }
        let destination = guard.resolve_for_write(&destination)?;
        reserved.insert(destination.clone());
        let plan = crate::services::file_move_links::plan_with_inventory(
            library_root,
            &source,
            &destination,
            &mut inventory,
        )?;
        result
            .rows
            .push(ImpactRow::new(guard.root(), &source, &destination, &plan));
    }
    Ok(result)
}

#[tauri::command]
pub async fn preview_library_move_impact(
    library_root: String,
    paths: Vec<String>,
    target_dir: Option<String>,
    new_names: Option<Vec<String>>,
) -> Result<MoveReview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        preview_impact(
            &library_root,
            &paths,
            target_dir.as_deref(),
            new_names.as_deref(),
        )
    })
    .await
    .map_err(|error| error.to_string())?
}

pub(super) fn move_to(
    app: Option<&tauri::AppHandle>,
    guard: &WorkspaceGuard,
    old: &Path,
    new: &Path,
) -> Result<(), String> {
    move_with_review(app, guard, old, new, None).map_err(|failure| failure.message)
}

#[cfg(test)]
pub(super) fn move_to_checked(
    app: Option<&tauri::AppHandle>,
    guard: &WorkspaceGuard,
    old: &Path,
    new: &Path,
) -> Result<(), MoveFailure> {
    move_with_review(app, guard, old, new, None)
}

pub(super) fn move_with_review(
    app: Option<&tauri::AppHandle>,
    guard: &WorkspaceGuard,
    old: &Path,
    new: &Path,
    approved: Option<&mut MoveReview>,
) -> Result<(), MoveFailure> {
    if new.exists() {
        return Err("目标位置已有同名项，请先移开后再恢复或撤销".into());
    }
    if new.starts_with(old) {
        return Err("不能移动到自身或子文件夹".into());
    }
    crate::services::file_move_transaction::execute_reviewed(app, guard, old, new, None, approved)
}

#[cfg(test)]
fn transfer(
    app: Option<&tauri::AppHandle>,
    library_root: &str,
    paths: &[String],
    target_dir: Option<&str>,
    operation: &str,
) -> Result<OperationResult, String> {
    transfer_reviewed(app, library_root, paths, target_dir, operation, None)
}

fn transfer_reviewed(
    app: Option<&tauri::AppHandle>,
    library_root: &str,
    paths: &[String],
    target_dir: Option<&str>,
    operation: &str,
    mut approved: Option<MoveReview>,
) -> Result<OperationResult, String> {
    if !matches!(operation, "move" | "copy") {
        return Err("未知文件操作".into());
    }
    let guard = WorkspaceGuard::new(library_root)?;
    let _activity = crate::services::file_activity::read_write(&[guard.root()])?;
    let sources = selected_sources(&guard, paths)?;
    let target = target_dir
        .map(|path| guard.resolve_directory(path, true))
        .transpose()?;
    if let Some(target) = &target {
        if target
            .strip_prefix(guard.root())
            .map_err(|e| e.to_string())?
            .components()
            .any(|c| {
                c.as_os_str()
                    .to_string_lossy()
                    .eq_ignore_ascii_case(".longedit")
            })
        {
            return Err("请选择普通文件夹".into());
        }
        if sources
            .iter()
            .any(|source| source.is_dir() && target.starts_with(source))
        {
            return Err("不能放到自身或子文件夹中".into());
        }
        fs::create_dir_all(target).map_err(|e| format!("无法创建目标目录：{e}"))?;
    }
    let mut result = OperationResult::default();
    for source in sources {
        let attempt = (|| {
            let directory = target
                .as_deref()
                .unwrap_or_else(|| source.parent().unwrap());
            let mut destination = directory.join(source.file_name().ok_or("文件名不可用")?);
            if operation == "move" && destination == source {
                return Ok(None);
            }
            if destination.exists() {
                destination = available_copy_name(directory, &source)?;
            }
            if operation == "copy" {
                let _documents =
                    crate::services::document_coordination::acquire(&[&source, &destination])?;
                let operation_id = crate::services::file_operation_history::id();
                crate::services::file_operation_history::begin(
                    guard.root(),
                    &operation_id,
                    &source,
                    &destination,
                    guard.root(),
                    None,
                    None,
                )?;
                let mut created = false;
                if let Err(error) = copy_tree(&source, &destination, &mut created) {
                    // Remove only the newly created candidate, never an existing user item.
                    if created {
                        if destination.is_dir() {
                            let _ = fs::remove_dir_all(&destination);
                        } else {
                            let _ = fs::remove_file(&destination);
                        }
                    }
                    if !destination.exists() {
                        let _ = crate::services::file_operation_history::finish(
                            guard.root(),
                            &operation_id,
                            false,
                            &[],
                        );
                    }
                    return Err(error.into());
                }
                let _ = crate::services::file_operation_history::finish(
                    guard.root(),
                    &operation_id,
                    true,
                    &[],
                );
            } else {
                move_with_review(app, &guard, &source, &destination, approved.as_mut())?;
            }
            Ok(Some(PathChange {
                old_path: source.to_string_lossy().into_owned(),
                new_path: destination.to_string_lossy().into_owned(),
            }))
        })();
        match attempt {
            Ok(Some(item)) => result.items.push(item),
            Ok(None) => {}
            Err(failure) => result.errors.push(if operation == "move" {
                OperationError::from_move(source.to_string_lossy().into_owned(), failure)
            } else {
                OperationError::ordinary(source.to_string_lossy().into_owned(), failure.message)
            }),
        }
    }
    Ok(result)
}

#[tauri::command]
pub async fn transfer_library_items(
    app_handle: tauri::AppHandle,
    library_root: String,
    paths: Vec<String>,
    target_dir: Option<String>,
    operation: String,
    approved: Option<MoveReview>,
) -> Result<OperationResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _lock = OPERATIONS.lock().unwrap_or_else(|e| e.into_inner());
        let _history = super::history::history_lease(&app_handle)?;
        transfer_reviewed(
            Some(&app_handle),
            &library_root,
            &paths,
            target_dir.as_deref(),
            &operation,
            approved,
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

// Preflight the complete batch before changing the first path. Each individual
// transaction still revalidates under its own document and relocation leases.
fn plan_undo_batch(
    guard: &WorkspaceGuard,
    items: &[PathChange],
) -> Result<Vec<String>, (String, String)> {
    use crate::services::file_operation_history as history;
    let records = history::list(guard.root()).map_err(|e| (String::new(), e))?;
    items.iter().rev().map(|item| {
        let check = || -> Result<String, String> {
            let current = visible_item(guard, &item.new_path, true)?;
            let original = visible_item(guard, &item.old_path, false)?;
            let record = records.iter().find(|r| {
                r.old_path == original && r.new_path == current && history::restorable(r)
            }).ok_or("此项没有可还原的记录，请在最近操作中查看当前位置")?;
            if items.len() > 1 {
                history::check_restore(guard.root(), &record.id)?;
            }
            Ok(record.id.clone())
        };
        check().map_err(|e| (item.new_path.clone(), e))
    }).collect()
}

#[tauri::command]
pub async fn undo_library_moves(
    app_handle: tauri::AppHandle,
    library_root: String,
    items: Vec<PathChange>,
) -> Result<OperationResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _lock = OPERATIONS.lock().unwrap_or_else(|e| e.into_inner());
        let _history = super::history::history_lease(&app_handle)?;
        let guard = WorkspaceGuard::new(&library_root)?;
        let _activity = crate::services::file_activity::read_write(&[guard.root()])?;
        let mut result = OperationResult::default();
        let ids = match plan_undo_batch(&guard, &items) {
            Ok(ids) => ids,
            Err((path, error)) => {
                result.errors.push(OperationError::from_move(
                    path, format!("整批尚未移动。{error}").into(),
                ));
                return Ok(result);
            }
        };
        for (item, id) in items.into_iter().rev().zip(ids) {
            let attempt = super::file_operation_history::restore(Some(&app_handle), &guard, &id);
            match attempt {
                Ok(change) => result.items.push(change),
                Err(failure) => result
                    .errors
                    .push(OperationError::from_move(item.new_path, failure)),
            }
        }
        Ok(result)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn trash_root(guard: &WorkspaceGuard) -> Result<PathBuf, String> {
    guard.resolve_directory(".longedit/trash", true)
}
fn trash_slot(guard: &WorkspaceGuard, id: &str) -> Result<PathBuf, String> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_digit() || c == '-') {
        return Err("回收项标识无效".into());
    }
    guard.resolve_directory(trash_root(guard)?.join(id), true)
}
fn trash_items(library_root: &str, paths: &[String]) -> Result<OperationResult, String> {
    let guard = WorkspaceGuard::new(library_root)?;
    let _activity = crate::services::file_activity::read_write(&[guard.root()])?;
    let sources = selected_sources(&guard, paths)?;
    let mut result = OperationResult::default();
    for (index, source) in sources.iter().enumerate() {
        let attempt = (|| {
            let _document = crate::services::document_coordination::acquire(&[source])?;
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_err(|e| e.to_string())?;
            let id = format!("{}-{}-{index}", now.as_nanos(), std::process::id());
            let slot = trash_slot(&guard, &id)?;
            fs::create_dir_all(&slot).map_err(|e| e.to_string())?;
            let entry = TrashEntry {
                id,
                original_path: source
                    .strip_prefix(guard.root())
                    .map_err(|e| e.to_string())?
                    .to_string_lossy()
                    .replace('\\', "/"),
                name: source.file_name().unwrap().to_string_lossy().into_owned(),
                deleted_at: now.as_secs(),
                is_dir: source.is_dir(),
            };
            write_utf8(
                slot.join("entry.json"),
                &serde_json::to_string(&entry).map_err(|e| e.to_string())?,
            )?;
            let payload = slot.join("content");
            // Preserve links, display preferences and history at the original identity.
            crate::services::archive_move::rename_no_replace(source, &payload)
                .map_err(|e| format!("无法移入回收站，未覆盖已有内容：{e}"))?;
            Ok(PathChange {
                old_path: source.to_string_lossy().into_owned(),
                new_path: entry.id,
            })
        })();
        match attempt {
            Ok(item) => result.items.push(item),
            Err(message) => result.errors.push(OperationError::ordinary(
                source.to_string_lossy().into_owned(),
                message,
            )),
        }
    }
    Ok(result)
}

#[tauri::command]
pub async fn trash_library_items(
    library_root: String,
    paths: Vec<String>,
) -> Result<OperationResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _lock = OPERATIONS.lock().unwrap_or_else(|e| e.into_inner());
        trash_items(&library_root, &paths)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn list_library_trash(library_root: String) -> Result<Vec<TrashEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _lock = OPERATIONS.lock().unwrap_or_else(|e| e.into_inner());
        let guard = WorkspaceGuard::new(library_root)?;
        let root = trash_root(&guard)?;
        if !root.exists() {
            return Ok(Vec::new());
        }
        let mut items = Vec::new();
        for directory in fs::read_dir(root).map_err(|e| e.to_string())? {
            let directory = directory.map_err(|e| e.to_string())?;
            let id = directory.file_name().to_string_lossy().into_owned();
            let slot = trash_slot(&guard, &id)?;
            if !slot.join("content").exists() {
                continue;
            }
            let entry: TrashEntry = serde_json::from_str(
                &fs::read_to_string(slot.join("entry.json"))
                    .map_err(|e| format!("回收项无法读取：{e}"))?,
            )
            .map_err(|e| e.to_string())?;
            if entry.id != id {
                return Err("回收项信息不匹配".into());
            }
            items.push(entry);
        }
        items.sort_by(|a, b| b.deleted_at.cmp(&a.deleted_at));
        Ok(items)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn restore_items(
    library_root: &str,
    ids: &[String],
    keep_both: bool,
) -> Result<OperationResult, String> {
    let guard = WorkspaceGuard::new(library_root)?;
    let _activity = crate::services::file_activity::read_write(&[guard.root()])?;
    let mut result = OperationResult::default();
    for id in ids {
        let mut conflict = false;
        let attempt = (|| {
            let slot = trash_slot(&guard, id)?;
            let entry: TrashEntry = serde_json::from_str(
                &fs::read_to_string(slot.join("entry.json")).map_err(|e| e.to_string())?,
            )
            .map_err(|e| e.to_string())?;
            if entry.id != *id {
                return Err("回收项信息不匹配".into());
            }
            let mut original = visible_item(&guard, &entry.original_path, false)?;
            let payload = guard.resolve_existing(slot.join("content"))?;
            let parent = original.parent().ok_or("原目录不可用")?;
            if original.exists() {
                if !keep_both {
                    conflict = true;
                    return Err("原位置已有同名项".into());
                }
                // Use the kind of the deleted item. The new occupant may be
                // a directory where there was once a file, or vice versa.
                original = copy_name_for_kind(
                    parent,
                    &original,
                    payload.is_dir(),
                    &std::collections::HashSet::new(),
                )?;
            } else {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let _documents =
                crate::services::document_coordination::acquire(&[&payload, &original])?;
            crate::services::archive_move::rename_no_replace(&payload, &original)
                .map_err(|e| format!("无法恢复，未覆盖原位置的同名项：{e}"))?;
            let _ = fs::remove_file(slot.join("entry.json"));
            let _ = fs::remove_dir(slot);
            Ok(PathChange {
                old_path: id.clone(),
                new_path: original.to_string_lossy().into_owned(),
            })
        })();
        match attempt {
            Ok(item) => result.items.push(item),
            Err(message) => {
                let mut error = OperationError::ordinary(id.clone(), message);
                error.name_conflict = conflict.then_some(true);
                result.errors.push(error);
            }
        }
    }
    Ok(result)
}

#[tauri::command]
pub async fn restore_library_trash(
    library_root: String,
    ids: Vec<String>,
    keep_both: Option<bool>,
) -> Result<OperationResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _lock = OPERATIONS.lock().unwrap_or_else(|e| e.into_inner());
        restore_items(&library_root, &ids, keep_both.unwrap_or(false))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn purge_library_trash(library_root: String, ids: Vec<String>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _lock = OPERATIONS.lock().unwrap_or_else(|e| e.into_inner());
        let guard = WorkspaceGuard::new(library_root)?;
        for id in ids {
            let slot = trash_slot(&guard, &id)?;
            if slot.exists() {
                fs::remove_dir_all(slot).map_err(|e| e.to_string())?;
            }
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture() -> PathBuf {
        static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
        let root = std::env::temp_dir().join(format!(
            "longedit-file-manager-{}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos(),
            NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
        ));
        fs::create_dir_all(&root).unwrap();
        root
    }
    #[test]
    fn continuity_undo_checks_the_first_changed_item_before_moving_the_last() {
        let root = fixture();
        let library = root.to_str().unwrap();
        fs::write(root.join("a.md"), "first").unwrap();
        fs::write(root.join("b.md"), "second").unwrap();
        fs::create_dir(root.join("new")).unwrap();
        let result = transfer_reviewed(None, library, &["a.md".into(), "b.md".into()],
            Some("new"), "move", None).unwrap();
        assert_eq!(result.items.len(), 2);
        let guard = WorkspaceGuard::new(library).unwrap();
        assert_eq!(plan_undo_batch(&guard, &result.items).unwrap().len(), 2);
        fs::write(&result.items[0].new_path, "newer").unwrap();
        assert_eq!(plan_undo_batch(&guard, &result.items).unwrap_err().0, result.items[0].new_path);
        assert!(result.items.iter().all(|i| Path::new(&i.new_path).exists()));
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn review_does_not_create_target_or_expose_bodies_and_detects_intervening_edits() {
        let root = fixture();
        let library = root.to_str().unwrap();
        fs::write(root.join("a.png"), b"image").unwrap();
        fs::write(root.join("note.md"), "private text ![](a.png)").unwrap();
        let paths = ["a.png".into()];
        let review = preview_impact(library, &paths, Some("new"), None).unwrap();
        assert!(!root.join("new").exists());
        let json = serde_json::to_value(&review).unwrap();
        assert_eq!(json["rows"][0]["documents"][0]["path"], "note.md");
        assert_eq!(json["rows"][0]["documents"][0]["count"], 1);
        assert_eq!(json["rows"][0]["target"], "new/a.png");
        assert!(!json.to_string().contains("private text"));
        fs::write(root.join("note.md"), "more text ![](a.png)").unwrap();
        let result =
            transfer_reviewed(None, library, &paths, Some("new"), "move", Some(review)).unwrap();
        assert!(result.items.is_empty());
        assert!(result.errors[0].message.contains("引用已变化"));
        assert!(root.join("a.png").exists());
        assert_eq!(
            fs::read_to_string(root.join("note.md")).unwrap(),
            "more text ![](a.png)"
        );
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn review_keeps_both_edits_when_two_images_share_a_note() {
        let root = fixture();
        let library = root.to_str().unwrap();
        for path in ["a.png", "b.png"] {
            fs::write(root.join(path), b"image").unwrap();
        }
        fs::write(root.join("note.md"), "![a](a.png) ![b](b.png)").unwrap();
        let paths = ["a.png".into(), "b.png".into()];
        let review = preview_impact(library, &paths, Some("photos"), None).unwrap();
        let result =
            transfer_reviewed(None, library, &paths, Some("photos"), "move", Some(review)).unwrap();
        assert_eq!(result.items.len(), 2, "{:?}", result.errors);
        assert_eq!(
            fs::read_to_string(root.join("note.md")).unwrap(),
            "![a](photos/a.png) ![b](photos/b.png)"
        );
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn review_tracks_two_images_on_the_same_canvas_and_never_touches_vendor_fields() {
        let root = fixture();
        let library = root.to_str().unwrap();
        for path in ["a.png", "b.png"] {
            fs::write(root.join(path), b"image").unwrap();
        }
        let canvas = r#"{"nodes":[{"id":"1","type":"file","file":"a.png","x":0,"y":0,"width":100,"height":100},{"id":"2","type":"file","file":"b.png","x":100,"y":0,"width":100,"height":100}],"edges":[],"vendor":"a.png"}"#;
        fs::write(root.join("board.canvas"), canvas).unwrap();
        let paths = ["a.png".into(), "b.png".into()];
        let review = preview_impact(library, &paths, Some("images"), None).unwrap();
        let json = serde_json::to_value(&review).unwrap();
        for row in json["rows"].as_array().unwrap() {
            assert_eq!(row["documents"][0]["path"], "board.canvas");
            assert_eq!(row["documents"][0]["count"], 1);
        }
        let result =
            transfer_reviewed(None, library, &paths, Some("images"), "move", Some(review)).unwrap();
        assert_eq!(result.items.len(), 2, "{:?}", result.errors);
        let expected = canvas.replace(r#""file":""#, r#""file":"images/"#);
        assert_eq!(
            fs::read_to_string(root.join("board.canvas")).unwrap(),
            expected
        );
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn review_uses_the_real_copy_name_and_stops_if_it_becomes_occupied() {
        let root = fixture();
        let library = root.to_str().unwrap();
        fs::create_dir(root.join("photos")).unwrap();
        fs::write(root.join("a.png"), b"image").unwrap();
        fs::write(root.join("photos/a.png"), b"occupied").unwrap();
        fs::write(root.join("note.md"), "![a](a.png)").unwrap();
        let paths = ["a.png".into()];
        let review = preview_impact(library, &paths, Some("photos"), None).unwrap();
        let json = serde_json::to_value(&review).unwrap();
        assert_eq!(json["rows"][0]["target"], "photos/a - 副本.png");
        fs::write(root.join("photos/a - 副本.png"), b"new").unwrap();
        let result =
            transfer_reviewed(None, library, &paths, Some("photos"), "move", Some(review)).unwrap();
        assert!(result.items.is_empty());
        assert!(result.errors[0].message.contains("目标位置"));
        assert_eq!(fs::read(root.join("a.png")).unwrap(), b"image");
        assert_eq!(
            fs::read_to_string(root.join("note.md")).unwrap(),
            "![a](a.png)"
        );
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn review_empty_rename_cannot_silently_rewrite_a_new_reference() {
        let root = fixture();
        let library = root.to_str().unwrap();
        let guard = WorkspaceGuard::new(library).unwrap();
        fs::write(root.join("a.md"), "text").unwrap();
        let mut review =
            preview_impact(library, &["a.md".into()], None, Some(&["b.md".into()])).unwrap();
        fs::write(root.join("new.md"), "[a](a.md)").unwrap();
        let attempt = move_with_review(
            None,
            &guard,
            &guard.root().join("a.md"),
            &guard.root().join("b.md"),
            Some(&mut review),
        );
        assert!(attempt.is_err());
        assert!(root.join("a.md").exists());
        assert!(!root.join("b.md").exists());
        assert_eq!(
            fs::read_to_string(root.join("new.md")).unwrap(),
            "[a](a.md)"
        );
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn text_save_lease_blocks_file_move_before_any_path_mutation() {
        let root = fixture();
        let guard = WorkspaceGuard::new(&root).unwrap();
        let old = guard.root().join("a.md");
        let new = guard.root().join("b.md");
        fs::write(&old, "original").unwrap();
        let saving = crate::services::document_coordination::acquire(&[&old]).unwrap();
        let blocked = move_to_checked(None, &guard, &old, &new);
        assert!(blocked.is_err(), "moving must not race an in-flight save");
        assert_eq!(
            blocked.unwrap_err().disposition,
            FailureDisposition::NotExecuted
        );
        assert_eq!(fs::read_to_string(&old).unwrap(), "original");
        assert!(!new.exists());
        drop(saving);
        move_to_checked(None, &guard, &old, &new).unwrap();
        assert_eq!(fs::read_to_string(&new).unwrap(), "original");
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn child_text_save_lease_blocks_directory_move_and_releases_for_retry() {
        let root = fixture();
        let guard = WorkspaceGuard::new(&root).unwrap();
        let old = guard.root().join("folder");
        let new = guard.root().join("renamed");
        fs::create_dir(&old).unwrap();
        let child = old.join("note.md");
        fs::write(&child, "draft on disk").unwrap();
        let saving = crate::services::document_coordination::acquire(&[&child]).unwrap();
        assert!(move_to_checked(None, &guard, &old, &new).is_err());
        assert_eq!(fs::read_to_string(&child).unwrap(), "draft on disk");
        assert!(!new.exists());
        drop(saving);
        move_to_checked(None, &guard, &old, &new).unwrap();
        assert_eq!(
            fs::read_to_string(new.join("note.md")).unwrap(),
            "draft on disk"
        );
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn destination_descendant_reservation_blocks_directory_move_without_creating_it() {
        let root = fixture();
        let guard = WorkspaceGuard::new(&root).unwrap();
        let old = guard.root().join("folder");
        let new = guard.root().join("target");
        fs::create_dir(&old).unwrap();
        fs::write(old.join("note.md"), "original").unwrap();
        let future = new.join("nested").join("note.md");
        let saving = crate::services::document_coordination::acquire(&[&future]).unwrap();
        assert!(move_to_checked(None, &guard, &old, &new).is_err());
        assert!(!new.exists());
        assert_eq!(fs::read_to_string(old.join("note.md")).unwrap(), "original");
        drop(saving);
        move_to_checked(None, &guard, &old, &new).unwrap();
        assert_eq!(fs::read_to_string(new.join("note.md")).unwrap(), "original");
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn copy_recycle_and_restore_respect_text_save_ownership() {
        let root = fixture();
        let guard = WorkspaceGuard::new(&root).unwrap();
        let path = guard.root().join("note.md");
        fs::write(&path, "original").unwrap();
        let saving = crate::services::document_coordination::acquire(&[&path]).unwrap();
        let copy = transfer(
            None,
            root.to_str().unwrap(),
            &["note.md".into()],
            None,
            "copy",
        )
        .unwrap();
        assert!(copy.items.is_empty() && copy.errors.len() == 1);
        assert!(!root.join("note - 副本.md").exists());
        let trash = trash_items(root.to_str().unwrap(), &["note.md".into()]).unwrap();
        assert!(trash.items.is_empty() && trash.errors.len() == 1);
        assert_eq!(fs::read_to_string(&path).unwrap(), "original");
        drop(saving);
        let trash = trash_items(root.to_str().unwrap(), &["note.md".into()]).unwrap();
        let id = &trash.items[0].new_path;
        let saving = crate::services::document_coordination::acquire(&[&path]).unwrap();
        let blocked = restore_items(root.to_str().unwrap(), &[id.clone()], false).unwrap();
        assert!(blocked.items.is_empty() && blocked.errors.len() == 1);
        assert!(!path.exists());
        drop(saving);
        let restored = restore_items(root.to_str().unwrap(), &[id.clone()], false).unwrap();
        assert_eq!(restored.items.len(), 1);
        assert_eq!(fs::read_to_string(path).unwrap(), "original");
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn copies_keep_source_compound_extensions_and_existing_destinations() {
        let root = fixture();
        fs::write(root.join("数据.table.json"), "original").unwrap();
        let result = transfer(
            None,
            root.to_str().unwrap(),
            &["数据.table.json".into()],
            None,
            "copy",
        )
        .unwrap();
        assert!(result.errors.is_empty());
        assert!(result.items[0].new_path.ends_with("数据 - 副本.table.json"));
        assert_eq!(
            fs::read(root.join("数据.table.json")).unwrap(),
            fs::read(&result.items[0].new_path).unwrap()
        );
        let copied = transfer(
            None,
            root.to_str().unwrap(),
            &["数据.table.json".into()],
            Some("新目录/子目录"),
            "copy",
        )
        .unwrap();
        assert!(copied.errors.is_empty());
        let again = transfer(
            None,
            root.to_str().unwrap(),
            &["数据.table.json".into()],
            Some("新目录/子目录"),
            "copy",
        )
        .unwrap();
        assert!(again.items[0].new_path.ends_with("数据 - 副本.table.json"));
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn folders_copy_once_and_cannot_copy_into_themselves() {
        let root = fixture();
        fs::create_dir(root.join("资料")).unwrap();
        fs::write(root.join("资料/笔记.md"), "note").unwrap();
        let result = transfer(
            None,
            root.to_str().unwrap(),
            &["资料".into(), "资料/笔记.md".into()],
            Some("目标"),
            "copy",
        )
        .unwrap();
        assert_eq!(result.items.len(), 1);
        assert_eq!(
            fs::read_to_string(root.join("目标/资料/笔记.md")).unwrap(),
            "note"
        );
        assert!(transfer(
            None,
            root.to_str().unwrap(),
            &["资料".into()],
            Some("资料/内部"),
            "copy"
        )
        .is_err());
        assert!(!root.join("资料/内部").exists());
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn restore_keep_both_respects_original_kind_and_compound_extension() {
        let root = fixture();
        let library = root.to_str().unwrap();
        let table = root.join("预算.table.json");
        let dir = root.join("旧版.资料");
        fs::write(&table, "original").unwrap();
        fs::create_dir(&dir).unwrap();
        fs::write(dir.join("草稿.md"), "draft").unwrap();
        let removed =
            trash_items(library, &["预算.table.json".into(), "旧版.资料".into()]).unwrap();
        let ids: Vec<_> = removed.items.into_iter().map(|i| i.new_path).collect();
        fs::create_dir(&table).unwrap();
        fs::write(root.join("预算 - 副本.table.json"), "existing").unwrap();
        fs::write(&dir, "replacement").unwrap();
        let blocked = restore_items(library, &ids, false).unwrap();
        assert_eq!(blocked.errors.len(), 2);
        assert!(blocked.errors.iter().all(|e| e.name_conflict == Some(true)));
        let restored = restore_items(library, &ids, true).unwrap();
        assert_eq!(restored.items.len(), 2);
        assert_eq!(
            fs::read(root.join("预算 - 副本 2.table.json")).unwrap(),
            b"original"
        );
        assert_eq!(
            fs::read(root.join("预算 - 副本.table.json")).unwrap(),
            b"existing"
        );
        assert_eq!(
            fs::read(root.join("旧版.资料 - 副本/草稿.md")).unwrap(),
            b"draft"
        );
        assert!(table.is_dir());
        assert_eq!(fs::read(dir).unwrap(), b"replacement");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn recycle_and_restore_keep_shared_assets_and_survive_reopening() {
        let root = fixture();
        fs::write(root.join("笔记.md"), "![shared](image.png)").unwrap();
        fs::write(root.join("image.png"), b"shared").unwrap();
        let result = trash_items(root.to_str().unwrap(), &["笔记.md".into()]).unwrap();
        assert!(!root.join("笔记.md").exists());
        assert!(root.join("image.png").exists());
        let id = result.items[0].new_path.clone();
        fs::write(root.join("笔记.md"), "replacement").unwrap();
        let blocked = restore_items(root.to_str().unwrap(), &[id.clone()], false).unwrap();
        assert_eq!(blocked.errors.len(), 1);
        assert_eq!(
            fs::read_to_string(root.join("笔记.md")).unwrap(),
            "replacement"
        );
        fs::remove_file(root.join("笔记.md")).unwrap();
        let restored = restore_items(root.to_str().unwrap(), &[id], false).unwrap();
        assert!(restored.errors.is_empty());
        assert_eq!(
            fs::read_to_string(root.join("笔记.md")).unwrap(),
            "![shared](image.png)"
        );
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn moves_keep_existing_targets_and_undo_destinations_are_checked() {
        let root = fixture();
        fs::create_dir(root.join("目标")).unwrap();
        fs::write(root.join("目标/a.md"), "old").unwrap();
        fs::write(root.join("a.md"), "new").unwrap();
        let result = transfer(
            None,
            root.to_str().unwrap(),
            &["a.md".into()],
            Some("目标"),
            "move",
        )
        .unwrap();
        assert!(result.errors.is_empty());
        assert!(result.items[0].new_path.ends_with("a - 副本.md"));
        assert_eq!(fs::read_to_string(root.join("目标/a.md")).unwrap(), "old");
        let guard = WorkspaceGuard::new(&root).unwrap();
        move_to(
            None,
            &guard,
            Path::new(&result.items[0].new_path),
            &guard.resolve_for_write("a.md").unwrap(),
        )
        .unwrap();
        assert_eq!(fs::read_to_string(root.join("a.md")).unwrap(), "new");
        assert!(transfer(
            None,
            root.to_str().unwrap(),
            &[".longedit".into()],
            None,
            "copy"
        )
        .is_err());
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn move_recycle_and_restore_preserve_cross_format_relations() {
        let root = fixture();
        let library = root.to_string_lossy().into_owned();
        fs::write(root.join("依据.pdf"), b"pdf").unwrap();
        fs::write(root.join("数据.csv"), b"csv").unwrap();
        tauri::async_runtime::block_on(super::super::file_relations::save_file_relation(
            library.clone(),
            "依据.pdf".into(),
            "数据.csv".into(),
            "related".into(),
            "参考".into(),
        ))
        .unwrap();
        let moved = transfer(None, &library, &["依据.pdf".into()], Some("项目"), "move").unwrap();
        assert_eq!(
            tauri::async_runtime::block_on(super::super::file_relations::list_file_relations(
                library.clone(),
                moved.items[0].new_path.clone()
            ))
            .unwrap()
            .len(),
            1
        );
        let deleted = trash_items(&library, &[moved.items[0].new_path.clone()]).unwrap();
        let listed = tauri::async_runtime::block_on(list_library_trash(library.clone())).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].original_path, "项目/依据.pdf");
        let restored =
            restore_items(&library, &[deleted.items[0].new_path.clone()], false).unwrap();
        assert!(restored.errors.is_empty());
        assert_eq!(
            tauri::async_runtime::block_on(super::super::file_relations::list_file_relations(
                library,
                restored.items[0].new_path.clone()
            ))
            .unwrap()
            .len(),
            1
        );
        assert_eq!(fs::read(root.join("项目/依据.pdf")).unwrap(), b"pdf");
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn purging_only_removes_the_selected_recycle_entry() {
        let root = fixture();
        let library = root.to_string_lossy().into_owned();
        fs::write(root.join("a.md"), "a").unwrap();
        fs::write(root.join("b.md"), "b").unwrap();
        let recycled = trash_items(&library, &["a.md".into()]).unwrap();
        tauri::async_runtime::block_on(purge_library_trash(
            library.clone(),
            vec![recycled.items[0].new_path.clone()],
        ))
        .unwrap();
        assert!(tauri::async_runtime::block_on(list_library_trash(library))
            .unwrap()
            .is_empty());
        assert!(!root.join("a.md").exists());
        assert_eq!(fs::read_to_string(root.join("b.md")).unwrap(), "b");
        fs::remove_dir_all(root).unwrap();
    }
}
