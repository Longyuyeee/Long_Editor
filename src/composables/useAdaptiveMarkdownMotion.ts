import { onUnmounted } from 'vue'
import { createMarkdownFrameMonitor } from '../utils/markdownMotion'
import { stopSelectionMotion } from '../services/selectionMotion'
import { isWindowVisible, observeVisibility } from '../services/windowVisibility'

// Allow startup and two complete slow-frame windows, then stop requesting
// frames. Activity extends the deadline without restarting the slow detector.
const sampleDuration = 4500
const activityEvents = ['pointerdown', 'keydown', 'input', 'wheel', 'scroll', 'resize']

export function useAdaptiveMarkdownMotion(getVditor: () => any) {
  let stop = () => {}
  const startAdaptiveMotion = () => {
    stop()
    const root = getVditor()?.vditor?.element as HTMLElement | undefined
    if (!root) return
    let request = 0, intersecting = false, degraded = false, disposed = false
    let sampleUntil = 0
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => {
      const reduced = preference.matches || degraded
      if (reduced) stopSelectionMotion()
      root.classList.toggle('markdown-motion-reduced', reduced)
      root.dataset.markdownMotion = reduced ? 'reduced' : 'full'
      root.dataset.markdownMotionReason = preference.matches ? 'preference' : degraded ? 'sustained-slow-frames' : 'normal'
    }
    const monitor = createMarkdownFrameMonitor(() => { degraded = true; apply() })
    const canSample = () => !disposed && intersecting && isWindowVisible()
      && document.hasFocus() && !preference.matches && !degraded
    const pause = () => {
      if (request) cancelAnimationFrame(request)
      request = 0
      root.classList.toggle('markdown-motion-idle', true)
    }
    const tick = (now: number) => {
      request = 0
      if (disposed) return
      if (!canSample() || now >= sampleUntil) return pause()
      monitor.frame(now)
      if (!degraded) request = requestAnimationFrame(tick)
    }
    const wake = () => {
      if (!canSample()) return
      const now = performance.now()
      sampleUntil = now + sampleDuration
      if (request) return
      root.classList.toggle('markdown-motion-idle', false)
      monitor.reset(now)
      request = requestAnimationFrame(tick)
    }
    const resume = () => {
      if (disposed) return
      pause()
      apply()
      wake()
    }
    const observer = new IntersectionObserver(entries => {
      const visible = entries.some(entry => entry.isIntersecting)
      if (intersecting !== visible) { intersecting = visible; resume() }
    })
    observer.observe(root)
    for (const event of activityEvents) window.addEventListener(event, wake, { capture: true, passive: true })
    const unsubscribe = observeVisibility(resume)
    window.addEventListener('focus', resume)
    window.addEventListener('blur', pause)
    preference.addEventListener('change', resume)
    resume()
    stop = () => {
      disposed = true
      cancelAnimationFrame(request)
      observer.disconnect()
      for (const event of activityEvents) window.removeEventListener(event, wake, true)
      unsubscribe()
      window.removeEventListener('focus', resume)
      window.removeEventListener('blur', pause)
      preference.removeEventListener('change', resume)
      root.classList.remove('markdown-motion-reduced')
      root.classList.remove('markdown-motion-idle')
      delete root.dataset.markdownMotion
      delete root.dataset.markdownMotionReason
    }
  }
  onUnmounted(() => stop())
  return { startAdaptiveMotion }
}
