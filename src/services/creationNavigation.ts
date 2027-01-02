import { h } from 'vue'
import type { MessageApi } from 'naive-ui'
import { searchResultPath } from '../utils/searchResultPath'

// New-note focus already protects the editor-loading phase. Also protect
// the time BEFORE the new path is known, including the directory refresh.
export async function withCreationIntent(work: (untouched: () => boolean) => Promise<void>) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  for (const type of ['pointerdown', 'keydown', 'beforeinput', 'compositionstart']) {
    window.addEventListener(type, cancel, { capture: true, signal: controller.signal })
  }
  try {
    await work(() => !controller.signal.aborted)
  } finally {
    cancel()
  }
}

export function offerCreatedFile(message: MessageApi, root: string, path: string, open: () => void, daily = false) {
  const notice = message.success(() => h('span', {
    style: 'display:flex;align-items:center;gap:10px;max-width:min(420px,65vw)',
  }, [
    h('span', { style: 'overflow-wrap:anywhere;max-height:4.5em;overflow:auto' },
      (daily ? '今日笔记 ' : '已创建 ') + searchResultPath(path, root)),
    h('button', {
      type: 'button',
      style: 'border:0;background:none;padding:4px;flex:none;color:var(--theme-primary,currentColor);text-decoration:underline;cursor:pointer',
      onClick() { notice.destroy(); open() },
    }, '打开'),
  ]), { duration: 6000, keepAliveOnHover: true, closable: true })
}
