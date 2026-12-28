//! File identity and change time survive restoring mtime after an edit.
//! This is a freshness hint for navigation, not a substitute for save conflict checks.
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
    // Query file identity without opening or hydrating the body on Windows.
    #[cfg(windows)]
    let file = {
        use std::os::windows::fs::OpenOptionsExt;
        use windows_sys::Win32::Storage::FileSystem::FILE_READ_ATTRIBUTES;
        File::options().access_mode(FILE_READ_ATTRIBUTES).open(path)
    };
    #[cfg(unix)]
    let file = File::open(path);
    file_stamp(&file.map_err(|e| e.to_string())?)
}

pub(crate) fn revision(size: u64, modified_nanos: u64, change: Option<&str>) -> String {
    match change {
        Some(value) => format!("{size}:{modified_nanos}:{value}"),
        None => format!("{size}:{modified_nanos}"),
    }
}

pub(crate) fn current(path: &Path, metadata: &std::fs::Metadata) -> String {
    let nanos = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_nanos().min(u64::MAX as u128) as u64)
        .unwrap_or(0);
    revision(metadata.len(), nanos, stamp(path).ok().as_deref())
}
