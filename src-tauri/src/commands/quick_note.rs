//! Idempotent quick capture: one immutable operation id addresses one Markdown file.
use crate::services::{reliable_write::write_new_bytes, workspace_guard::WorkspaceGuard};
use std::{fs, io::ErrorKind, path::Path, sync::Mutex};
use tauri::Manager;

#[tauri::command]
pub async fn open_quick_note(app: tauri::AppHandle) -> Result<(), String> {
    open_quick_note_window(app)
}

pub fn open_quick_note_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("quick-note") {
        window.show().map_err(|error| error.to_string())?;
        if window.is_minimized().map_err(|error| error.to_string())? {
            window.unminimize().map_err(|error| error.to_string())?;
        }
        return window.set_focus().map_err(|error| error.to_string());
    }
    tauri::WebviewWindowBuilder::new(
        &app,
        "quick-note",
        tauri::WebviewUrl::App("#/quick-note".into()),
    )
    .title("快速笔记")
    .inner_size(560.0, 460.0)
    .always_on_top(true)
    .decorations(false)
    .transparent(true)
    .build()
    .map_err(|error| error.to_string())?;
    Ok(())
}

static CAPTURE_LOCK: Mutex<()> = Mutex::new(());

fn matching_file(path: &Path, content: &str) -> Result<bool, String> {
    match fs::read(path) {
        Ok(bytes) if bytes == content.as_bytes() => Ok(true),
        Ok(_) => Err(format!("该记录已保存但内容不同；不会覆盖已有文件，请先检查：{}", path.display())),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(false),
        Err(error) => Err(format!("无法核对已保存记录：{error}")),
    }
}

fn note_title(content: &str) -> String {
    let line = content.lines().map(str::trim).find(|s| !s.is_empty()).unwrap_or("");
    let text = line.trim_start_matches(['#', '>', '-', '*', ' ', '\u{feff}']);
    let title: String = text.chars().filter(|c| !c.is_control() && !"<>:\"/\\|?*".contains(*c))
        .take(48).collect();
    let title = title.trim_matches([' ', '.']);
    let base = title.split('.').next().unwrap_or("").trim().to_ascii_uppercase();
    if title.is_empty() || matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL" | "CLOCK$" | "CONIN$" | "CONOUT$")
        || matches!(base.strip_prefix("COM").or_else(|| base.strip_prefix("LPT")),
            Some("1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"))
        || title.starts_with("misty_") {
        return chrono::Local::now().format("快速笔记 %Y-%m-%d %H%M%S").to_string();
    }
    title.to_owned()
}

pub(crate) fn capture_with_receipt(
    receipts: &Path,
    root: &str,
    directory: &str,
    operation_id: &str,
    content: &str,
) -> Result<String, String> {
    if operation_id.len() != 32 || !operation_id.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("无效的快速笔记操作标识".into());
    }
    if content.trim().is_empty() || content.len() > 8 * 1024 * 1024 {
        return Err("笔记不能为空或超过 8 MiB".into());
    }
    let _lock = CAPTURE_LOCK.lock().map_err(|_| "快速笔记保存锁不可用")?;
    let guard = WorkspaceGuard::new(root)?;
    let directory = guard.resolve_for_write(directory)?;
    let _directory = crate::services::document_coordination::acquire(&[&directory])?;
    fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
    let legacy = guard.resolve_for_write(directory.join(format!("快速笔记_{operation_id}.md")))?;
    if matching_file(&legacy, content)? {
        return Ok(legacy.to_string_lossy().into_owned());
    }
    // Keep the idempotency key outside the library. Reserve the chosen name
    // before promotion so retries also work after losing a successful reply.
    fs::create_dir_all(receipts).map_err(|e| e.to_string())?;
    let receipt = receipts.join(operation_id);
    let path = if receipt.exists() {
        let name = fs::read_to_string(&receipt).map_err(|e| e.to_string())?;
        if Path::new(&name).file_name().and_then(|n| n.to_str()) != Some(name.as_str()) {
            return Err("无法核对快速笔记文件名".into());
        }
        let saved = guard.resolve_file_for_write(directory.join(name), &["md"])?;
        if matching_file(&saved, content)? {
            return Ok(saved.to_string_lossy().into_owned());
        }
        saved
    } else {
        let title = note_title(content);
        let mut name = format!("{title}.md");
        let mut index = 2;
        while directory.join(&name).try_exists().map_err(|e| e.to_string())? {
            name = format!("{title} ({index}).md");
            index += 1;
        }
        let path = guard.resolve_file_for_write(directory.join(&name), &["md"])?;
        write_new_bytes(&receipt, name.as_bytes())?;
        path
    };
    if let Err(error) = write_new_bytes(&path, content.as_bytes()) {
        // Promotion may have succeeded even if sidecar cleanup / the receipt failed.
        if !matching_file(&path, content)? {
            return Err(error);
        }
    }
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn save_quick_note(
    app: tauri::AppHandle,
    library_root: String,
    target_dir: String,
    operation_id: String,
    content: String,
) -> Result<String, String> {
    let receipts = super::config::config_directory(&app)?.join("quick-note-receipts");
    capture_with_receipt(&receipts, &library_root, &target_dir, &operation_id, &content)
}

