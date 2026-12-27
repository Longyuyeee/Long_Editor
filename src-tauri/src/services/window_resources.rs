//! Windows can hide the host HWND without changing WebView2's visibility.
//! Keep JS alive for draft acknowledgements, history and quick capture.
#[cfg(windows)]
pub fn sync(webview: &tauri::Webview) {
    update(webview, false);
}

#[cfg(windows)]
fn update(webview: &tauri::Webview, report_initial: bool) {
    use tauri::Emitter;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows_core::Interface;

    let window = webview.window();
    // Read the host at execution time, including rapid hide/show sequences.
    let _ = webview.with_webview(move |platform| {
        let visible =
            window.is_visible().unwrap_or(true) && !window.is_minimized().unwrap_or(false);
        let controller = platform.controller();
        // SAFETY: Tauri runs this closure on the WebView's UI thread. Neither
        // COM reference escapes the callback. Older runtimes may lack v19.
        let changed = unsafe {
            let mut current = windows_core::BOOL::default();
            controller.IsVisible(&mut current).is_err() || current.as_bool() != visible
        };
        // WebView2 can keep document.hidden false even for a minimized HWND.
        // Also report on subscription, including a hidden autostart.
        if changed || report_initial {
            let _ = window.emit_to(window.label(), "window-visibility-changed", visible);
        }
        if !changed {
            return;
        }
        unsafe {
            if controller.SetIsVisible(visible).is_err() {
                return;
            }
            if let Ok(view) = controller
                .CoreWebView2()
                .and_then(|v| v.cast::<ICoreWebView2_19>())
            {
                let _ = view.SetMemoryUsageTargetLevel(if visible {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                } else {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                });
            }
        }
    });
}

// Hiding to the tray does not necessarily produce a resize or focus event.
// Only the calling WebView can request a recheck, never supply its own state.
#[tauri::command]
pub fn sync_window_visibility(_webview: tauri::Webview) {
    #[cfg(windows)]
    update(&_webview, true);
}
