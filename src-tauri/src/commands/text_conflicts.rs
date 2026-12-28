//! Conflict actions never overwrite the original file. The UI applies a returned
//! disk snapshot only if its captured editor and draft still belong to the action.
use crate::formats::text::{
    encode_text_for_save, read_text_snapshot_with_options, verify_current_signature,
    TextDocumentSnapshot, TextReadOptions, TextSavePolicy,
};
use crate::services::{
    external_file_access::ExternalFileAccess, reliable_write::write_new_bytes,
    workspace_guard::WorkspaceGuard,
};
use std::{
    fs,
    path::{Path, PathBuf},
};
use tauri::State;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictResult {
    snapshot: TextDocumentSnapshot,
    copy_path: Option<String>,
}

fn resolve_in_dir(
    path: &Path,
    history: &Path,
    expected: &str,
    draft: &str,
    action: &str,
    read_options: Option<TextReadOptions>,
    save_policy: Option<TextSavePolicy>,
) -> Result<ConflictResult, String> {
    if draft.len() > 20 * 1024 * 1024
        || fs::metadata(path).map_err(|e| e.to_string())?.len() > 20 * 1024 * 1024
    {
        return Err("内容较大，未替换或保存任何内容；请先保留草稿".into());
    }
    let snapshot = read_text_snapshot_with_options(path, read_options).map_err(|e| e.message)?;
    if snapshot.signature != expected {
        return Err("磁盘内容再次变化，请重新比较。当前草稿仍保留。".into());
    }
    let copy_path = match action {
        "reload" => {
            // Fail closed if the draft cannot be retained, including an empty draft.
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_err(|e| e.to_string())?
                .as_secs();
            super::history::save_history_in_dir(history, draft, u32::MAX, now)?;
            verify_current_signature(path, Some(expected)).map_err(|e| e.message)?;
            None
        }
        "copy" => {
            let policy = save_policy.unwrap_or(TextSavePolicy {
                expected_signature: None,
                encoding: None,
                bom: None,
                line_ending: None,
                has_final_newline: Some(draft.ends_with(['\n', '\r'])),
            });
            let encoded = encode_text_for_save(&snapshot, draft, policy).map_err(|e| e.message)?;
            Some(
                create_copy(path, &encoded.bytes)?
                    .to_string_lossy()
                    .into_owned(),
            )
        }
        _ => return Err("未知冲突操作，文件未修改".into()),
    };
    Ok(ConflictResult {
        snapshot,
        copy_path,
    })
}

fn create_copy(path: &Path, bytes: &[u8]) -> Result<PathBuf, String> {
    let parent = path.parent().ok_or("文件没有父目录")?;
    let stem = path.file_stem().unwrap_or_default().to_string_lossy();
    let ext = path.extension().unwrap_or_default().to_string_lossy();
    for index in 1..=1000 {
        let candidate = parent.join(format!("{stem}-当前副本{index}.{ext}"));
        if candidate.try_exists().map_err(|e| e.to_string())? {
            continue;
        }
        write_new_bytes(&candidate, bytes)
            .map_err(|e| format!("副本创建未确认完成，请先检查同目录文件：{e}"))?;
        return Ok(candidate);
    }
    Err("同名副本过多，请先整理副本".into())
}

// A missing original cannot supply a conflict snapshot. Let the user choose
// another destination even if the volume that held the original is offline.
fn draft_extension(path: &Path) -> String {
    let ext = path.extension().and_then(|x| x.to_str()).unwrap_or_default().to_ascii_lowercase();
    match ext.as_str() {
        "md" | "markdown" | "txt" | "json" | "jsonc" | "yaml" | "yml" | "xml" | "svg" | "toml" => ext,
        _ => "txt".to_owned(),
    }
}