#[cfg(test)]
mod tests {
    use super::*;
    const ID: &str = "0123456789abcdef0123456789abcdef";
    fn capture(root: &str, directory: &str, id: &str, content: &str) -> Result<String, String> {
        capture_with_receipt(&Path::new(root).with_extension("receipts"), root, directory, id, content)
    }
    #[test]
    fn continuity_titles_allow_ordinary_words_but_not_devices() {
        for title in ["Community 讨论纪要", "Computer", "LPT说明", "COM10", "公司"] {
            assert_eq!(note_title(&format!("# {title}\n正文")), title);
        }
        for device in ["com1", "LPT2.md", "COM³", "NUL"] {
            assert_ne!(note_title(device), device);
        }
    }
    #[test]
    fn audit_titles_are_readable_unique_and_retryable() {
        let root = fixture();
        let r = root.path().to_str().unwrap();
        let body = "# 现场核查\n\n内容";
        let first = capture(r, r, ID, body).unwrap();
        let second = capture(r, r, "11111111111111111111111111111111", body).unwrap();
        assert!(first.ends_with("现场核查.md"));
        assert!(second.ends_with("现场核查 (2).md"));
        assert_eq!(capture(r, r, ID, body).unwrap(), first);
        assert!(capture(r, r, ID, "changed").is_err());
    }
    struct Fixture(std::path::PathBuf);
    impl Fixture {
        fn path(&self) -> &Path {
            &self.0
        }
    }
    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(self.0.with_extension("receipts"));
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn fixture() -> Fixture {
        static SEQUENCE: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "longedit-quick-note-test-{}-{nonce}-{}",
            std::process::id(),
            SEQUENCE.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
        ));
        fs::create_dir(&path).unwrap();
        Fixture(path)
    }
    #[test]
    fn lost_receipt_retry_returns_same_file_and_content() {
        let root = fixture();
        let r = root.path().to_str().unwrap();
        let first = capture(r, r, ID, "会议笔记").unwrap();
        assert_eq!(capture(r, r, ID, "会议笔记").unwrap(), first);
        assert_eq!(fs::read_to_string(first).unwrap(), "会议笔记");
        assert_eq!(fs::read_dir(root.path()).unwrap().count(), 1);
    }
    #[test]
    fn changed_content_never_overwrites_same_operation() {
        let root = fixture();
        let r = root.path().to_str().unwrap();
        let p = capture(r, r, ID, "original").unwrap();
        assert!(capture(r, r, ID, "changed").is_err());
        assert_eq!(fs::read_to_string(p).unwrap(), "original");
    }
    #[test]
    fn validates_id_and_workspace_boundary() {
        let root = fixture();
        let outside = fixture();
        let r = root.path().to_str().unwrap();
        assert!(capture(r, r, "../../escape", "body").is_err());
        assert!(capture(r, outside.path().to_str().unwrap(), ID, "body").is_err());
        assert_eq!(fs::read_dir(outside.path()).unwrap().count(), 0);
    }
    #[test]
    fn failed_destination_can_be_repaired_without_duplicate() {
        let root = fixture();
        let r = root.path().to_str().unwrap();
        let dir = root.path().join("Inbox");
        fs::write(&dir, "occupied").unwrap();
        assert!(capture(r, dir.to_str().unwrap(), ID, "body").is_err());
        fs::remove_file(&dir).unwrap();
        capture(r, dir.to_str().unwrap(), ID, "body").unwrap();
        capture(r, dir.to_str().unwrap(), ID, "body").unwrap();
        assert_eq!(fs::read_dir(dir).unwrap().count(), 1);
    }
    #[test]
    fn concurrent_same_operation_produces_one_file() {
        let root = fixture();
        let r = root.path().to_str().unwrap().to_owned();
        let tasks: Vec<_> = (0..4)
            .map(|_| {
                let r = r.clone();
                std::thread::spawn(move || capture(&r, &r, ID, "body").unwrap())
            })
            .collect();
        let paths: Vec<_> = tasks.into_iter().map(|t| t.join().unwrap()).collect();
        assert!(paths.iter().all(|p| p == &paths[0]));
        assert_eq!(fs::read_dir(root.path()).unwrap().count(), 1);
    }
}
