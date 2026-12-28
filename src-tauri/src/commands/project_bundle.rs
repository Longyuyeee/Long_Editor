//! An export keeps the directory tree intact. No source file is ever rewritten.
use super::file_relations::{project_relations, write_project_relations, FileRelation};
use super::work_sessions::{self, PortableWorkSession};
use crate::services::{
    archive_dependencies::{self, DependencyEvidence},
    workspace_guard::WorkspaceGuard,
};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet, VecDeque},
    fs,
    io::{self, Read, Write},
    path::{Path, PathBuf},
};

fn allowed(relative: &Path) -> bool {
    let mut components = relative.components().peekable();
    while let Some(component) = components.next() {
        let std::path::Component::Normal(name) = component else {
            return false;
        };
        let name = name.to_string_lossy();
        // Only follow named attachments. Never enumerate a hidden directory.
        if name.starts_with('.') && !(name == ".assets" && components.peek().is_some()) {
            return false;
        }
    }
    true
}
fn relative(root: &Path, path: &Path) -> Option<String> {
    let r = path.strip_prefix(root).ok()?;
    if !allowed(r) || r.as_os_str().is_empty() {
        return None;
    }
    Some(r.to_string_lossy().replace('\\', "/"))
}

pub(crate) fn document_links(
    root: &Path,
    path: &Path,
    text: &str,
) -> Vec<(DependencyEvidence, Option<PathBuf>)> {
    let mut cache = BTreeMap::new();
    archive_dependencies::move_mentions(&path.to_string_lossy(), text)
        .into_iter()
        .filter(|e| {
            matches!(
                e.kind,
                "markdown" | "reference_definition" | "html_attribute"
            )
        })
        .map(|entry| {
            let resolved = cache
                .entry(entry.target.clone())
                .or_insert_with(|| {
                    let result = archive_dependencies::resolve_relative(root, &entry);
                    if result.status != "resolved_file" {
                        return None;
                    }
                    let full = PathBuf::from(result.path?).canonicalize().ok()?;
                    relative(root, &full)?;
                    Some(full)
                })
                .clone();
            (entry, resolved)
        })
        .collect()
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ProjectPlan {
    files: Vec<Item>,
    relations: Vec<FileRelation>,
    warnings: BTreeSet<String>,
    fingerprint: String,
}
#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
struct Item {
    picked: bool,
    path: String,
    bytes: u64,
    links: Vec<String>,
    blocked: bool,
    #[serde(skip)]
    hash: String,
}
fn digest(
    path: &Path,
    mut output: impl Write,
    mut wrote: impl FnMut(u64),
) -> Result<String, String> {
    let mut input = fs::File::open(path).map_err(|e| e.to_string())?;
    let mut buffer = [0; 65536];
    let mut hasher = Sha256::new();
    loop {
        let n = input.read(&mut buffer).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hasher.update(&buffer[..n]);
        output.write_all(&buffer[..n]).map_err(|e| e.to_string())?;
        wrote(n as u64);
    }
    Ok(format!("{:x}", hasher.finalize()))
}
fn plan(guard: &WorkspaceGuard, paths: &[String]) -> Result<ProjectPlan, String> {
    let root = guard.root();
    if paths.is_empty() {
        return Err("请选择要交接的文件".into());
    }
    let mut queue = VecDeque::new();
    for p in paths {
        let full = guard.resolve_existing_file(p, &[])?;
        queue.push_back(relative(root, &full).ok_or("请只选择资料库里的普通文件")?);
    }
    let seeds: BTreeSet<_> = queue.iter().cloned().collect();
    let manual = project_relations(root)?;
    for relation in &manual {
        if seeds.contains(&relation.source_path) {
            queue.push_back(relation.target_path.clone())
        }
        if seeds.contains(&relation.target_path) {
            queue.push_back(relation.source_path.clone())
        }
    }
    let mut warnings = BTreeSet::new();
    let mut seen = BTreeSet::new();
    let mut files = vec![];
    while let Some(name) = queue.pop_front() {
        if !seeds.contains(&name) && name.to_lowercase().ends_with(".longedit-session.json") {
            warnings.insert(format!("已排除关联的个人现场文件 {name}"));
            continue;
        }
        if !seen.insert(name.clone()) {
            continue;
        }
        if seen.len() > 2000 {
            return Err("关联文件超过 2000 个，请缩小选择范围".into());
        }
        let Ok(full) = guard.resolve_existing_file(&name, &[]) else {
            warnings.insert(format!("找不到关联文件 {name}"));
            continue;
        };
        if relative(root, &full).as_deref() != Some(name.as_str()) {
            warnings.insert(format!("已跳过重定向路径 {name}"));
            continue;
        }
        let bytes = fs::metadata(&full).map_err(|e| e.to_string())?.len();
        let mut links = BTreeSet::new();
        let mut blocked = false;
        let hash = if matches!(
            full.extension()
                .and_then(|e| e.to_str())
                .unwrap_or_default()
                .to_ascii_lowercase()
                .as_str(),
            "md" | "markdown"
        ) {
            if bytes > 32 * 1024 * 1024 {
                return Err(format!("笔记过大，无法核对引用 {name}"));
            }
            let text =
                fs::read_to_string(&full).map_err(|_| format!("无法读取 UTF-8 笔记 {name}"))?;
            for (entry, resolved) in document_links(root, &full, &text) {
                if let Some(target) = resolved.and_then(|p| relative(root, &p)) {
                    if links.insert(target.clone()) {
                        queue.push_back(target)
                    }
                } else {
                    let destination = urlencoding::decode(&entry.target).unwrap_or_default();
                    if Path::new(destination.as_ref()).is_absolute()
                        || destination.starts_with("file:")
                        || destination.contains(":\\")
                        || destination.starts_with('/')
                    {
                        blocked = true;
                        warnings.insert(format!(
                            "{name} 第 {} 行含本机绝对路径，请改为相对链接后重新预览",
                            entry.line
                        ));
                    } else {
                        warnings.insert(format!(
                            "{name} 第 {} 行引用缺失、位于库外或无法识别",
                            entry.line
                        ));
                    }
                }
            }
            for mention in crate::formats::markdown::extract_wikilink_mentions(&text) {
                warnings.insert(format!(
                    "{name} 第 {} 行的双链需手动确认已包含目标",
                    mention.line
                ));
            }
            format!("{:x}", Sha256::digest(text.as_bytes()))
        } else if full
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("canvas"))
        {
            // The Canvas file node is relative to the library root. No basename
            // search, URL fetching or traversal of arbitrary JSON properties.
            let mut text = String::new();
            fs::File::open(&full)
                .map_err(|e| e.to_string())?
                .take(20 * 1024 * 1024 + 1)
                .read_to_string(&mut text)
                .map_err(|_| format!("无法读取画布 {name}"))?;
            if text.len() > 20 * 1024 * 1024 {
                return Err(format!("画布过大，无法核对引用 {name}"));
            }
            crate::formats::canvas::validate_canvas_json(&text)?;
            let board: serde_json::Value =
                serde_json::from_str(&text).map_err(|e| e.to_string())?;
            for node in board["nodes"].as_array().into_iter().flatten() {
                if node["type"] != "file" {
                    continue;
                }
                let Some(path) = node["file"].as_str() else {
                    warnings.insert(format!("{name} 有文件节点未指定路径"));
                    continue;
                };
                let input = path.replace('\\', "/");
                if input.starts_with('/') || input.contains(':') {
                    blocked = true;
                    warnings.insert(format!("{name} 含本机绝对路径，请改为库内相对路径"));
                    continue;
                }
                let resolved = if allowed(Path::new(&input)) {
                    guard
                        .resolve_existing_file(&input, &[])
                        .ok()
                        .and_then(|file| relative(root, &file))
                } else {
                    None
                };
                if let Some(target) = resolved.filter(|resolved| resolved == &input) {
                    if links.insert(target.clone()) {
                        queue.push_back(target);
                    }
                } else {
                    warnings.insert(format!("{name} 的文件节点缺失或不在可移交范围内"));
                }
            }
            format!("{:x}", Sha256::digest(text.as_bytes()))
        } else {
            digest(&full, io::sink(), |_| {})?
        };
        files.push(Item {
            picked: seeds.contains(&name),
            path: name,
            bytes,
            links: links.into_iter().collect(),
            blocked,
            hash,
        });
    }
    let mut names = BTreeMap::new();
    for file in &files {
        let leaf = file
            .path
            .rsplit('/')
            .next()
            .unwrap_or_default()
            .to_lowercase();
        if let Some(other) = names.insert(leaf, &file.path) {
            warnings.insert(format!("同名文件按原目录分别保留 {other} 和 {}", file.path));
        }
    }
    let relations: Vec<_> = manual
        .into_iter()
        .filter(|r| seen.contains(&r.source_path) && seen.contains(&r.target_path))
        .collect();
    let mut sum = Sha256::new();
    for f in &files {
        sum.update(f.path.as_bytes());
        sum.update(f.hash.as_bytes())
    }
    sum.update(serde_json::to_vec(&relations).map_err(|e| e.to_string())?);
    Ok(ProjectPlan {
        files,
        relations,
        warnings,
        fingerprint: format!("{:x}", sum.finalize()),
    })
}
fn export(
    guard: &WorkspaceGuard,
    paths: &[String],
    selected: Vec<String>,
    fingerprint: &str,
    destination: &Path,
    session: Option<PortableWorkSession>,
    mut progress: impl FnMut(usize, u64),
) -> Result<String, String> {
    let preview = plan(guard, paths)?;
    if preview.fingerprint != fingerprint {
        return Err("文件或关系已变化，请重新预览后再打包".into());
    }
    let chosen: BTreeSet<_> = selected.into_iter().collect();
    if chosen.is_empty()
        || preview
            .files
            .iter()
            .filter(|f| !f.blocked && chosen.contains(&f.path))
            .count()
            != chosen.len()
    {
        return Err("请重新选择预览中的可用文件".into());
    }
    if session.is_some()
        && chosen
            .iter()
            .any(|name| name.eq_ignore_ascii_case(work_sessions::PROJECT_SESSION))
    {
        return Err("已选择同名现场文件，请取消勾选该文件或关闭携带阅读位置。".into());
    }
    let session = session
        .map(|value| work_sessions::project_session(value, &chosen))
        .transpose()?;
    let parent = WorkspaceGuard::new(destination)?;
    if parent.root().starts_with(guard.root()) {
        return Err("请选择原资料库之外的目录".into());
    }
    // Stage on the destination volume. A process crash can leave only an
    // explicitly unfinished folder. Normal failures drop our private TempDir.
    let staging = tempfile::Builder::new()
        .prefix(".打包未完成-")
        .tempdir_in(parent.root())
        .map_err(|e| format!("无法在所选目录写入项目，请更换目录。{e}"))?;
    let dir = staging.path();
    let mut copied = 0;
    let result = (|| -> Result<(), String> {
        let target = WorkspaceGuard::new(dir)?;
        for (i, file) in preview
            .files
            .iter()
            .filter(|f| chosen.contains(&f.path))
            .enumerate()
        {
            progress(i + 1, copied);
            let src = guard.resolve_existing_file(&file.path, &[])?;
            let dest = target.resolve_for_write(&file.path)?;
            fs::create_dir_all(dest.parent().ok_or("目标目录不可用")?)
                .map_err(|e| e.to_string())?;
            let mut output = fs::File::create_new(dest).map_err(|e| e.to_string())?;
            if digest(&src, &mut output, |n| {
                copied += n;
                progress(i + 1, copied);
            })? != file.hash
            {
                return Err("文件在复制时变化，请重新预览".into());
            }
            output.sync_all().map_err(|e| e.to_string())?;
        }
        let relations: Vec<_> = preview
            .relations
            .into_iter()
            .filter(|r| chosen.contains(&r.source_path) && chosen.contains(&r.target_path))
            .collect();
        if !relations.is_empty() {
            write_project_relations(target.root(), relations)?
        }
        if let Some(session) = session.as_ref() {
            work_sessions::write_project_session(target.root(), session)?;
        }
        Ok(())
    })();
    if let Err(error) = result {
        let path = dir.display().to_string();
        if staging.close().is_err() {
            return Err(format!("打包中断，请勿移交未完成的目录 {path}。{error}"));
        }
        return Err(format!(
            "打包中断，未生成项目。请检查可用空间或目录权限后重试。{error}"
        ));
    }
    for index in 1..=1000 {
        let name = if index == 1 {
            "交接项目".to_string()
        } else {
            format!("交接项目 ({index})")
        };
        let output = parent.root().join(name);
        if output.try_exists().map_err(|e| e.to_string())? {
            continue;
        }
        #[cfg(windows)]
        let moved = crate::services::archive_move::rename_no_replace(dir, &output);
        #[cfg(not(windows))]
        let moved = fs::rename(dir, &output);
        match moved {
            Ok(()) => {
                // The old path no longer belongs to this export.
                let _ = staging.keep();
                return Ok(output.to_string_lossy().into_owned());
            }
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(format!("未能完成项目，请更换输出目录后重试。{e}")),
        }
    }
    Err("同名项目过多，请更换输出目录".into())
}

