use crate::formats::pdf_annotations::{
    validate_pdf_annotations, PdfAnnotationDocument, MAX_ANNOTATION_FILE_BYTES,
};
use crate::formats::pdf_ocr::{validate_pdf_ocr, PdfOcrDocument, MAX_OCR_SIDECAR_BYTES};
use std::collections::HashMap;
use super::pdf_source;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};
use std::time::UNIX_EPOCH;

const MAX_PDF_INDEX_BYTES: u64 = 64 * 1024 * 1024;
const MAX_EXTRACTED_CHARS: usize = 2_000_000;
const MAX_CACHED_PDFS: usize = 24;

#[derive(Clone, Debug)]
pub struct IndexedPdfAnnotation {
    pub verified: bool,
    pub id: String,
    pub page: u32,
    pub text: String,
}

#[derive(Clone, Debug)]
pub struct IndexedPdfOcrPage {
    pub verified: bool,
    pub page: u32,
    pub text: String,
}

#[derive(Clone, Debug, Default)]
pub struct PdfKnowledgeIndex {
    pub pages: Vec<String>,
    // These identify the exact bytes from which the reference text was parsed.
    pub source_digest: Option<String>,
    pub annotation_revision: Option<String>,
    pub ocr_revision: Option<String>,
    pub ocr_pages: Vec<IndexedPdfOcrPage>,
    pub annotations: Vec<IndexedPdfAnnotation>,
    pub extraction_failed: bool,
}

#[derive(Clone, Debug, Eq, PartialEq)]
struct FileSignature {
    stamps: [Option<String>; 3],
    size: u64,
    modified_nanos: u128,
    annotation_size: u64,
    annotation_modified_nanos: u128,
    ocr_size: u64,
    ocr_modified_nanos: u128,
}

#[derive(Clone)]
struct CacheEntry {
    signature: FileSignature,
    index: PdfKnowledgeIndex,
}

static PDF_INDEX_CACHE: LazyLock<Mutex<HashMap<PathBuf, CacheEntry>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

fn sidecar_path(pdf_path: &Path) -> Option<PathBuf> {
    let name = pdf_path.file_name()?.to_str()?;
    Some(pdf_path.with_file_name(format!("{}.annotations.json", name)))
}

fn ocr_sidecar_path(pdf_path: &Path) -> Option<PathBuf> {
    let name = pdf_path.file_name()?.to_str()?;
    Some(pdf_path.with_file_name(format!("{}.ocr.json", name)))
}

fn metadata_signature(path: &Path) -> (u64, u128) {
    path.metadata()
        .map(|metadata| {
            let modified = metadata
                .modified()
                .ok()
                .and_then(|value| value.duration_since(UNIX_EPOCH).ok())
                .map(|value| value.as_nanos())
                .unwrap_or(0);
            (metadata.len(), modified)
        })
        .unwrap_or((0, 0))
}

fn signature(pdf_path: &Path) -> FileSignature {
    let (size, modified_nanos) = metadata_signature(pdf_path);
    let (annotation_size, annotation_modified_nanos) = sidecar_path(pdf_path)
        .map(|path| metadata_signature(&path))
        .unwrap_or((0, 0));
    let (ocr_size, ocr_modified_nanos) = ocr_sidecar_path(pdf_path)
        .map(|path| metadata_signature(&path))
        .unwrap_or((0, 0));
    FileSignature {
        stamps: [
            pdf_source::stamp(pdf_path).ok(),
            sidecar_path(pdf_path).and_then(|path| pdf_source::stamp(&path).ok()),
            ocr_sidecar_path(pdf_path).and_then(|path| pdf_source::stamp(&path).ok()),
        ],
        size,
        modified_nanos,
        annotation_size,
        annotation_modified_nanos,
        ocr_size,
        ocr_modified_nanos,
    }
}

