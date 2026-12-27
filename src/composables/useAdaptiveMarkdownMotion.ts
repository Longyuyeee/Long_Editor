import { onUnmounted, watch } from 'vue'
import { createMarkdownFrameMonitor } from '../utils/markdownMotion'
import { stopSelectionMotion } from '../services/selectionMotion'
import { observeMarkdownDecorations } from '../services/markdownDecorations'
import { isWindowVisible, observeVisibility } from '../services/windowVisibility'

// Allow startup and two complete slow-frame windows, then stop requesting
// frames. Activity extends the deadline without restarting the slow detector.
const startupDuration = 4500
const activityTail = 650
const activityEvents = ['pointerdown', 'keydown', 'input', 'wheel', 'scroll']

export function useAdaptiveMarkdownMotion(getVditor: () => any, appReduced: () => boolean) {
  let stop = () => {}
  const startAdaptiveMotion = () => {
    stop()
    const root = getVditor()?.vditor?.element as HTMLElement | undefined
    if (!root) return
    let request = 0, intersecting = false, degraded = false, disposed = false
    let sampleUntil = 0
    const decorations = observeMarkdownDecorations(root)
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const prefersReducedMotion = () => preference.matches || appReduced()
    const apply = () => {
      const reduced = prefersReducedMotion() || degraded
      if (reduced) stopSelectionMotion()
      root.classList.toggle('markdown-motion-reduced', reduced)
      root.dataset.markdownMotion = reduced ? 'reduced' : 'full'
      root.dataset.markdownMotionReason = prefersReducedMotion() ? 'preference' : degraded ? 'sustained-slow-frames' : 'normal'
    }
    const monitor = createMarkdownFrameMonitor(() => { degraded = true; pause(); apply() })
    const canSample = () => !disposed && intersecting && isWindowVisible()
      && document.hasFocus() && !prefersReducedMotion() && !degraded
    const pause = () => {
      if (request) cancelAnimationFrame(request)
      request = 0
      sampleUntil = 0
      decorations.setActive(false)
      root.classList.toggle('markdown-motion-idle', true)
    }
    const tick = (now: number) => {
      request = 0
      if (disposed) return
      if (!canSample() || now >= sampleUntil) return pause()
      monitor.frame(now)
      if (!degraded) request = requestAnimationFrame(tick)
    }
    const wake = (duration: number) => {
      if (!canSample()) return
      const now = performance.now()
      sampleUntil = Math.max(sampleUntil, now + duration)
      if (request) return
      root.classList.toggle('markdown-motion-idle', false)
      decorations.setActive(true)
      monitor.reset(now)
      request = requestAnimationFrame(tick)
    }
    const activity = () => wake(activityTail)
    const resume = () => {
      if (disposed) return
      pause()
      apply()
      wake(startupDuration)
    }
    const observer = new IntersectionObserver(entries => {
      const visible = entries.some(entry => entry.isIntersecting)
      if (intersecting !== visible) { intersecting = visible; resume() }
    })
    observer.observe(root)
    for (const event of activityEvents) root.addEventListener(event, activity, { capture: true, passive: true })
    window.addEventListener('resize', activity)
    const unsubscribe = observeVisibility(resume)
    const stopWatching = watch(appReduced, resume)
    window.addEventListener('focus', resume)
    window.addEventListener('blur', pause)
    preference.addEventListener('change', resume)
    resume()
    stop = () => {
      disposed = true
      cancelAnimationFrame(request)
      observer.disconnect()
      decorations.disconnect()
      for (const event of activityEvents) root.removeEventListener(event, activity, true)
      window.removeEventListener('resize', activity)
      unsubscribe()
      stopWatching()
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
