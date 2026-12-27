// A minimized Windows host may still have a "visible" WebView document.
// Keep this state per window. An unfocused, visible split-screen view is live.
let hostVisible = true
const listeners = new Set<() => void>()

export function setHostVisible(visible: boolean) {
  if (visible === hostVisible) return
  hostVisible = visible
  for (const notify of listeners) notify()
}

export const isWindowVisible = () => hostVisible && !document.hidden

export function observeVisibility(changed: () => void) {
  let visible = isWindowVisible()
  const notify = () => {
    const next = isWindowVisible()
    if (next === visible) return
    visible = next
    changed()
  }
  listeners.add(notify)
  document.addEventListener('visibilitychange', notify)
  return () => {
    listeners.delete(notify)
    document.removeEventListener('visibilitychange', notify)
  }
}
