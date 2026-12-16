import type { ObjectDirective } from 'vue'

// Vite can minify 140ms to .14s. Web Animations always takes milliseconds.
export function motionMilliseconds(time: string) {
  const match = /^(\d*\.?\d+)(ms|s)$/i.exec(time.trim())
  return match ? Number(match[1]) * (match[2].toLowerCase() === 's' ? 1000 : 1) : 0
}

// Move just the small active marker. A change of route or file never fades the document.
const selected = (el: HTMLElement) => el.querySelector<HTMLElement>(
  '[aria-current="page"],[aria-selected="true"],button.active,button[aria-pressed="true"]',
)
const markers = new WeakMap<HTMLElement, { x: number; y: number; width: number; height: number; animation?: Animation }>()
const playing = new Set<Animation>()
const preference = () => window.matchMedia('(prefers-reduced-motion: reduce)')
let activePreference: MediaQueryList | undefined
function forget(animation: Animation) {
  playing.delete(animation)
  if (!playing.size && activePreference) {
    activePreference.removeEventListener('change', stopSelectionMotion)
    activePreference = undefined
  }
}
// CSS cannot interrupt Web Animations. Listen only while a marker is moving.
export function stopSelectionMotion() {
  for (const animation of playing) {
    animation.cancel()
    forget(animation)
  }
}
function track(animation: Animation) {
  playing.add(animation)
  if (!activePreference) {
    activePreference = preference()
    activePreference.addEventListener('change', stopSelectionMotion)
  }
  animation.onfinish = animation.oncancel = () => forget(animation)
}
const prefersQuietMotion = () => document.body.dataset.motion === 'reduced'
  || preference().matches
  || !!document.querySelector('.markdown-motion-reduced')

// CSS scroll-behavior cannot override an explicit 'smooth' in scrollIntoView.
// Read the current preference at navigation time, not for each scroll event.
export const workspaceScrollBehavior = (): ScrollBehavior => prefersQuietMotion() ? 'instant' : 'smooth'
const reduce = () => document.body.dataset.workspaceLayout === 'classic' || prefersQuietMotion()

// On fast consecutive changes the underline can be mid-flight. Continue from
// the painted point instead of jumping to the last target before reversing.
function markerCenter(item: HTMLElement, moving = false) {
  const rect = item.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const marker = getComputedStyle(item, '::after')
  const width = parseFloat(marker.width)
  const height = parseFloat(marker.height)
  if (!width || !height || marker.content === 'none') return
  const [tx, ty] = moving ? marker.translate.split(/\s+/).map(parseFloat) : []
  const [sx, sy] = moving ? marker.scale.split(/\s+/).map(parseFloat) : []
  return {
    x: rect.left + item.clientLeft + parseFloat(marker.left) + width / 2 + (tx || 0),
    y: rect.top + item.clientTop + parseFloat(marker.top) + height / 2 + (ty || 0),
    width: width * (sx || 1),
    height: height * (sy || sx || 1),
  }
}

type Marker = NonNullable<ReturnType<typeof markerCenter>>

export function selectionFrames(from: Marker, to: Marker, layout: string): Keyframe[] {
  const dx = from.x - to.x, dy = from.y - to.y
  const distance = Math.hypot(dx, dy)
  if (!Number.isFinite(distance) || distance < 1) return []
  // A very long jump (e.g. Library → Settings) only cues the destination.
  const far = distance > 430
  const travel = far ? 16 / distance : 1
  const horizontal = Math.abs(dx) >= Math.abs(dy)
  const size = horizontal ? to.width : to.height
  const previous = horizontal ? from.width : from.height
  if (!(size > 0 && previous > 0) || !Number.isFinite(size + previous)) return []
  const scale = (factor: number) => horizontal ? `${factor} 1` : `1 ${factor}`
  const start = far ? .48 : Math.max(.4, Math.min(2.6, previous / size))
  // Limit the stretch in pixels, especially for full-width spreadsheet tabs.
  const extension = layout === 'island' ? 15 : layout === 'folio' ? 10 : 4
  const peak = 1 + Math.min(extension / size, distance / (4 * size), 1.6)
  return [
    { translate: `${dx * travel}px ${dy * travel}px`, scale: scale(start), opacity: far ? .3 : .9 },
    { offset: layout === 'studio' ? .48 : .36, scale: scale(peak) },
    { translate: '0 0', scale: '1 1', opacity: 1 },
  ]
}

export const vSelectionMotion: ObjectDirective<HTMLElement, string | null | undefined> = {
  beforeUpdate(el, binding) {
    if (binding.value === binding.oldValue) return
    const animation = markers.get(el)?.animation
    markers.delete(el)
    const prior = !reduce() && selected(el)
    const point = prior && markerCenter(prior, animation?.playState === 'running')
    animation?.cancel()
    if (point) markers.set(el, point)
  },
  updated(el, binding) {
    if (binding.value === binding.oldValue) return
    const prior = markers.get(el)
    const item = selected(el)
    if (!prior || !item || !item.animate || reduce()) return
    const point = markerCenter(item)
    if (!point) return
    const frames = selectionFrames(prior, point, document.body.dataset.workspaceLayout || 'island')
    if (!frames.length) return
    const style = getComputedStyle(item)
    const duration = motionMilliseconds(style.getPropertyValue('--motion-base'))
    if (!(duration > 1)) return
    // Older WebViews can ignore the pseudoElement option and move the whole
    // control instead. Check support before playing anything.
    if (typeof KeyframeEffect === 'undefined' || !('pseudoElement' in KeyframeEffect.prototype)) return
    const easing = style.getPropertyValue('--choice-easing').trim() || 'ease-out'
    prior.animation = item.animate(frames, { pseudoElement: '::after', duration, easing })
    track(prior.animation)
  },
  unmounted(el) { markers.get(el)?.animation?.cancel(); markers.delete(el) },
}
