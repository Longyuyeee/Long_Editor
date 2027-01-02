import type { FindDocumentSnapshot, Replacement, TextSpan } from '../utils/documentFindReplace'

interface SourceState {
  input: HTMLTextAreaElement
  path: string
  generation: number
  tab: object
  revision?: string
  signature?: string
}

// The right-hand source is a real textarea. It can contain text which
// the rendered editor cannot represent, including a reference title.
export function createSourceFindAdapter(state: () => SourceState | undefined) {
  function capture(): FindDocumentSnapshot {
    const owner = state()
    if (!owner) throw Error('源码正在切换或保存，请稍后再试。')
    const control = owner.input
    const { selectionStart: from, selectionEnd: to } = control
    return {
      path: owner.path, label: '对照源码', control, owner, content: control.value,
      selection: from < to ? { from, to } : undefined,
      readOnlyReason: control.readOnly ? '当前源码只读，可以查找。' : undefined,
    }
  }
  function isCurrent(snapshot: FindDocumentSnapshot) {
    const before = snapshot.owner as SourceState, now = state()
    return !!now && now.tab === before.tab && now.path === before.path
      && now.generation === before.generation && now.signature === before.signature
      && now.revision === before.revision && now.input === before.input
      && now.input.isConnected && now.input.value === snapshot.content
  }
  function applyChange(snapshot: FindDocumentSnapshot, change: Replacement) {
    const input = snapshot.control
    if (!input || input.readOnly || !isCurrent(snapshot)) throw Error('源码已有变化，请重新查找。')
    if (snapshot.content === change.content) throw Error('替换内容与原文相同，没有修改。')
    // One native edit keeps the textarea's Ctrl+Z stack (including
    // preceding manual edits) and uses its normal input handler.
    const start = change.changes[0].from
    const end = change.changes[change.changes.length - 1].to
    const insert = change.content.slice(start, change.last.to)
    input.focus({ preventScroll: true })
    if (document.activeElement !== input || !isCurrent(snapshot)) throw Error('未能定位原选区，请重新查找。')
    input.setSelectionRange(start, end)
    document.execCommand(insert ? 'insertText' : 'delete', false, insert)
    if (input.value !== change.content) throw Error('未能完成替换，请核对源码。')
    return capture()
  }
  function reveal(snapshot: FindDocumentSnapshot, span: TextSpan) {
    if (isCurrent(snapshot)) snapshot.control?.setSelectionRange(span.from, span.to)
  }
  return { capture, isCurrent, applyChange, reveal }
}
