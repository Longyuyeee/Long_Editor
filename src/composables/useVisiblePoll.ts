import { onBeforeUnmount, onMounted, watch } from 'vue'
import { isWindowVisible, observeVisibility } from '../services/windowVisibility'

// For display-only refreshes. A visible log can be watched side by side
// without focus. Never gate saves, history or window messages on visibility.
export function useVisiblePoll(enabled: () => boolean, interval: number, refresh: () => Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let mounted = false
  let running = false
  let resumePending = false
  const active = () => mounted && isWindowVisible() && enabled()

  const schedule = (immediate = false) => {
    clearTimeout(timer)
    timer = undefined
    if (!active()) { resumePending = false; return }
    if (running) { resumePending ||= immediate; return }
    timer = setTimeout(tick, immediate ? 0 : interval)
  }
  async function tick() {
    timer = undefined
    if (!active()) return
    running = true
    try { await refresh() }
    finally {
      running = false
      const immediate = resumePending
      resumePending = false
      schedule(immediate)
    }
  }
  let unsubscribe: (() => void) | undefined
  watch(enabled, () => schedule())
  onMounted(() => {
    mounted = true
    unsubscribe = observeVisibility(() => schedule(true))
    schedule()
  })
  onBeforeUnmount(() => {
    mounted = false
    clearTimeout(timer)
    unsubscribe?.()
  })
}
