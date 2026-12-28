//! A change stamp joins a range reader to an open revision. Only a content
//! digest is persistent evidence, never the stamp or the PDF trailer ID.
use std::{fs::File, path::Path};
pub(crate) use super::file_revision::{file_stamp, stamp};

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