#[tauri::command]
pub async fn preview_project_bundle(
    library_root: String,
    paths: Vec<String>,
) -> Result<ProjectPlan, String> {
    tauri::async_runtime::spawn_blocking(move || plan(&WorkspaceGuard::new(library_root)?, &paths))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn export_project_bundle(
    library_root: String,
    paths: Vec<String>,
    selected: Vec<String>,
    fingerprint: String,
    destination: String,
    session: Option<PortableWorkSession>,
    webview: tauri::Webview,
    on_progress: Option<tauri::ipc::JavaScriptChannelId>,
) -> Result<String, String> {
    let on_progress = on_progress.map(|id| id.channel_on(webview));
    tauri::async_runtime::spawn_blocking(move || {
        let mut last: Option<std::time::Instant> = None;
        export(
            &WorkspaceGuard::new(library_root)?,
            &paths,
            selected,
            &fingerprint,
            Path::new(&destination),
            session,
            |index, bytes| {
                if let Some(channel) = &on_progress {
                    if last.is_some_and(|t| t.elapsed().as_millis() < 120) {
                        return;
                    }
                    let _ = channel.send((index, bytes));
                    last = Some(std::time::Instant::now());
                }
            },
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn interrupted_copy_is_not_published_and_retries_preserve_other_projects() {
        let work = crate::services::test_workspace::TestWorkspace::new();
        let source = work.0.join("original");
        fs::create_dir(&source).unwrap();
        let previous = work.0.join("交接项目");
        fs::create_dir(&previous).unwrap();
        fs::write(previous.join("用户.txt"), "原件").unwrap();
        let paths = vec!["a.txt".to_owned(), "b.txt".to_owned()];
        for name in &paths {
            fs::write(source.join(name), name).unwrap();
        }
        let guard = WorkspaceGuard::new(&source).unwrap();
        let preview = plan(&guard, &paths).unwrap();
        let failed = export(
            &guard,
            &paths,
            paths.clone(),
            &preview.fingerprint,
            &work.0,
            None,
            |index, bytes| {
                if index == 1 && bytes > 0 {
                    fs::remove_file(source.join("b.txt")).unwrap();
                }
            },
        );
        assert!(failed.is_err());
        assert_eq!(fs::read_dir(&work.0).unwrap().count(), 2);
        fs::write(source.join("b.txt"), "b.txt").unwrap();
        let mut last = (0, 0);
        let output = export(
            &guard,
            &paths,
            paths.clone(),
            &preview.fingerprint,
            &work.0,
            None,
            |i, n| last = (i, n),
        )
        .unwrap();
        assert_eq!(last, (2, 10));
        assert!(output.ends_with("交接项目 (2)"));
        assert_eq!(
            fs::read_to_string(previous.join("用户.txt")).unwrap(),
            "原件"
        );
    }

    #[test]
    fn large_plan_keeps_same_names_separate_and_warns_on_missing_files() {
        let work = crate::services::test_workspace::TestWorkspace::new();
        let guard = WorkspaceGuard::new(&work.0).unwrap();
        let mut paths = vec!["start.md".to_string()];
        fs::write(work.0.join("start.md"), "![图片](lost.png)").unwrap();
        for i in 0..1999 {
            fs::create_dir(work.0.join(i.to_string())).unwrap();
            let path = format!("{i}/同名.txt");
            fs::write(work.0.join(&path), i.to_string()).unwrap();
            paths.push(path);
        }
        let preview = plan(&guard, &paths).unwrap();
        assert_eq!(preview.files.len(), 2000);
        assert_eq!(
            preview
                .warnings
                .iter()
                .filter(|w| w.contains("同名文件"))
                .count(),
            1998
        );
        assert!(preview.warnings.iter().any(|w| w.contains("引用缺失")));
        fs::write(work.0.join("lost.png"), b"found").unwrap();
        assert!(plan(&guard, &paths).unwrap_err().contains("2000"));
    }

    #[test]
    fn handoff_uses_a_new_root_and_does_not_copy_unrelated_content_or_personal_context() {
        let work = crate::services::test_workspace::TestWorkspace::new();
        let source = work.0.join("原库");
        fs::create_dir_all(source.join("笔记/.assets")).unwrap();
        fs::create_dir_all(source.join(".history")).unwrap();
        fs::write(source.join("笔记/方案.md"), "![图](.assets/会议%20图.png)\n[说明][a]\n\n[a]: 说明.txt\n[旧记录](../.history/私人.md)").unwrap();
        fs::write(source.join("笔记/.assets/会议 图.png"), b"saved image").unwrap();
        fs::write(source.join("笔记/.assets/未引用.png"), b"private").unwrap();
        fs::write(source.join(".history/私人.md"), "private").unwrap();
        fs::write(source.join("笔记/说明.txt"), "details").unwrap();
        fs::write(source.join("项目.canvas"),r#"{"nodes":[{"type":"file","id":"1","file":"笔记/方案.md","x":1,"y":1,"width":1,"height":1}],"edges":[]}"#).unwrap();
        let guard = WorkspaceGuard::new(&source).unwrap();
        let paths = vec!["项目.canvas".to_owned()];
        let preview = plan(&guard, &paths).unwrap();
        let selected = preview
            .files
            .iter()
            .map(|f| f.path.clone())
            .collect::<Vec<_>>();
        assert_eq!(selected.len(), 4, "{selected:?}");
        assert_eq!(
            preview
                .files
                .iter()
                .filter(|f| f.picked)
                .map(|f| f.path.as_str())
                .collect::<Vec<_>>(),
            vec!["项目.canvas"]
        );
        // An explicitly selected attachment is still a pick when another file
        // would have brought it into the project through a link.
        let also = plan(&guard, &[paths[0].clone(), "笔记/说明.txt".to_owned()]).unwrap();
        assert_eq!(also.files.iter().filter(|f| f.picked).count(), 2);
        let session:PortableWorkSession=serde_json::from_value(serde_json::json!({
            "kind":"longedit-work-session","schemaVersion":1,"savedAt":100,"name":"私人项目",
            "activePath":"笔记/方案.md","files":[{"relativePath":"笔记/方案.md","pinned":true,"view":{"scrollTop":780,"scrollLeft":0,"mode":"private"}}],
            "search":{"query":"私人检索","types":[],"scroll":0},
            "reference":{"relativePath":"私人.md","query":"private"}
        })).unwrap();
        let subset = vec!["项目.canvas".to_owned()];
        assert!(export(
            &guard,
            &paths,
            subset,
            &preview.fingerprint,
            &work.0,
            Some(session.clone()),
            |_, _| {}
        )
        .is_err());
        assert!(!work.0.join("交接项目").exists());
        let copy = export(
            &guard,
            &paths,
            selected,
            &preview.fingerprint,
            &work.0,
            Some(session),
            |_, _| {},
        )
        .unwrap();
        fs::rename(&source, work.0.join("离线原库")).unwrap();
        let destination = work.0.join("另一台电脑");
        fs::rename(copy, &destination).unwrap();
        let next = WorkspaceGuard::new(&destination).unwrap();
        assert_eq!(plan(&next, &paths).unwrap().files.len(), 4);
        assert_eq!(
            fs::read(destination.join("笔记/.assets/会议 图.png")).unwrap(),
            b"saved image"
        );
        assert!(!destination.join("笔记/.assets/未引用.png").exists());
        assert!(!destination.join(".history").exists());
        let data = fs::read_to_string(destination.join(work_sessions::PROJECT_SESSION)).unwrap();
        for forbidden in ["private", "私人", "原库", "pinned", "search", "reference"] {
            assert!(!data.contains(forbidden));
        }
        let session = work_sessions::load_project_session(&next).unwrap().unwrap();
        let fields = serde_json::to_value(session).unwrap();
        assert_eq!(fields["files"][0]["view"]["scrollTop"], 780.);
        assert_eq!(fields["activePath"], "笔记/方案.md");
    }

    #[test]
    fn project_roundtrip() {
        let work = std::env::temp_dir().join(format!(
            "le-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let source = work.join("库");
        fs::create_dir_all(source.join("图")).unwrap();
        let guard = WorkspaceGuard::new(&source).unwrap();
        fs::write(source.join("方案.md"),"[属性](属性.json#le1-data) [再次](属性.json#le1-data)\n![图](图/a.png)\n`[不要](未选.md)`").unwrap();
        for p in ["图/a.png", "属性.json", "手动.txt", "未选.md"] {
            fs::write(source.join(p), "{}").unwrap()
        }
        write_project_relations(
            &source,
            vec![FileRelation {
                id: "a".repeat(32),
                source_path: "方案.md".into(),
                target_path: "手动.txt".into(),
                relation_type: "related".into(),
                note: "说明".into(),
            }],
        )
        .unwrap();
        let paths = vec!["方案.md".into()];
        let first = plan(&guard, &paths).unwrap();
        assert_eq!(first.files.len(), 4);
        let all = first
            .files
            .iter()
            .map(|f| f.path.clone())
            .collect::<Vec<_>>();
        let exported = export(
            &guard,
            &paths,
            all.clone(),
            &first.fingerprint,
            &work,
            None,
            |_, _| {},
        )
        .unwrap();
        fs::write(source.join("属性.json"), "changed").unwrap();
        assert!(export(
            &guard,
            &paths,
            all,
            &first.fingerprint,
            &work,
            None,
            |_, _| {}
        )
        .is_err());
        fs::rename(&source, work.join("移走")).unwrap();
        let copy = WorkspaceGuard::new(exported).unwrap();
        assert_eq!(plan(&copy, &paths).unwrap().files.len(), 4);
        assert_eq!(project_relations(copy.root()).unwrap().len(), 1);
        assert!(!copy.root().join("未选.md").exists());
        fs::remove_dir_all(work).unwrap();
    }
}
