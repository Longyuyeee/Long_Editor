//! A change stamp joins a range reader to an open revision. Only a content
//! digest is persistent evidence, never the stamp or the PDF trailer ID.
use std::{fs::File, path::Path};

#[cfg(windows)]
pub(crate) fn file_stamp(file: &File) -> Result<String, String> {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Storage::FileSystem::{
        FileBasicInfo, GetFileInformationByHandle, GetFileInformationByHandleEx,
        BY_HANDLE_FILE_INFORMATION, FILE_BASIC_INFO,
    };
    let mut info = BY_HANDLE_FILE_INFORMATION::default();
    let mut basic = FILE_BASIC_INFO::default();
    // SAFETY: the handle stays open and both writable structures match the
    // selected information class and byte count.
    unsafe {
        if GetFileInformationByHandle(file.as_raw_handle(), &mut info) == 0
            || GetFileInformationByHandleEx(
                file.as_raw_handle(),
                FileBasicInfo,
                (&raw mut basic).cast(),
                std::mem::size_of_val(&basic) as u32,
            ) == 0
        {
            return Err(std::io::Error::last_os_error().to_string());
        }
    }
    Ok(format!(
        "{}:{}:{}:{}:{}:{}",
        info.dwVolumeSerialNumber,
        info.nFileIndexHigh,
        info.nFileIndexLow,
        basic.CreationTime,
        basic.ChangeTime,
        basic.LastWriteTime
    ))
}

#[cfg(unix)]
pub(crate) fn file_stamp(file: &File) -> Result<String, String> {
    use std::os::unix::fs::MetadataExt;
    let m = file.metadata().map_err(|e| e.to_string())?;
    Ok(format!(
        "{}:{}:{}:{}:{}",
        m.dev(),
        m.ino(),
        m.ctime(),
        m.ctime_nsec(),
        m.len()
    ))
}

pub(crate) fn stamp(path: &Path) -> Result<String, String> {
    file_stamp(&File::open(path).map_err(|e| e.to_string())?)
}

pub(crate) fn index_stamp(path: &Path) -> Option<String> {
    let name = path.file_name()?.to_str()?.to_ascii_lowercase();
    if name.ends_with(".pdf") || name.ends_with(".pdf.annotations.json") || name.ends_with(".pdf.ocr.json") {
        stamp(path).ok()
    } else { None }
}

pub(crate) fn check_stamp(path: &Path, expected: &str) -> Result<(), String> {
    if stamp(path)? != expected {
        return Err("PDF 在读取期间变化，请重新打开".into());
    }
    Ok(())
}

pub(crate) fn read_companion(path: &Path, limit: u64) -> Result<Option<Vec<u8>>, String> {
    use std::io::Read;
    match path.symlink_metadata() {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.to_string()),
        Ok(m) if !m.is_file() || m.len() > limit => {
            return Err("PDF 附属文件不是普通文件或超过大小上限".into())
        }
        _ => {}
    }
    let mut bytes = vec![];
    File::open(path)
        .and_then(|file| file.take(limit + 1).read_to_end(&mut bytes))
        .map_err(|e| e.to_string())?;
    if bytes.len() as u64 > limit {
        return Err("PDF 附属文件超过大小上限".into());
    }
    Ok(Some(bytes))
}

pub(crate) fn revision(bytes: Option<&[u8]>) -> String {
    use sha2::{Digest, Sha256};
    bytes
        .map(|b| format!("{:x}", Sha256::digest(b)))
        .unwrap_or_else(|| "missing".into())
}
