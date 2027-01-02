import { fileStylePathKey } from '../utils/fileDisplayStyles'

// A creation can navigate to another view before Vditor has loaded. Hand
// off focus only once, only to that file, and never after a newer gesture.
let intent: { key: string; cancel: () => void } | undefined

export function requestNewNoteFocus(path: string) {
  intent?.cancel()
  if (!/\.(md|markdown)$/i.test(path)) return
  const cancel = () => {
    window.removeEventListener('pointerdown', cancel, true)
    window.removeEventListener('keydown', cancel, true)
    window.clearTimeout(timer)
    if (intent?.cancel === cancel) intent = undefined
  }
  const timer = window.setTimeout(cancel, 10000)
  window.addEventListener('pointerdown', cancel, true)
  window.addEventListener('keydown', cancel, true)
  intent = { key: fileStylePathKey(path), cancel }
}

export function takeNewNoteFocus(path: string) {
  if (!intent || fileStylePathKey(path) !== intent.key) return false
  intent.cancel()
  return true
}