fn write_draft_copy(original: &Path, mut target: PathBuf, content: &str) -> Result<PathBuf, String> {
    let ext = draft_extension(original);
    if target.extension().is_none() {
        target.set_extension(&ext);
    }
    let name = target.file_name().and_then(|n| n.to_str()).ok_or("文件名无效")?;
    super::files::validate_item_name(name)?;
    let actual = target.extension().and_then(|e| e.to_str()).unwrap_or_default();
    if !actual.eq_ignore_ascii_case(&ext) && !actual.eq_ignore_ascii_case("txt") {
        return Err(format!("请保留 .{ext} 扩展名，或选择 .txt 保存纯文本"));
    }
    let parent = target.parent().ok_or("请选择可用的文件夹")?.canonicalize()
        .map_err(|_| "目标文件夹不可用，请换一个保存位置")?;
    if original.file_name().is_some_and(|n| n.to_string_lossy().to_lowercase() == name.to_lowercase())
        && original.parent().and_then(|p| p.canonicalize().ok()).as_ref() == Some(&parent)
    {
        return Err("请换一个文件名，保留原文件的位置".into());
    }
    let file = parent.join(name);
    let _lease = crate::services::document_coordination::acquire(&[&file])?;
    write_new_bytes(&file, content.as_bytes())?;
    Ok(file)
}

#[tauri::command]
pub async fn save_text_draft_copy(
    app_handle: tauri::AppHandle,
    path: String,
    content: String,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    tauri::async_runtime::spawn_blocking(move || {
        let original = Path::new(&path);
        let stem = original.file_stem().and_then(|s| s.to_str()).unwrap_or("文稿");
        let ext = draft_extension(original);
        let name = super::files::sanitize_filename(stem);
        let mut dialog = app_handle.dialog().file()
            .set_title("另存草稿副本（UTF-8）")
            .set_file_name(format!("{name}-草稿.{ext}"))
            .add_filter("草稿副本", &[ext.as_str()]);
        if ext != "txt" {
            dialog = dialog.add_filter("纯文本", &["txt"]);
        }
        let Some(selected) = dialog.blocking_save_file() else { return Ok(None) };
        let target = selected.into_path().map_err(|e| e.to_string())?;
        let copy = write_draft_copy(original, target, &content)?;
        Ok(Some(copy.to_string_lossy().into_owned()))
    }).await.map_err(|e| format!("另存草稿失败：{e}"))?
}

#[tauri::command]
pub async fn resolve_text_conflict(
    app_handle: tauri::AppHandle,
    access: State<'_, ExternalFileAccess>,
    library_root: Option<String>,
    path: String,
    expected_signature: String,
    current_draft: String,
    action: String,
    read_options: Option<TextReadOptions>,
    save_policy: Option<TextSavePolicy>,
) -> Result<ConflictResult, String> {
    let external = library_root.is_none();
    let path = if let Some(root) = library_root {
        WorkspaceGuard::new(root)?.resolve_existing_file(path, &["md", "markdown", "txt", "json", "jsonc", "yaml", "yml", "xml", "svg", "toml"])?
    } else {
        access.resolve_editable(path)?
    };
    let format = crate::formats::file_registry::file_format_for_path(&path)?;
    if matches!(format.id.as_str(), "json" | "jsonc" | "yaml" | "xml" | "svg" | "toml") {
        let parent = path.parent().ok_or("文件目录不可用")?;
        let _document = crate::services::document_coordination::acquire(&[parent])?;
        let result = resolve_structured(&path, &expected_signature, &current_draft, &action, read_options)?;
        if external {
            if let Some(ref copy) = result.copy_path { access.authorize_editable(copy)?; }
        }
        return Ok(result);
    }
    if !matches!(format.id.as_str(), "markdown" | "plain-text") {
        return Err("此冲突处理适用于 Markdown 和 TXT".into());
    }
    let parent = path.parent().ok_or("文件目录不可用")?;
    let _document = crate::services::document_coordination::acquire(&[parent])?;
    let _history = super::history::history_lease(&app_handle)?;
    let history = super::history::history_dir(&app_handle, &path.to_string_lossy())?;
    let mut result = resolve_in_dir(
        &path,
        &history,
        &expected_signature,
        &current_draft,
        &action,
        read_options,
        save_policy,
    )?;
    // External editors have no library history browser. Keep the protected draft
    // discoverable next to the original rather than only in an app cache.
    if external && action == "reload" {
        result.copy_path = Some(
            create_copy(&path, current_draft.as_bytes())?
                .to_string_lossy()
                .into_owned(),
        );
    }
    if external {
        if let Some(ref copy) = result.copy_path {
            access.authorize_editable(copy)?;
        }
    }
    Ok(result)
}

