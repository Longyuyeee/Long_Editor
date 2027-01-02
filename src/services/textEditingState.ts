import type { Text } from '@codemirror/state'
import type { TabInfo } from '../store/app'

// Session-only. A re-opened path must not inherit another tab's dirty baseline
// or insert the next keystroke at a stale offset in a changed file.
interface Savepoint {
  path: string
  signature: string
  policy: string
  doc: Text
}

export const textSavepoints = new WeakMap<TabInfo, Savepoint>()
export const textCarets = new WeakMap<TabInfo, {
  path: string
  signature: string
  head: number
  anchor: number
  length: number
}>()

// An in-library relocation mutates the existing tab. Keep its CodeMirror
// instance until a different tab or format actually replaces this one.
const editorKeys = new WeakMap<TabInfo, symbol>()
export function textEditorKey(tab: TabInfo) {
  let key = editorKeys.get(tab)
  if (!key) {
    key = Symbol('text-editor')
    editorKeys.set(tab, key)
  }
  return key
}

export function relocateTextState(tab: TabInfo, nextPath: string) {
  for (const state of [textCarets.get(tab), textSavepoints.get(tab)]) {
    if (state && state.path === tab.path && state.signature === tab.textSignature) state.path = nextPath
  }
}
