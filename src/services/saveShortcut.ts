// Check before page-level capture listeners and native WebView shortcuts.
// A valid chord still belongs to the current editor, never a global save broadcast.
const isSaveChord = (event: KeyboardEvent) =>
  (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's'

export function isPlainSave(event: KeyboardEvent, mac = macPlatform()) {
  return isSaveChord(event) && event.metaKey === mac && event.ctrlKey !== mac
    && !event.shiftKey && !event.altKey && !event.getModifierState?.('AltGraph')
    && !event.isComposing && event.keyCode !== 229 && !event.repeat && !event.defaultPrevented
}

const macPlatform = () => /^(Mac|iPhone|iPad|iPod)/.test(navigator.platform)

export function installSaveShortcutGuard(host: Window = window) {
  const mac = macPlatform()
  const guard = (event: KeyboardEvent) => {
    if (!isSaveChord(event)) return
    const doc = host.document
    if (isPlainSave(event, mac) && !doc.body?.inert &&
        !doc.querySelector('.command-palette-overlay, .n-modal, .n-dialog, [aria-modal="true"], dialog[open]')) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  host.addEventListener('keydown', guard, { capture: true })
  return () => host.removeEventListener('keydown', guard, { capture: true })
}

// Claim the event only after checking that this document owns the shortcut.
export function takeSaveShortcut(event: KeyboardEvent) {
  if (!isSaveChord(event) || !isPlainSave(event, macPlatform())) return false
  event.preventDefault()
  event.stopImmediatePropagation()
  return true
}