fn load_ocr_pages(pdf_path: &Path, digest: Option<&str>, revision: &mut Option<String>) -> Vec<IndexedPdfOcrPage> {
    let Some(path) = ocr_sidecar_path(pdf_path) else {
        return Vec::new();
    };
    let Ok(Some(content)) = pdf_source::read_companion(&path, MAX_OCR_SIDECAR_BYTES) else {
        return Vec::new();
    };
    let Ok(document) = serde_json::from_slice::<PdfOcrDocument>(&content) else {
        return Vec::new();
    };
    if validate_pdf_ocr(&document).is_err() {
        return Vec::new();
    }
    if document.source.pdf_file != pdf_path.file_name().unwrap_or_default().to_string_lossy() {
        return Vec::new();
    }
    let verified = digest.is_some() && document.source.sha256.as_deref() == digest
        && pdf_path.metadata().is_ok_and(|m| m.len() == document.source.size);
    if verified { *revision = Some(pdf_source::revision(Some(&content))); }
    document
        .pages
        .into_iter()
        .filter(|page| !page.text.trim().is_empty())
        .map(|page| IndexedPdfOcrPage {
            verified,
            page: page.page,
            text: page.text,
        })
        .collect()
}

fn trim_pages(pages: Vec<String>) -> Vec<String> {
    let mut remaining = MAX_EXTRACTED_CHARS;
    pages
        .into_iter()
        .map(|page| {
            if remaining == 0 {
                return String::new();
            }
            let char_count = page.chars().count();
            let value = if char_count > remaining {
                page.chars().take(remaining).collect()
            } else {
                page
            };
            remaining = remaining.saturating_sub(char_count);
            value
        })
        .collect()
}

fn load_annotations(pdf_path: &Path, digest: Option<&str>, revision: &mut Option<String>) -> Vec<IndexedPdfAnnotation> {
    let Some(path) = sidecar_path(pdf_path) else {
        return Vec::new();
    };
    let Ok(Some(content)) = pdf_source::read_companion(&path, MAX_ANNOTATION_FILE_BYTES) else {
        return Vec::new();
    };
    let Ok(document) = serde_json::from_slice::<PdfAnnotationDocument>(&content) else {
        return Vec::new();
    };
    if validate_pdf_annotations(&document).is_err() {
        return Vec::new();
    }
    if document.source.pdf_file != pdf_path.file_name().unwrap_or_default().to_string_lossy() {
        return Vec::new();
    }
    let verified = digest.is_some() && document.source.sha256.as_deref() == digest
        && pdf_path.metadata().is_ok_and(|m| m.len() == document.source.size);
    if verified { *revision = Some(pdf_source::revision(Some(&content))); }
    document
        .annotations
        .into_iter()
        .map(|annotation| IndexedPdfAnnotation {
            verified,
            id: annotation.id,
            page: annotation.page,
            text: format!("{} {}", annotation.quote, annotation.comment)
                .trim()
                .to_string(),
        })
        .collect()
}