// Structured editors have no text-history browser. Preserve the exact draft
// characters in a discoverable UTF-8 sibling, including invalid/empty drafts.
fn resolve_structured(path: &Path, expected: &str, draft: &str, action: &str, options: Option<TextReadOptions>) -> Result<ConflictResult, String> {
    if !matches!(action, "copy" | "reload") { return Err("未知冲突操作，文件未修改".into()); }
    if draft.len() > 20 * 1024 * 1024 || fs::metadata(path).map_err(|e| e.to_string())?.len() > 20 * 1024 * 1024 {
        return Err("内容较大，未替换或保存任何内容；请先保留草稿".into());
    }
    let snapshot = read_text_snapshot_with_options(path, options).map_err(|e| e.message)?;
    if snapshot.signature != expected { return Err("磁盘内容再次变化，请重新比较。当前草稿仍保留。".into()); }
    let copy = create_copy(path, draft.as_bytes())?;
    verify_current_signature(path, Some(expected)).map_err(|e| e.message)?;
    Ok(ConflictResult { snapshot, copy_path: Some(copy.to_string_lossy().into_owned()) })
}

#[cfg(test)]
mod tests {
    use super::*;
    struct Fixture(PathBuf);
    impl Fixture {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!(
                "longedit-conflict-{}-{}",
                std::process::id(),
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap()
                    .as_nanos()
            ));
            fs::create_dir(&path).unwrap();
            Self(path)
        }
        fn path(&self) -> &Path {
            &self.0
        }
    }
    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    #[test]
    fn structured_conflicts_keep_exact_drafts_and_never_overwrite_the_source() {
        let fixture = Fixture::new();
        for extension in ["json", "jsonc", "yaml", "xml", "toml", "svg"] {
            let path = fixture.path().join(format!("配置.{extension}"));
            let disk = "原件\r\n保持不变";
            fs::write(&path, disk).unwrap();
            let signature = read_text_snapshot_with_options(&path, None).unwrap().signature;
            for (draft, action) in [("未保存😀\nINVALID\n", "copy"), ("", "reload")] {
                let result = resolve_structured(&path, &signature, draft, action, None).unwrap();
                assert_eq!(result.snapshot.content, disk);
                assert_eq!(fs::read_to_string(result.copy_path.unwrap()).unwrap(), draft);
                assert_eq!(fs::read_to_string(&path).unwrap(), disk);
            }
        }
    }
    #[test]
    fn structured_conflicts_reject_stale_disk_and_unknown_actions_before_creating_a_copy() {
        let fixture = Fixture::new();
        let path = fixture.path().join("config.json");
        fs::write(&path, "{}").unwrap();
        let signature = read_text_snapshot_with_options(&path, None).unwrap().signature;
        fs::write(&path, "{\"peer\":true}").unwrap();
        assert!(resolve_structured(&path, &signature, "draft", "reload", None).is_err());
        assert!(resolve_structured(&path, &signature, "draft", "overwrite", None).is_err());
        assert_eq!(fs::read_dir(fixture.path()).unwrap().count(), 1);
        assert_eq!(fs::read_to_string(&path).unwrap(), "{\"peer\":true}");
    }
    #[test]
    fn structured_conflict_copy_keeps_existing_sibling_and_rejects_oversize_draft() {
        let fixture = Fixture::new();
        let path = fixture.path().join("config.toml");
        fs::write(&path, "value = 1").unwrap();
        fs::write(fixture.path().join("config-当前副本1.toml"), "keep").unwrap();
        let signature = read_text_snapshot_with_options(&path, None).unwrap().signature;
        let result = resolve_structured(&path, &signature, "value = 2", "copy", None).unwrap();
        assert!(result.copy_path.unwrap().ends_with("config-当前副本2.toml"));
        assert_eq!(fs::read_to_string(fixture.path().join("config-当前副本1.toml")).unwrap(), "keep");
        assert!(resolve_structured(&path, &signature, &"x".repeat(20 * 1024 * 1024 + 1), "copy", None).is_err());
        assert_eq!(fs::read_dir(fixture.path()).unwrap().count(), 3);
    }
    #[test]
    fn conflict_reload_protects_empty_and_unsaved_drafts_and_rejects_stale_disk() {
        let temp = Fixture::new();
        let path = temp.path().join("note.md");
        let history = temp.path().join("history");
        fs::write(&path, "disk").unwrap();
        let signature = read_text_snapshot_with_options(&path, None)
            .unwrap()
            .signature;
        let result = resolve_in_dir(&path, &history, &signature, "", "reload", None, None).unwrap();
        assert_eq!(result.snapshot.content, "disk");
        let saved: Vec<_> = fs::read_dir(&history)
            .unwrap()
            .map(|e| fs::read_to_string(e.unwrap().path()).unwrap())
            .collect();
        assert_eq!(saved, vec![""]);
        fs::write(&path, "newer").unwrap();
        assert!(
            resolve_in_dir(&path, &history, &signature, "draft", "reload", None, None).is_err()
        );
        assert_eq!(fs::read_to_string(&path).unwrap(), "newer");
    }
    #[test]
    fn copy_keeps_both_files_and_preserves_utf8_bom_crlf_and_extension() {
        let temp = Fixture::new();
        let path = temp.path().join("记录.txt");
        fs::write(&path, b"\xef\xbb\xbfdisk\r\n").unwrap();
        let signature = read_text_snapshot_with_options(&path, None)
            .unwrap()
            .signature;
        for _ in 0..2 {
            let result = resolve_in_dir(
                &path,
                &temp.path().join("history"),
                &signature,
                "draft\n",
                "copy",
                None,
                None,
            )
            .unwrap();
            let copy = result.copy_path.unwrap();
            assert!(copy.ends_with(".txt"));
            assert_eq!(fs::read(copy).unwrap(), b"\xef\xbb\xbfdraft\r\n");
        }
        assert_eq!(fs::read(&path).unwrap(), b"\xef\xbb\xbfdisk\r\n");
        assert_eq!(fs::read_dir(temp.path()).unwrap().count(), 3);
    }
    #[test]
    fn orphan_draft_survives_missing_parent_and_never_overwrites_another_file() {
        let temp = Fixture::new();
        let source = temp.path().join("offline").join("方案.md");
        let candidate = temp.path().join("方案-草稿");
        let copy = write_draft_copy(&source, candidate.clone(), "新稿\r\n").unwrap();
        assert_eq!(fs::read(&copy).unwrap(), "新稿\r\n".as_bytes());
        assert!(write_draft_copy(&source, candidate, "下一版").is_err());
        assert_eq!(fs::read(&copy).unwrap(), "新稿\r\n".as_bytes());
        assert!(!source.parent().unwrap().exists());
    }

    #[test]
    fn draft_uses_a_distinct_name_and_preserves_empty_or_invalid_text() {
        let temp = Fixture::new();
        let source = temp.path().join("data.json");
        assert!(write_draft_copy(&source, source.clone(), "{}").is_err());
        assert!(!source.exists());
        assert!(write_draft_copy(&source, source.with_extension("exe"), "x").is_err());
        let empty = write_draft_copy(&source, source.with_extension("txt"), "").unwrap();
        assert!(fs::read(empty).unwrap().is_empty());
        let copy = write_draft_copy(&source, temp.path().join("草稿.json"), "{").unwrap();
        assert_eq!(fs::read(copy).unwrap(), b"{");
    }

    #[test]
    fn failed_draft_protection_never_returns_replacement() {
        let temp = Fixture::new();
        let path = temp.path().join("note.md");
        let history = temp.path().join("history");
        fs::write(&path, "disk").unwrap();
        fs::write(&history, "blocked").unwrap();
        let signature = read_text_snapshot_with_options(&path, None)
            .unwrap()
            .signature;
        assert!(
            resolve_in_dir(&path, &history, &signature, "draft", "reload", None, None).is_err()
        );
        assert_eq!(fs::read_to_string(&path).unwrap(), "disk");
    }
}
