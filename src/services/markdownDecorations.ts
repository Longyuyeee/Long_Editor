// Vditor serializes its editable DOM for undo and save. Control the existing
// CSS animations directly, without adding attributes to headings or code.
const selector = '.vditor-reset :is(h2, pre, mark)'
const names = new Set(['twinkle', 'shimmer', 'highlightPulse'])

export function observeMarkdownDecorations(root: HTMLElement) {
  const visible = new Set<Element>()
  const playing = new Map<Element, Animation[]>()
  let active = false
  const pause = (element: Element) => {
    playing.get(element)?.forEach(animation => animation.pause())
    playing.delete(element)
  }
  const play = (element: Element) => {
    if (!active || playing.has(element)) return
    // subtree includes ::before and ::after. Leave descendant animations,
    // one-shot entrances, loading indicators and transitions alone.
    const animations = element.getAnimations({ subtree: true }).filter(animation =>
      animation instanceof CSSAnimation && names.has(animation.animationName)
      && (animation.effect as KeyframeEffect)?.target === element)
    if (!animations.length) return
    animations.forEach(animation => animation.play())
    playing.set(element, animations)
  }
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting && root.contains(target)) {
        visible.add(target)
        play(target)
      } else {
        visible.delete(target)
        pause(target)
      }
    }
  })
  const track = (element: Element) => observer.observe(element)
  const forget = (element: Element) => {
    observer.unobserve(element)
    visible.delete(element)
    pause(element)
  }
  // Follow replacements during undo, mode changes and paste. Normal text
  // edits don't require a walk of the document.
  const mutations = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.removedNodes) {
        if (!(node instanceof Element)) continue
        if (node.matches('h2, pre, mark')) forget(node)
        node.querySelectorAll('h2, pre, mark').forEach(forget)
      }
      for (const node of record.addedNodes) {
        if (!(node instanceof Element) || !root.contains(node)) continue
        if (node.matches(selector)) track(node)
        node.querySelectorAll(selector).forEach(track)
      }
    }
  })
  root.querySelectorAll(selector).forEach(track)
  mutations.observe(root, { childList: true, subtree: true })
  return {
    setActive(value: boolean) {
      if (active === value) return
      active = value
      visible.forEach(active ? play : pause)
    },
    disconnect() {
      active = false
      observer.disconnect()
      mutations.disconnect()
      visible.forEach(pause)
      visible.clear()
    },
  }
}