pub fn load_pdf_index(pdf_path: &Path) -> PdfKnowledgeIndex {
    let current_signature = signature(pdf_path);
    if let Ok(cache) = PDF_INDEX_CACHE.lock() {
        if let Some(entry) = cache.get(pdf_path) {
            if entry.signature == current_signature {
                return entry.index.clone();
            }
        }
    }

    let (pages, mut extraction_failed) = if current_signature.size > MAX_PDF_INDEX_BYTES {
        (Vec::new(), true)
    } else {
        match pdf_extract::extract_text_by_pages(pdf_path) {
            Ok(pages) => (trim_pages(pages), false),
            Err(_) => (Vec::new(), true),
        }
    };
    // One bounded read shared by both companions, never on a cache hit.
    let digest = if current_signature.size <= MAX_PDF_INDEX_BYTES
        && (current_signature.ocr_size > 0 || current_signature.annotation_size > 0) {
        crate::commands::pdf_reading::digest(pdf_path).ok().map(|v| v.source_digest)
    } else { None };
    let mut ocr_revision = None;
    let mut annotation_revision = None;
    let ocr_pages = load_ocr_pages(pdf_path, digest.as_deref(), &mut ocr_revision);
    let annotations = load_annotations(pdf_path, digest.as_deref(), &mut annotation_revision);
    if ocr_pages.iter().any(|page| page.verified) {
        extraction_failed = false;
    }
    let index = PdfKnowledgeIndex {
        pages,
        ocr_pages,
        annotations,
        source_digest: digest,
        annotation_revision,
        ocr_revision,
        extraction_failed,
    };
    if current_signature != signature(pdf_path) {
        return PdfKnowledgeIndex { extraction_failed: true, ..Default::default() };
    }
    if let Ok(mut cache) = PDF_INDEX_CACHE.lock() {
        if cache.len() >= MAX_CACHED_PDFS && !cache.contains_key(pdf_path) {
            if let Some(oldest) = cache.keys().next().cloned() {
                cache.remove(&oldest);
            }
        }
        cache.insert(
            pdf_path.to_path_buf(),
            CacheEntry {
                signature: current_signature,
                index: index.clone(),
            },
        );
    }
    index
}

#[cfg(test)]
pub fn clear_pdf_index_cache() {
    if let Ok(mut cache) = PDF_INDEX_CACHE.lock() {
        cache.clear();
    }
}

#[test]
fn pdf_index_rechecks_bound_sources_after_same_time_replacement() {
    use std::fs;
    let root = std::env::temp_dir().join(format!("pdf-index-source-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));
    fs::create_dir(&root).unwrap();
    let pdf = root.join("budget.pdf");
    let bytes = include_bytes!("../../../scripts/fixtures/v126-search/Paper.pdf");
    fs::write(&pdf, bytes).unwrap();
    let modified = pdf.metadata().unwrap().modified().unwrap();
    let digest = crate::commands::pdf_reading::digest(&pdf).unwrap().source_digest;
    let source = serde_json::json!({"pdfFile":"budget.pdf", "size":bytes.len(), "modifiedAt":1, "sha256":digest});
    let annotations = serde_json::json!({"schemaVersion":1,"source":source,"annotations":[
        {"id":"note","kind":"comment","page":1,"color":"yellow","quote":"","comment":"原件480","createdAt":1,"updatedAt":1}
    ]});
    fs::write(sidecar_path(&pdf).unwrap(), annotations.to_string()).unwrap();
    let ocr = serde_json::json!({"schemaVersion":1,"source":source,"updatedAt":1,
        "provider":{"id":"tesseract-wasm","version":"7.0.0","languages":["eng"]},
        "pages":[{"page":1,"text":"旧扫描","confidence":97.0,"processedAt":1,"width":120,"height":120}]});
    fs::write(ocr_sidecar_path(&pdf).unwrap(), ocr.to_string()).unwrap();
    let index = load_pdf_index(&pdf);
    assert!(index.annotations[0].verified && index.ocr_pages[0].verified);
    assert_eq!(index.source_digest, Some(digest));
    assert_eq!(index.annotation_revision, Some(pdf_source::revision(Some(annotations.to_string().as_bytes()))));
    assert_eq!(index.ocr_revision, Some(pdf_source::revision(Some(ocr.to_string().as_bytes()))));
    let mut updated = bytes.to_vec();
    *updated.last_mut().unwrap() ^= 1;
    fs::write(&pdf, updated).unwrap();
    fs::OpenOptions::new().write(true).open(&pdf).unwrap().set_modified(modified).unwrap();
    let index = load_pdf_index(&pdf);
    assert!(!index.annotations[0].verified && !index.ocr_pages[0].verified);
    assert!(index.annotation_revision.is_none() && index.ocr_revision.is_none());
    assert_eq!(index.annotations[0].text, "原件480");
    assert_eq!(index.ocr_pages[0].text, "旧扫描");
    fs::remove_dir_all(root).unwrap();
}
